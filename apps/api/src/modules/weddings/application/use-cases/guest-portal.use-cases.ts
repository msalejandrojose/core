import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WeddingForbiddenError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import { expectedEnd, expectedStart, stateOf } from '../../domain/services/day';
import {
  calendarEvent,
  googleCalendarUrl,
  icsFile,
  mapsUrl,
  weddingOver,
  type CalendarEvent,
} from '../../domain/services/guest-portal';
import {
  canEditGuests,
  canSeeGuestContacts,
  rsvpPublicUrl,
  whatsappNumber,
} from '../../domain/services/guests';
import { DISH_COURSES, type DishCourse } from '../../domain/services/menus';
import { siteUrl } from '../../domain/services/site';
import {
  canSeeWedding,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_CATERING_REPOSITORY,
  type Menu,
  type WeddingCateringRepositoryPort,
} from '../ports/wedding-catering-repository.port';
import type { Guest } from '../ports/wedding-guest-repository.port';
import {
  WEDDING_PORTAL_REPOSITORY,
  type Portal,
  type PortalMoment,
  type PortalPlace,
  type PortalTexts,
  type WeddingPortalRepositoryPort,
} from '../ports/wedding-portal-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { HistoryUseCases } from './history.use-cases';

/** Lo que hace falta del invitado para saber qué enseñarle. */
export type PortalGuest = Pick<
  Guest,
  'id' | 'rsvpStatus' | 'menuId' | 'tableId'
>;

export interface PortalMenuView {
  id: string;
  name: string;
  courses: {
    course: DishCourse;
    dishes: {
      name: string;
      description: string | null;
      allergenIds: string[];
    }[];
  }[];
}

/** Los detalles de la boda para un grupo de invitados. */
export interface PortalInfo {
  address: string | null;
  mapUrl: string | null;
  googleCalendarUrl: string | null;
  moments: {
    id: string;
    title: string;
    place: string | null;
    /** Solo si es fuera de la finca: el sitio tiene su propio mapa. */
    mapUrl: string | null;
    state: 'PENDING' | 'LIVE' | 'DONE';
    plannedStartsAt: Date;
    startsAt: Date;
    endsAt: Date | null;
  }[];
  dressCode: string | null;
  transport: string | null;
  lodging: string | null;
  other: string | null;
  contact: {
    name: string | null;
    phone: string;
    whatsappUrl: string | null;
  } | null;
  /** Lo de quien ya ha confirmado; `null` si aún no viene nadie del grupo. */
  attending: {
    gifts: string | null;
    showMenu: boolean;
    showTables: boolean;
    menus: PortalMenuView[];
    /** Qué menú y qué mesa tiene cada persona que viene. */
    guests: { id: string; menuId: string | null; table: string | null }[];
  } | null;
}

export interface PortalSettings extends Portal {
  canEdit: boolean;
  /** La boda ya pasó: los detalles no se enseñan. */
  isOver: boolean;
  previewUrl: string;
  venueName: string | null;
  address: string | null;
  /** Los que ven los novios: los demás tampoco salen en el enlace. */
  moments: {
    id: string;
    title: string;
    startsAt: Date;
    place: string | null;
    visible: boolean;
  }[];
  attending: number;
  menus: number;
  /** Se verían sin nada dentro. */
  menusWithoutDishes: number;
  tables: number;
  /** De los que vienen (los bebés pueden no llevar menú). */
  withoutMenu: number;
  withoutTable: number;
}

export type PortalInput = Partial<Portal> & {
  moments?: { id: string; visible: boolean }[];
};

const EMPTY: Portal = {
  showMenu: false,
  showTables: false,
  dressCode: null,
  transport: null,
  lodging: null,
  gifts: null,
  other: null,
  contactName: null,
  contactPhone: null,
};
const TEXTS: (keyof PortalTexts)[] = [
  'dressCode',
  'transport',
  'lodging',
  'gifts',
  'other',
  'contactName',
  'contactPhone',
];

const shown = (m: PortalMoment) => m.visibleToGuests && m.visibleToCouple;

/** El portal del invitado: qué se publica y lo que ve cada grupo. */
@Injectable()
export class GuestPortalUseCases {
  constructor(
    @Inject(WEDDING_PORTAL_REPOSITORY)
    private readonly portal: WeddingPortalRepositoryPort,
    @Inject(WEDDING_CATERING_REPOSITORY)
    private readonly catering: WeddingCateringRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    private readonly config: ConfigService,
    private readonly history: HistoryUseCases,
  ) {}

  // ── Novios y organización ──────────────────────────────────────────────

  async settings(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<PortalSettings> {
    const wedding = await this.visible(actor, weddingId);
    const token = await this.portal.previewToken(
      weddingId,
      randomBytes(24).toString('base64url'),
    );
    const [portal, moments, place, menus, tables, guests] = await Promise.all([
      this.portal.find(weddingId),
      this.portal.moments(weddingId),
      this.portal.place(weddingId),
      this.catering.listMenus({ weddingId }),
      this.catering.listTables(weddingId),
      this.catering.listSeatGuests(weddingId),
    ]);
    const coming = guests.filter((g) => g.rsvpStatus === 'ATTENDING');
    return {
      ...(portal ?? EMPTY),
      canEdit: canEditGuests(actor, weddingId),
      isOver: weddingOver(wedding.date),
      previewUrl: rsvpPublicUrl(this.config, token),
      venueName: place?.name ?? null,
      address: addressOf(place),
      moments: moments
        .filter((m) => m.visibleToCouple)
        .map((m) => ({
          id: m.id,
          title: m.title,
          startsAt: m.startsAt,
          place: m.space ?? m.location,
          visible: m.visibleToGuests,
        })),
      attending: coming.length,
      menus: menus.length,
      menusWithoutDishes: menus.filter((m) => !m.dishes.length).length,
      tables: tables.length,
      withoutMenu: coming.filter((g) => !g.menuId && g.ageGroup !== 'BABY')
        .length,
      withoutTable: coming.filter((g) => !g.tableId).length,
    };
  }

  async update(
    actor: WeddingActor,
    weddingId: string,
    input: PortalInput,
  ): Promise<PortalSettings> {
    await this.visible(actor, weddingId);
    if (!canEditGuests(actor, weddingId))
      throw new WeddingForbiddenError('guests.write');
    await this.portal.previewToken(
      weddingId,
      randomBytes(24).toString('base64url'),
    );
    const data: Partial<Portal> = {};
    if (input.showMenu != null) data.showMenu = input.showMenu;
    if (input.showTables != null) data.showTables = input.showTables;
    for (const k of TEXTS)
      if (input[k] !== undefined) data[k] = input[k]?.trim() || null;
    if (Object.keys(data).length) await this.portal.update(weddingId, data);
    if (input.moments?.length)
      await this.portal.setMoments(weddingId, input.moments);
    // Sin los textos: pueden llevar el número de cuenta de los regalos.
    if (Object.keys(data).length || input.moments?.length)
      await this.history.record({ actor }, weddingId, [
        {
          section: 'WEDDING',
          action: 'cambió lo que ven los invitados en su enlace',
        },
      ]);
    return this.settings(actor, weddingId);
  }

  // ── El invitado, con su enlace ─────────────────────────────────────────

  weddingIdByPreview(token: string): Promise<string | null> {
    return this.portal.weddingIdByPreview(token);
  }

  /** La web de la boda, si está publicada: ahí ve cada uno su menú y su mesa. */
  async publishedSite(weddingId: string): Promise<string | null> {
    const slug = await this.portal.publishedSlug(weddingId);
    return slug && siteUrl(this.config, slug);
  }

  /** Una persona inventada, con el primer menú y la primera mesa que haya. */
  async sampleGuest(weddingId: string): Promise<PortalGuest> {
    const [menus, tables] = await Promise.all([
      this.catering.listMenus({ weddingId }),
      this.catering.listTables(weddingId),
    ]);
    const menu = menus.find((m) => m.kind === 'ADULT') ?? menus[0];
    return {
      id: 'ejemplo',
      rsvpStatus: 'ATTENDING',
      menuId: menu?.id ?? null,
      tableId: tables[0]?.id ?? null,
    };
  }

  /**
   * `null` si nadie del grupo viene o la boda ya ha pasado: entonces el enlace
   * solo enseña la respuesta.
   */
  async info(
    wedding: WeddingDetail,
    guests: PortalGuest[],
    now = new Date(),
  ): Promise<PortalInfo | null> {
    if (weddingOver(wedding.date, now)) return null;
    if (guests.length && guests.every((g) => g.rsvpStatus === 'DECLINED'))
      return null;
    const [found, all, place] = await Promise.all([
      this.portal.find(wedding.id),
      this.portal.moments(wedding.id),
      this.portal.place(wedding.id),
    ]);
    const portal = found ?? EMPTY;
    const moments = all.filter(shown);
    const event = this.event(wedding, moments, place);
    const coming = guests.filter((g) => g.rsvpStatus === 'ATTENDING');
    return {
      address: addressOf(place),
      mapUrl: place && mapsUrl(place),
      googleCalendarUrl: event && googleCalendarUrl(event),
      moments: moments
        .map((m) => ({
          id: m.id,
          title: m.title,
          place: m.space ?? m.location,
          // Con la localidad de la finca: hay una «iglesia de San Pedro» en
          // media España.
          mapUrl:
            !m.space && m.location
              ? mapsUrl({ address: withCity(m.location, place?.city) })
              : null,
          state: publicState(m, now),
          plannedStartsAt: m.startsAt,
          startsAt: expectedStart(m),
          endsAt: expectedEnd(m),
        }))
        .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
      dressCode: portal.dressCode,
      transport: portal.transport,
      lodging: portal.lodging,
      other: portal.other,
      contact: portal.contactPhone
        ? {
            name: portal.contactName,
            phone: portal.contactPhone,
            whatsappUrl: waUrl(portal.contactPhone),
          }
        : null,
      attending: coming.length
        ? await this.attending(wedding.id, portal, coming)
        : null,
    };
  }

  /** Archivo para el calendario del móvil. `null` si la boda no tiene fecha. */
  async calendar(
    wedding: WeddingDetail,
    token: string,
    now = new Date(),
  ): Promise<string | null> {
    const [moments, place] = await Promise.all([
      this.portal.moments(wedding.id),
      this.portal.place(wedding.id),
    ]);
    const event = this.event(wedding, moments.filter(shown), place);
    return (
      event &&
      icsFile(event, {
        uid: `boda-${wedding.id}@unaly`,
        url: rsvpPublicUrl(this.config, token),
        now,
      })
    );
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private event(
    w: WeddingDetail,
    moments: PortalMoment[],
    place: PortalPlace | null,
  ): CalendarEvent | null {
    return calendarEvent({
      title: `Boda de ${w.partnerAName} y ${w.partnerBName}`,
      date: w.date,
      location: place
        ? [place.name, addressOf(place)].filter(Boolean).join(', ')
        : null,
      moments,
    });
  }

  private async attending(
    weddingId: string,
    portal: Portal,
    coming: PortalGuest[],
  ): Promise<PortalInfo['attending']> {
    const [menus, tables] = await Promise.all([
      portal.showMenu
        ? this.catering.listMenus({ weddingId })
        : Promise.resolve([]),
      portal.showTables
        ? this.catering.listTables(weddingId)
        : Promise.resolve([]),
    ]);
    const mine = menus.filter((m) => coming.some((g) => g.menuId === m.id));
    return {
      gifts: portal.gifts,
      showMenu: portal.showMenu,
      showTables: portal.showTables,
      menus: mine.map(publicMenu),
      guests: coming.map((g) => ({
        id: g.id,
        menuId: mine.some((m) => m.id === g.menuId) ? g.menuId : null,
        table: tables.find((t) => t.id === g.tableId)?.name ?? null,
      })),
    };
  }

  /** Quien lleva los contactos de los invitados; la finca no. */
  private async visible(actor: WeddingActor, weddingId: string) {
    const wedding = await this.weddings.findById(weddingId);
    if (
      !wedding ||
      !canSeeWedding(actor, {
        id: weddingId,
        venueId: wedding.venue?.id ?? null,
      })
    )
      throw new WeddingNotFoundError(weddingId);
    if (!canSeeGuestContacts(actor, weddingId))
      throw new WeddingForbiddenError('guests.read');
    return wedding;
  }
}

/** Sin precios ni la descripción interna del menú. */
export const publicMenu = (m: Menu): PortalMenuView => ({
  id: m.id,
  name: m.name,
  courses: DISH_COURSES.map((course) => ({
    course,
    dishes: m.dishes
      .filter((d) => d.course === course)
      .map((d) => ({
        name: d.name,
        description: d.description,
        allergenIds: d.allergens.map((a) => a.id),
      })),
  })).filter((c) => c.dishes.length),
});

/** Muchas direcciones ya llevan la localidad escrita. */
const withCity = (address: string, city?: string | null) =>
  city && !address.toLowerCase().includes(city.toLowerCase())
    ? `${address}, ${city}`
    : address;

function addressOf(p: PortalPlace | null): string | null {
  if (!p) return null;
  return p.address ? withCity(p.address, p.city) : p.city;
}

/** El invitado no ve si algo va tarde sin marcar: es cosa del equipo. */
function publicState(m: PortalMoment, now: Date) {
  const s = stateOf(m, now);
  return s === 'LATE' ? 'PENDING' : s;
}

function waUrl(phone: string): string | null {
  const n = whatsappNumber(phone);
  return n && `https://wa.me/${n}`;
}
