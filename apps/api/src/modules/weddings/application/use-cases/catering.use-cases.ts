import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import { escapeHtml } from '../../../iam/domain/services/action-email';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
  WeddingVenueNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  allergenConflicts,
  autoAssignMenus,
  canArrangeGuests,
  canEditCatalog,
  canEditWeddingMenus,
  canSeeCatalog,
  type DishCourse,
  type MenuKind,
} from '../../domain/services/menus';
import {
  DIET_LABEL,
  dietText,
  hasNeeds,
  menuFitsDiet,
  type DietInfo,
  type GuestDiet,
} from '../../domain/services/diet';
import { canSeeDiets } from '../../domain/services/guests';
import { people, type ChangeEntry } from '../../domain/services/history';
import {
  canSeeWedding,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_CATERING_REPOSITORY,
  type Dish,
  type DishData,
  type Menu,
  type MenuData,
  type WeddingCateringRepositoryPort,
} from '../ports/wedding-catering-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_VENUE_REPOSITORY,
  type WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';
import { HistoryUseCases } from './history.use-cases';

export interface DishInput {
  name: string;
  description?: string | null;
  course: DishCourse;
  isVegetarian?: boolean;
  isVegan?: boolean;
  isActive?: boolean;
  allergenIds?: string[];
  /** Confirma que la lista de alérgenos está completa, aunque esté vacía. */
  allergensReviewed?: boolean;
}

export interface MenuInput {
  name: string;
  kind?: MenuKind;
  pricePerPersonCents?: number | null;
  description?: string | null;
  isActive?: boolean;
  dishIds?: string[];
}

export interface WeddingMenusView {
  canEdit: boolean;
  canAssign: boolean;
  /** Menús elegidos para la boda. */
  menus: Menu[];
  /** Menús de la carta de la finca, para añadir a la boda. */
  catalog: Menu[];
}

export interface KitchenSheet {
  /** Hay alergias que quien pregunta no puede ver: no es que no las haya. */
  dietsHidden: boolean;
  weddingTitle: string;
  date: Date | null;
  venueName: string | null;
  sentToKitchenAt: Date | null;
  totals: {
    attending: number;
    pending: number;
    babies: number;
    /** Que vienen (o no han dicho) y aún no tienen menú. */
    withoutMenu: number;
    conflicts: number;
  };
  menus: {
    id: string;
    name: string;
    kind: MenuKind;
    dishes: {
      name: string;
      course: DishCourse;
      allergens: string[];
      /** Si no, que no lleve alérgenos no quiere decir nada. */
      allergensReviewed: boolean;
    }[];
    attending: number;
    pending: number;
  }[];
  adaptations: {
    guestId: string;
    name: string;
    groupName: string;
    tableName: string | null;
    menuName: string | null;
    allergens: string[];
    dietaryNotes: string | null;
    diet: GuestDiet | null;
    isPregnant: boolean;
    severeAllergy: boolean;
    conflicts: string[];
    /** Por qué no basta con mirar `conflicts`; `null` si está comprobado. */
    unchecked: string | null;
    rsvpStatus: 'PENDING' | 'ATTENDING';
  }[];
  /** Lo que han escrito al responder: a veces cuentan ahí una alergia. */
  notes: { groupName: string; note: string }[];
}

const clean = (v: string | null | undefined): string | null => {
  const t = v?.trim();
  return t ? t : null;
};

const COURSE_LABEL: Record<DishCourse, string> = {
  APPETIZER: 'Aperitivo',
  STARTER: 'Entrante',
  MAIN: 'Principal',
  DESSERT: 'Postre',
  CHILDREN: 'Infantil',
  OTHER: 'Otros',
};

@Injectable()
export class CateringUseCases {
  private readonly logger = new Logger(CateringUseCases.name);

  constructor(
    @Inject(WEDDING_CATERING_REPOSITORY)
    private readonly catering: WeddingCateringRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly history: HistoryUseCases,
  ) {}

  // ── Carta de la finca ─────────────────────────────────────────────────

  async listDishes(actor: WeddingActor, venueId: string): Promise<Dish[]> {
    await this.visibleVenue(actor, venueId);
    return this.catering.listDishes(venueId, canEditCatalog(actor, venueId));
  }

  async createDish(actor: WeddingActor, venueId: string, input: DishInput) {
    await this.editableVenue(actor, venueId);
    return this.catering.createDish(venueId, this.dishData(actor, input));
  }

  async updateDish(
    actor: WeddingActor,
    dishId: string,
    input: Partial<DishInput>,
  ) {
    const dish = await this.editableDish(actor, dishId);
    const data: Partial<DishData> = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new WeddingInvalidError('Ponle nombre al plato.');
      data.name = name;
    }
    if (input.description !== undefined)
      data.description = clean(input.description);
    if (input.course !== undefined) data.course = input.course;
    if (input.isVegetarian !== undefined)
      data.isVegetarian = input.isVegetarian;
    if (input.isVegan !== undefined) data.isVegan = input.isVegan;
    if (input.isActive !== undefined) data.isActive = input.isActive;
    const allergenIds = input.allergenIds && [...new Set(input.allergenIds)];
    if (allergenIds) data.allergenIds = allergenIds;
    // Lo revisado es una lista concreta: si cambia, hay que confirmarla otra vez.
    const changed =
      !!allergenIds && !sameAllergens(dish.allergens, allergenIds);
    if (input.allergensReviewed) {
      if (changed || !dish.allergensReviewedAt)
        Object.assign(data, reviewedNow(actor));
    } else if (changed || input.allergensReviewed === false) {
      Object.assign(data, NOT_REVIEWED);
    }
    return this.catering.updateDish(dish.id, data);
  }

  async removeDish(actor: WeddingActor, dishId: string) {
    const dish = await this.editableDish(actor, dishId);
    return this.catering.removeDish(dish.id);
  }

  async listCatalogMenus(
    actor: WeddingActor,
    venueId: string,
  ): Promise<Menu[]> {
    await this.visibleVenue(actor, venueId);
    return this.catering.listMenus({ venueId, weddingId: null });
  }

  async createCatalogMenu(
    actor: WeddingActor,
    venueId: string,
    input: MenuInput,
  ) {
    await this.editableVenue(actor, venueId);
    return this.catering.createMenu(
      venueId,
      null,
      await this.menuData(venueId, input),
    );
  }

  // ── Menús de la boda ──────────────────────────────────────────────────

  async weddingMenus(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<WeddingMenusView> {
    const wedding = await this.visibleWedding(actor, weddingId);
    const venueId = wedding.venue?.id ?? null;
    const [menus, catalog] = await Promise.all([
      this.catering.listMenus({ weddingId }),
      venueId
        ? this.catering.listMenus({ venueId, weddingId: null })
        : Promise.resolve([]),
    ]);
    return {
      canEdit: canEditWeddingMenus(actor, { id: weddingId, venueId }),
      canAssign: canArrangeGuests(actor, weddingId),
      menus,
      catalog: catalog.filter((m) => m.isActive),
    };
  }

  /** Añade a la boda una copia de un menú de la carta, o uno nuevo. */
  async addWeddingMenu(
    actor: WeddingActor,
    weddingId: string,
    input: { fromMenuId?: string } & Partial<MenuInput>,
  ): Promise<Menu> {
    const wedding = await this.visibleWedding(actor, weddingId);
    const venueId = wedding.venue?.id;
    if (!venueId) {
      throw new WeddingInvalidError('Elige primero la finca de la boda.');
    }
    if (!canEditWeddingMenus(actor, { id: weddingId, venueId })) {
      throw new WeddingForbiddenError('menus.write');
    }
    if (input.fromMenuId) {
      const src = await this.catering.findMenu(input.fromMenuId);
      if (!src || src.venueId !== venueId || src.weddingId !== null) {
        throw new WeddingInvalidError(
          'Ese menú no es de la carta de esta finca.',
        );
      }
      const copy = await this.catering.createMenu(venueId, weddingId, {
        name: clean(input.name) ?? src.name,
        kind: src.kind,
        pricePerPersonCents: src.pricePerPersonCents,
        description: src.description,
        isActive: true,
        dishIds: src.dishes.map((d) => d.id),
      });
      await this.menuAdded(actor, weddingId, copy);
      return copy;
    }
    if (!input.name) throw new WeddingInvalidError('Ponle nombre al menú.');
    const menu = await this.catering.createMenu(
      venueId,
      weddingId,
      await this.menuData(venueId, input as MenuInput),
    );
    await this.menuAdded(actor, weddingId, menu);
    return menu;
  }

  async updateMenu(
    actor: WeddingActor,
    menuId: string,
    input: Partial<MenuInput>,
  ) {
    const menu = await this.editableMenu(actor, menuId);
    const data: Partial<MenuData> = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new WeddingInvalidError('Ponle nombre al menú.');
      data.name = name;
    }
    if (input.kind !== undefined) data.kind = input.kind;
    if (input.pricePerPersonCents !== undefined)
      data.pricePerPersonCents = input.pricePerPersonCents;
    if (input.description !== undefined)
      data.description = clean(input.description);
    if (input.isActive !== undefined) data.isActive = input.isActive;
    if (input.dishIds !== undefined) {
      data.dishIds = await this.validDishes(menu.venueId, input.dishIds);
    }
    const updated = await this.catering.updateMenu(menu.id, data);
    // Los de la carta de la finca no son de ninguna boda.
    if (menu.weddingId)
      await this.history.record(
        { actor },
        menu.weddingId,
        menuChanges(menu, updated),
      );
    return updated;
  }

  async deleteMenu(actor: WeddingActor, menuId: string): Promise<void> {
    const menu = await this.editableMenu(actor, menuId);
    // Los invitados con este menú se quedan sin menú (onDelete: SetNull).
    await this.catering.deleteMenu(menu.id);
    if (menu.weddingId)
      await this.history.record({ actor }, menu.weddingId, [
        {
          section: 'MENUS',
          action: `quitó el menú ${menu.name}`,
          before: `${people(menu.guestsCount)} con este menú`,
        },
      ]);
  }

  /** Pone el menú por defecto a quien no tiene (ver `autoAssignMenus`). */
  async autoAssign(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<{ assigned: number }> {
    await this.visibleWedding(actor, weddingId);
    if (!canArrangeGuests(actor, weddingId)) {
      throw new WeddingForbiddenError('menus.assign');
    }
    const [guests, menus] = await Promise.all([
      this.catering.listSeatGuests(weddingId),
      this.catering.listMenus({ weddingId }),
    ]);
    const active = menus.filter((m) => m.isActive);
    if (!active.length) {
      throw new WeddingInvalidError('Añade primero algún menú a la boda.');
    }
    const assignments = autoAssignMenus(guests, active);
    if (assignments.length) {
      await this.catering.assignMenus(assignments);
      await this.history.record({ actor }, weddingId, [
        {
          section: 'MENUS',
          action: 'repartió los menús a quien no tenía',
          after: people(assignments.length),
        },
      ]);
    }
    return { assigned: assignments.length };
  }

  // ── Cocina ────────────────────────────────────────────────────────────

  async kitchen(actor: WeddingActor, weddingId: string): Promise<KitchenSheet> {
    const wedding = await this.visibleWedding(actor, weddingId);
    return this.forActor(actor, wedding, await this.buildKitchen(wedding));
  }

  /** Marca los menús como enviados y manda la hoja al email de la finca. */
  async sendToKitchen(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<{ sheet: KitchenSheet; emailedTo: string | null }> {
    const wedding = await this.visibleWedding(actor, weddingId);
    const venueId = wedding.venue?.id ?? null;
    if (
      !canEditWeddingMenus(actor, { id: weddingId, venueId }) &&
      !actor.coupleWeddingIds.includes(weddingId)
    ) {
      throw new WeddingForbiddenError('menus.kitchen');
    }
    const menus = await this.catering.listMenus({ weddingId });
    if (!menus.length) {
      throw new WeddingInvalidError('La boda aún no tiene menús.');
    }
    await this.catering.markSentToKitchen(weddingId, new Date());
    await this.history.record({ actor }, weddingId, [
      { section: 'MENUS', action: 'envió los menús a cocina' },
    ]);
    const sheet = await this.buildKitchen(wedding);
    const venue = venueId ? await this.venues.findById(venueId) : null;
    let emailedTo: string | null = null;
    if (venue?.email) {
      try {
        await this.mailer.send({
          to: venue.email,
          subject: `Cocina: ${wedding.title}${sheet.date ? ` (${sheet.date.toISOString().slice(0, 10)})` : ''}`,
          html: kitchenHtml(sheet),
          text: kitchenText(sheet),
        });
        emailedTo = venue.email;
      } catch (err) {
        this.logger.error(
          `No se pudo enviar la hoja de cocina de ${weddingId}: ${String(err)}`,
        );
      }
    }
    return { sheet: this.forActor(actor, wedding, sheet), emailedTo };
  }

  private forActor(
    actor: WeddingActor,
    wedding: WeddingDetail,
    sheet: KitchenSheet,
  ): KitchenSheet {
    if (
      canSeeDiets(actor, {
        id: wedding.id,
        venueId: wedding.venue?.id ?? null,
      })
    )
      return sheet;
    return {
      ...sheet,
      dietsHidden: true,
      totals: { ...sheet.totals, conflicts: 0 },
      adaptations: [],
      notes: [],
    };
  }

  private menuAdded(actor: WeddingActor, weddingId: string, menu: Menu) {
    return this.history.record({ actor }, weddingId, [
      {
        section: 'MENUS',
        action: `añadió el menú ${menu.name}`,
        after: dishNames(menu),
      },
    ]);
  }

  /** Sin permisos: los comprueba quien la pide (también la usa el catering). */
  async buildKitchen(
    wedding: Pick<WeddingDetail, 'id' | 'title' | 'date'> & {
      venue: { name: string } | null;
    },
  ): Promise<KitchenSheet> {
    const [menus, guests, tables, notes] = await Promise.all([
      this.catering.listMenus({ weddingId: wedding.id }),
      this.catering.listSeatGuests(wedding.id),
      this.catering.listTables(wedding.id),
      this.catering.listResponseNotes(wedding.id),
    ]);
    const coming = guests.filter((g) => g.rsvpStatus !== 'DECLINED');
    const menuById = new Map(menus.map((m) => [m.id, m]));
    const tableById = new Map(tables.map((t) => [t.id, t]));

    const adaptations = coming
      .filter(hasNeeds)
      .map((g) => {
        const menu = g.menuId ? menuById.get(g.menuId) : undefined;
        return {
          guestId: g.id,
          name: [g.firstName, g.lastName].filter(Boolean).join(' '),
          groupName: g.groupName,
          tableName: g.tableId
            ? (tableById.get(g.tableId)?.name ?? null)
            : null,
          menuName: menu?.name ?? null,
          allergens: g.allergens.map((a) => a.name),
          dietaryNotes: g.dietaryNotes,
          diet: g.diet,
          isPregnant: g.isPregnant,
          severeAllergy: g.severeAllergy,
          conflicts: menu
            ? allergenConflicts({
                guestAllergenIds: g.allergens.map((a) => a.id),
                menuDishes: menu.dishes.map((d) => ({
                  name: d.name,
                  allergenIds: d.allergens.map((a) => a.id),
                })),
              })
            : [],
          unchecked: uncheckedReason(g, menu ?? null),
          rsvpStatus: g.rsvpStatus as 'PENDING' | 'ATTENDING',
        };
      })
      .sort(
        (a, b) =>
          Number(!a.tableName) - Number(!b.tableName) ||
          (a.tableName ?? '').localeCompare(b.tableName ?? '', 'es', {
            numeric: true,
          }) ||
          a.name.localeCompare(b.name, 'es'),
      );

    return {
      dietsHidden: false,
      notes,
      weddingTitle: wedding.title,
      date: wedding.date,
      venueName: wedding.venue?.name ?? null,
      sentToKitchenAt: menus.reduce<Date | null>(
        (acc, m) =>
          m.sentToKitchenAt && (!acc || m.sentToKitchenAt > acc)
            ? m.sentToKitchenAt
            : acc,
        null,
      ),
      totals: {
        attending: guests.filter((g) => g.rsvpStatus === 'ATTENDING').length,
        pending: guests.filter((g) => g.rsvpStatus === 'PENDING').length,
        babies: coming.filter((g) => g.ageGroup === 'BABY').length,
        withoutMenu: coming.filter((g) => !g.menuId && g.ageGroup !== 'BABY')
          .length,
        conflicts: adaptations.filter((a) => a.conflicts.length).length,
      },
      menus: menus.map((m) => ({
        id: m.id,
        name: m.name,
        kind: m.kind,
        dishes: m.dishes.map((d) => ({
          name: d.name,
          course: d.course,
          allergens: d.allergens.map((a) => a.name),
          allergensReviewed: d.allergensReviewedAt !== null,
        })),
        attending: guests.filter(
          (g) => g.menuId === m.id && g.rsvpStatus === 'ATTENDING',
        ).length,
        pending: guests.filter(
          (g) => g.menuId === m.id && g.rsvpStatus === 'PENDING',
        ).length,
      })),
      adaptations,
    };
  }

  // ── Helpers ───────────────────────────────────────────────────────────

  private dishData(actor: WeddingActor, input: DishInput): DishData {
    const name = input.name.trim();
    if (!name) throw new WeddingInvalidError('Ponle nombre al plato.');
    return {
      name,
      description: clean(input.description),
      course: input.course,
      isVegetarian: input.isVegetarian ?? false,
      isVegan: input.isVegan ?? false,
      isActive: input.isActive ?? true,
      allergenIds: [...new Set(input.allergenIds ?? [])],
      ...(input.allergensReviewed ? reviewedNow(actor) : NOT_REVIEWED),
    };
  }

  private async menuData(venueId: string, input: MenuInput): Promise<MenuData> {
    const name = input.name.trim();
    if (!name) throw new WeddingInvalidError('Ponle nombre al menú.');
    return {
      name,
      kind: input.kind ?? 'ADULT',
      pricePerPersonCents: input.pricePerPersonCents ?? null,
      description: clean(input.description),
      isActive: input.isActive ?? true,
      dishIds: await this.validDishes(venueId, input.dishIds ?? []),
    };
  }

  private async validDishes(venueId: string, ids: string[]): Promise<string[]> {
    const unique = [...new Set(ids)];
    const found = new Set(await this.catering.dishesOfVenue(venueId, unique));
    if (unique.some((id) => !found.has(id))) {
      throw new WeddingInvalidError(
        'Algún plato no es de la carta de esta finca.',
      );
    }
    return unique;
  }

  private async visibleVenue(actor: WeddingActor, venueId: string) {
    if (!canSeeCatalog(actor, venueId))
      throw new WeddingVenueNotFoundError(venueId);
    const venue = await this.venues.findById(venueId);
    if (!venue) throw new WeddingVenueNotFoundError(venueId);
    return venue;
  }

  private async editableVenue(actor: WeddingActor, venueId: string) {
    const venue = await this.visibleVenue(actor, venueId);
    if (!canEditCatalog(actor, venueId))
      throw new WeddingForbiddenError('catalog.write');
    return venue;
  }

  private async editableDish(actor: WeddingActor, dishId: string) {
    const dish = await this.catering.findDish(dishId);
    if (!dish || !canEditCatalog(actor, dish.venueId)) {
      throw new WeddingInvalidError(
        'No existe ese plato o no puedes editarlo.',
      );
    }
    return dish;
  }

  private async editableMenu(actor: WeddingActor, menuId: string) {
    const menu = await this.catering.findMenu(menuId);
    const allowed =
      menu &&
      (menu.weddingId === null
        ? canEditCatalog(actor, menu.venueId)
        : canEditWeddingMenus(actor, {
            id: menu.weddingId,
            venueId: menu.venueId,
          }));
    if (!menu || !allowed) {
      throw new WeddingInvalidError('No existe ese menú o no puedes editarlo.');
    }
    return menu;
  }

  private async visibleWedding(actor: WeddingActor, weddingId: string) {
    const wedding = await this.weddings.findById(weddingId);
    if (
      !wedding ||
      !canSeeWedding(actor, {
        id: weddingId,
        venueId: wedding.venue?.id ?? null,
      })
    ) {
      throw new WeddingNotFoundError(weddingId);
    }
    return wedding;
  }
}

const NOT_REVIEWED = {
  allergensReviewedAt: null,
  allergensReviewedById: null,
};

const reviewedNow = (actor: WeddingActor) => ({
  allergensReviewedAt: new Date(),
  allergensReviewedById: actor.userId,
});

const sameAllergens = (before: { id: string }[], ids: string[]) =>
  before.length === ids.length && before.every((a) => ids.includes(a.id));

/**
 * Un hueco en "platos a adaptar" se lee como "no hay que adaptar nada". Si no
 * se ha podido cruzar con los platos, hay que decirlo.
 */
export function uncheckedReason(
  g: DietInfo,
  menu: Pick<Menu, 'kind' | 'dishes'> | null,
): string | null {
  if (!menu) return 'sin menú asignado';
  if (!menu.dishes.length) return 'el menú no tiene platos';
  // El nombre del menú no basta: un plato de un menú vegetariano puede llevar
  // pescado, y uno con los alérgenos sin revisar puede llevar cualquiera.
  const notDiet = g.diet ? menu.dishes.filter((d) => !dishFitsDiet(g, d)) : [];
  const unreviewed = menu.dishes.filter((d) => !d.allergensReviewedAt);
  return (
    [
      // Con una alergia que no está en la lista no hay nada que cruzar.
      g.severeAllergy &&
        !g.allergens.length &&
        'preguntar a qué es la alergia grave',
      g.diet &&
        !menuFitsDiet(g.diet, menu.kind) &&
        `su menú no es ${DIET_LABEL[g.diet].toLowerCase()}`,
      g.diet &&
        menuFitsDiet(g.diet, menu.kind) &&
        notDiet.length &&
        `sin marcar como ${DIET_LABEL[g.diet].toLowerCase()}: ${names(notDiet)}`,
      (g.severeAllergy || g.allergens.length) &&
        unreviewed.length &&
        (unreviewed.length === menu.dishes.length && unreviewed.length > 1
          ? 'ningún plato de su menú tiene los alérgenos revisados'
          : `alérgenos sin revisar: ${names(unreviewed)}`),
      g.isPregnant && 'embarazo',
      g.dietaryNotes && 'leer su indicación',
    ]
      .filter(Boolean)
      .join(', ') || null
  );
}

const LIST = new Intl.ListFormat('es', { type: 'conjunction' });
const names = (dishes: { name: string }[]) =>
  LIST.format(dishes.map((d) => d.name));

/** «No lleva» solo si alguien lo ha comprobado. */
const allergenText = (d: KitchenSheet['menus'][number]['dishes'][number]) =>
  [
    d.allergens.join(', '),
    !d.allergensReviewed
      ? 'alérgenos sin revisar'
      : !d.allergens.length && 'sin alérgenos',
  ]
    .filter(Boolean)
    .join(' · ');

const dishFitsDiet = (
  g: DietInfo,
  d: { isVegetarian: boolean; isVegan: boolean },
) =>
  g.diet === 'VEGETARIAN'
    ? d.isVegetarian || d.isVegan
    : g.diet === 'VEGAN'
      ? d.isVegan
      : true;

const needsText = (a: KitchenSheet['adaptations'][number]): string =>
  dietText({ ...a, allergens: a.allergens.map((name) => ({ name })) }) ?? '';

const reviewText = (a: KitchenSheet['adaptations'][number]): string =>
  [
    a.conflicts.length ? `revisar: ${a.conflicts.join(', ')}` : null,
    a.unchecked ? `sin comprobar: ${a.unchecked}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

// ── Hoja de cocina por email ─────────────────────────────────────────────

function kitchenText(s: KitchenSheet): string {
  const lines = [
    `${s.weddingTitle}${s.venueName ? ` · ${s.venueName}` : ''}`,
    `Confirmados: ${s.totals.attending} · Sin responder: ${s.totals.pending} · Bebés: ${s.totals.babies}`,
    '',
    ...s.menus.flatMap((m) => [
      `${m.name}: ${m.attending} confirmados${m.pending ? ` (+${m.pending} sin responder)` : ''}`,
      ...m.dishes.map(
        (d) => `  - ${COURSE_LABEL[d.course]}: ${d.name} [${allergenText(d)}]`,
      ),
    ]),
    '',
    'Adaptaciones:',
    ...s.adaptations.map(
      (a) =>
        `- ${a.name}${a.tableName ? ` (${a.tableName})` : ''}: ${needsText(a)}${reviewText(a) ? ` ⚠ ${reviewText(a)}` : ''}`,
    ),
    ...(s.notes.length
      ? [
          '',
          'Mensajes al responder:',
          ...s.notes.map((n) => `- ${n.groupName}: ${n.note}`),
        ]
      : []),
  ];
  return lines.join('\n');
}

function kitchenHtml(s: KitchenSheet): string {
  const e = escapeHtml;
  const menus = s.menus
    .map(
      (
        m,
      ) => `<h3 style="margin:20px 0 6px;font-size:16px">${e(m.name)} · ${m.attending} confirmados${m.pending ? ` <span style="color:#6B635E">(+${m.pending} sin responder)</span>` : ''}</h3>
<ul style="margin:0;padding-left:18px">${m.dishes
        .map(
          (d) =>
            `<li>${e(COURSE_LABEL[d.course])}: ${e(d.name)} <span style="color:${d.allergensReviewed ? '#6B635E' : '#8C3B55'}">(${e(allergenText(d))})</span></li>`,
        )
        .join('')}</ul>`,
    )
    .join('');
  const rows = s.adaptations
    .map(
      (a) =>
        `<tr><td style="padding:6px 8px;border-top:1px solid #E7E2DC">${e(a.name)}</td><td style="padding:6px 8px;border-top:1px solid #E7E2DC">${e(a.tableName ?? '—')}</td><td style="padding:6px 8px;border-top:1px solid #E7E2DC">${e(a.menuName ?? '—')}</td><td style="padding:6px 8px;border-top:1px solid #E7E2DC">${e(needsText(a))}${reviewText(a) ? `<br><strong style="color:#8C3B55">${e(reviewText(a))}</strong>` : ''}</td></tr>`,
    )
    .join('');
  return `<!DOCTYPE html><html lang="es"><body style="margin:0;background:#F7F5F2;font-family:Nunito,Arial,sans-serif;color:#1F1B1A">
<div style="max-width:680px;margin:32px auto;background:#fff;border:1px solid #E7E2DC;border-radius:18px;padding:32px">
<h1 style="margin:0 0 6px;font-size:22px">Hoja de cocina · ${e(s.weddingTitle)}</h1>
<p style="margin:0;color:#3D3734">${s.date ? e(s.date.toISOString().slice(0, 10)) : ''}${s.venueName ? ` · ${e(s.venueName)}` : ''}</p>
<p style="margin:12px 0 0">Confirmados: <strong>${s.totals.attending}</strong> · Sin responder: ${s.totals.pending} · Bebés: ${s.totals.babies}</p>
${menus}
<h2 style="margin:28px 0 8px;font-size:18px">Alergias y adaptaciones (${s.adaptations.length})</h2>
<table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="text-align:left;color:#6B635E"><th style="padding:6px 8px">Invitado</th><th style="padding:6px 8px">Mesa</th><th style="padding:6px 8px">Menú</th><th style="padding:6px 8px">Necesita</th></tr></thead><tbody>${rows}</tbody></table>
${s.notes.length ? `<h2 style="margin:28px 0 8px;font-size:18px">Mensajes al responder</h2><ul style="margin:0;padding-left:18px">${s.notes.map((n) => `<li><strong>${e(n.groupName)}</strong>: ${e(n.note)}</li>`).join('')}</ul>` : ''}
</div></body></html>`;
}

const dishNames = (m: Menu) =>
  m.dishes.map((d) => d.name).join(', ') || 'Sin platos';

/** Del precio solo se dice que ha cambiado. */
function menuChanges(before: Menu, after: Menu): ChangeEntry[] {
  const out: ChangeEntry[] = [];
  const add = (action: string, a?: string, b?: string) =>
    out.push({ section: 'MENUS', action, before: a, after: b });
  if (before.name !== after.name)
    add(`cambió el nombre del menú ${before.name}`, before.name, after.name);
  if (dishNames(before) !== dishNames(after))
    add(
      `cambió los platos del menú ${after.name}`,
      dishNames(before),
      dishNames(after),
    );
  if (before.pricePerPersonCents !== after.pricePerPersonCents)
    add(`cambió el precio del menú ${after.name}`);
  return out;
}
