import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingInvalidError,
  WeddingRsvpChangedError,
  WeddingRsvpClosedError,
  WeddingRsvpNotFoundError,
} from '../../domain/errors/wedding.errors';
import { hasNeeds, type GuestDiet } from '../../domain/services/diet';
import {
  answersVersion,
  rsvpOpen,
  type GuestAgeGroup,
  type RsvpStatus,
} from '../../domain/services/guests';
import {
  guestAdded,
  guestChanges,
  guestRemoved,
} from '../../domain/services/history';
import {
  WEDDING_GUEST_REPOSITORY,
  type AllergenRef,
  type GuestData,
  type Guest,
  type RsvpAnswer,
  type GuestGroup,
  type WeddingGuestRepositoryPort,
} from '../ports/wedding-guest-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';

import { weddingOver } from '../../domain/services/guest-portal';
import { DeliveriesUseCases } from './deliveries.use-cases';
import { GuestPortalUseCases, type PortalInfo } from './guest-portal.use-cases';
import { HistoryUseCases } from './history.use-cases';
import {
  MusicRequests,
  type AskInput,
  type GroupMusic,
} from './music-requests';
import { NoticesUseCases } from './notices.use-cases';

/** Lo que ve un invitado al abrir su enlace: sin datos internos de la boda. */
export interface RsvpView {
  wedding: {
    coupleNames: string;
    date: Date | null;
    venueName: string | null;
    venueCity: string | null;
    rsvpDeadline: Date | null;
  };
  group: {
    name: string;
    allowedPlusOnes: number;
    respondedAt: Date | null;
    responseNote: string | null;
    /** Ya dio su consentimiento para tratar alergias y dietas. */
    healthConsent: boolean;
  };
  guests: {
    id: string;
    firstName: string;
    lastName: string | null;
    ageGroup: GuestAgeGroup;
    isPlusOne: boolean;
    rsvpStatus: RsvpStatus;
    dietaryNotes: string | null;
    diet: GuestDiet | null;
    isPregnant: boolean;
    severeAllergy: boolean;
    /** Lo apuntó otra persona y falta que lo confirmen. */
    healthPending: boolean;
    needsBus: boolean;
    allergenIds: string[];
  }[];
  allergens: AllergenRef[];
  isOpen: boolean;
  /** Huella de lo cargado: se devuelve al enviar. */
  version: string;
  /** La boda ya ha pasado. */
  isOver: boolean;
  /** Es el ejemplo que ven los novios, no un grupo de verdad. */
  isPreview: boolean;
  /** Los detalles; `null` si nadie del grupo viene o la boda ya pasó. */
  info: PortalInfo | null;
  /** La web de la boda, si está publicada, con el enlace para crear cuenta. */
  site: { url: string; accountUrl: string | null } | null;
  /** Para pedir canciones; `null` si no viene nadie o ya no se puede. */
  music: RsvpMusic | null;
}

export type RsvpMusic = Pick<GroupMusic, 'until' | 'left' | 'own'>;

export interface RsvpSubmitInput {
  guests: {
    id: string;
    attending: boolean;
    dietaryNotes?: string | null;
    diet?: GuestDiet | null;
    isPregnant?: boolean;
    severeAllergy?: boolean;
    needsBus?: boolean;
    allergenIds?: string[];
  }[];
  /** Lo que no venga de un acompañante que ya estaba, se queda como estaba. */
  plusOnes?: {
    /** El de la respuesta anterior; sin él, es alguien nuevo. */
    id?: string;
    firstName: string;
    lastName?: string | null;
    ageGroup?: GuestAgeGroup;
    dietaryNotes?: string | null;
    diet?: GuestDiet | null;
    isPregnant?: boolean;
    severeAllergy?: boolean;
    needsBus?: boolean;
    allergenIds?: string[];
  }[];
  note?: string | null;
  /** Obligatorio si alguien indica alergias, dieta o embarazo (dato de salud). */
  healthConsent?: boolean;
  /** La de la vista: si ya no coincide, no se guarda. */
  version?: string;
}

const clean = (v: string | null | undefined): string | null => {
  const t = v?.trim();
  return t ? t : null;
};

const nameOf = (g: { firstName: string; lastName?: string | null }) =>
  [g.firstName, g.lastName]
    .map((x) => x?.trim())
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase('es');

/**
 * Quién era ya cada acompañante, para no perder su menú ni su mesa: primero
 * por su id y, si no lo trae (se quitó y se volvió a poner, o la página es
 * antigua), por su nombre. Cada uno se usa una sola vez.
 */
function matchPlusOnes(
  before: Guest[],
  now: NonNullable<RsvpSubmitInput['plusOnes']>,
): (Guest | null)[] {
  const free = [...before];
  const take = (test: (g: Guest) => boolean) => {
    const i = free.findIndex(test);
    return i < 0 ? null : free.splice(i, 1)[0];
  };
  const byId = now.map((p) => (p.id ? take((g) => g.id === p.id) : null));
  return now.map((p, i) => byId[i] ?? take((g) => nameOf(g) === nameOf(p)));
}

/**
 * Confirmación de asistencia desde la web pública, con el enlace del grupo.
 * Sin sesión: el token es la credencial, así que solo se exponen los datos
 * que el grupo necesita para responder.
 */
@Injectable()
export class RsvpUseCases {
  constructor(
    @Inject(WEDDING_GUEST_REPOSITORY)
    private readonly guests: WeddingGuestRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    private readonly deliveries: DeliveriesUseCases,
    private readonly history: HistoryUseCases,
    private readonly notices: NoticesUseCases,
    private readonly portal: GuestPortalUseCases,
    private readonly requests: MusicRequests,
  ) {}

  async view(token: string): Promise<RsvpView> {
    const preview = token ? await this.portal.weddingIdByPreview(token) : null;
    if (preview) return this.preview(preview);
    const { group, wedding } = await this.load(token);
    if (!group.respondedAt) await this.guests.markOpened(group.id);
    const [allergens, info, site, music] = await Promise.all([
      this.guests.listAllergens(),
      this.portal.info(wedding, group.guests),
      this.portal.publishedSite(wedding.id),
      this.music(wedding, group),
    ]);
    return {
      wedding: publicWedding(wedding),
      group: {
        name: group.name,
        allowedPlusOnes: group.allowedPlusOnes,
        respondedAt: group.respondedAt,
        responseNote: group.responseNote,
        healthConsent:
          group.healthConsentAt !== null &&
          !group.guests.some((g) => g.healthNotedAt),
      },
      guests: group.guests.map((g) => ({
        id: g.id,
        firstName: g.firstName,
        lastName: g.lastName,
        ageGroup: g.ageGroup,
        isPlusOne: g.isPlusOne,
        rsvpStatus: g.rsvpStatus,
        dietaryNotes: g.dietaryNotes,
        diet: g.diet,
        isPregnant: g.isPregnant,
        severeAllergy: g.severeAllergy,
        healthPending: g.healthNotedAt !== null,
        needsBus: g.needsBus,
        allergenIds: g.allergens.map((a) => a.id),
      })),
      allergens,
      isOpen: canAnswer(wedding),
      version: answersVersion(group.guests, group.responseNote),
      isOver: weddingOver(wedding.date),
      isPreview: false,
      info: site ? withoutPersonal(info) : info,
      site: site
        ? { url: site, accountUrl: `${site}#invitacion=${group.rsvpToken}` }
        : null,
      music,
    };
  }

  /** Archivo de calendario del grupo (o del ejemplo). */
  async calendar(token: string): Promise<string> {
    const preview = token ? await this.portal.weddingIdByPreview(token) : null;
    const wedding = preview
      ? await this.liveWedding(preview)
      : (await this.load(token)).wedding;
    const file = await this.portal.calendar(wedding, token);
    if (!file) throw new WeddingRsvpNotFoundError();
    return file;
  }

  private async preview(weddingId: string): Promise<RsvpView> {
    const wedding = await this.liveWedding(weddingId);
    const guest = await this.portal.sampleGuest(weddingId);
    const [allergens, info, site] = await Promise.all([
      this.guests.listAllergens(),
      this.portal.info(wedding, [guest]),
      this.portal.publishedSite(weddingId),
    ]);
    return {
      wedding: publicWedding(wedding),
      group: {
        name: 'Familia de ejemplo',
        allowedPlusOnes: 0,
        respondedAt: new Date(),
        responseNote: null,
        healthConsent: false,
      },
      guests: [
        {
          id: guest.id,
          firstName: 'Persona',
          lastName: 'de ejemplo',
          ageGroup: 'ADULT',
          isPlusOne: false,
          rsvpStatus: 'ATTENDING',
          dietaryNotes: null,
          diet: null,
          isPregnant: false,
          severeAllergy: false,
          healthPending: false,
          needsBus: false,
          allergenIds: [],
        },
      ],
      allergens,
      isOpen: false,
      version: '',
      isOver: weddingOver(wedding.date),
      isPreview: true,
      info: site ? withoutPersonal(info) : info,
      site: site ? { url: site, accountUrl: null } : null,
      music: null,
    };
  }

  async submit(token: string, input: RsvpSubmitInput): Promise<RsvpView> {
    const { group, wedding } = await this.load(token);
    if (!canAnswer(wedding)) {
      throw new WeddingRsvpClosedError(
        (wedding.rsvpDeadline ?? wedding.date)!.toISOString().slice(0, 10),
      );
    }
    const invited = group.guests.filter((g) => !g.isPlusOne);
    const byId = new Map(input.guests.map((g) => [g.id, g]));
    if (byId.size !== invited.length || invited.some((g) => !byId.has(g.id))) {
      throw new WeddingInvalidError('Responde por cada persona del grupo.');
    }
    const plusOnes = input.plusOnes ?? [];
    if (plusOnes.length > group.allowedPlusOnes) {
      throw new WeddingInvalidError(
        `Podéis añadir como mucho ${group.allowedPlusOnes} acompañante(s).`,
      );
    }
    const anyAttending = invited.some((g) => byId.get(g.id)!.attending);
    if (plusOnes.length && !anyAttending) {
      throw new WeddingInvalidError(
        'Los acompañantes van con alguien del grupo que asista.',
      );
    }
    const allergenIds = new Set(
      (await this.guests.listAllergens()).map((a) => a.id),
    );
    const validAllergens = (ids: string[] | undefined) =>
      (ids ?? []).filter((id) => allergenIds.has(id));

    const before = matchPlusOnes(
      group.guests.filter((g) => g.isPlusOne),
      plusOnes,
    );
    const plusOneData = plusOnes.map((p, i) => {
      const was = before[i];
      const firstName = p.firstName.trim();
      if (!firstName) {
        throw new WeddingInvalidError('Escribe el nombre del acompañante.');
      }
      const or = <T>(sent: T | undefined, old: T | undefined, none: T): T =>
        sent !== undefined ? sent : (old ?? none);
      const data: GuestData = {
        firstName,
        lastName: clean(or(p.lastName, was?.lastName, null)),
        email: was?.email ?? null,
        phone: was?.phone ?? null,
        ageGroup: or(p.ageGroup, was?.ageGroup, 'ADULT'),
        isPlusOne: true,
        rsvpStatus: 'ATTENDING',
        dietaryNotes: clean(or(p.dietaryNotes, was?.dietaryNotes, null)),
        diet: or(p.diet, was?.diet, null),
        isPregnant: or(p.isPregnant, was?.isPregnant, false),
        severeAllergy: or(p.severeAllergy, was?.severeAllergy, false),
        needsBus: or(p.needsBus, was?.needsBus, false),
        notes: was?.notes ?? null,
        allergenIds: validAllergens(
          or(
            p.allergenIds,
            was?.allergens.map((a) => a.id),
            [],
          ),
        ),
        menuId: was?.menuId ?? null,
      };
      return { guestId: was?.id ?? null, data };
    });

    const answers = invited.map((g): RsvpAnswer => {
      const a = byId.get(g.id)!;
      return {
        guestId: g.id,
        rsvpStatus: a.attending ? 'ATTENDING' : 'DECLINED',
        dietaryNotes: a.attending ? clean(a.dietaryNotes) : null,
        // Una página abierta de antes no los manda: se quedan como estaban.
        diet: a.attending ? (a.diet === undefined ? g.diet : a.diet) : null,
        isPregnant: a.attending && (a.isPregnant ?? g.isPregnant),
        severeAllergy: a.attending && (a.severeAllergy ?? g.severeAllergy),
        needsBus: a.attending && (a.needsBus ?? false),
        allergenIds: a.attending ? validAllergens(a.allergenIds) : [],
      };
    });
    // Alergias, dieta y embarazo son datos de salud: sin consentimiento no se guardan.
    const health = [...answers, ...plusOneData.map((p) => p.data)].some((g) =>
      hasNeeds({ ...g, allergens: g.allergenIds.map((name) => ({ name })) }),
    );
    if (health && !input.healthConsent) {
      throw new WeddingInvalidError(
        'Para guardar alergias, dieta o embarazo necesitamos vuestro consentimiento.',
      );
    }

    const saved = await this.guests.applyRsvp(
      group.id,
      group.weddingId,
      answers,
      plusOneData,
      clean(input.note),
      health,
      input.version,
    );
    if (!saved) throw new WeddingRsvpChangedError();
    await this.deliveries.guestsChanged(group.weddingId);
    const answered = (await this.guests.findGroup(group.id))!;
    await this.recordAnswer(group, answered);
    await this.notices.rsvp(
      group.weddingId,
      group,
      answered.guests.filter((g) => g.rsvpStatus === 'ATTENDING').length,
      answered.guests.length,
    );
    return this.view(token);
  }

  /**
   * Confirma lo que otros apuntaron de sus alergias y dietas, y da permiso para
   * guardarlo. Vale también con el plazo de respuesta cerrado.
   */
  async confirmHealth(token: string, version: string): Promise<RsvpView> {
    const { group, wedding } = await this.load(token);
    if (weddingOver(wedding.date)) throw new WeddingRsvpNotFoundError();
    if (group.guests.some((g) => g.healthNotedAt)) {
      if (!(await this.guests.confirmHealth(group.id, version)))
        throw new WeddingRsvpChangedError();
      await this.history.record({ guest: group.name }, group.weddingId, [
        {
          section: 'GUESTS',
          action: `confirmó las alergias y dietas de ${group.name}`,
        },
      ]);
    }
    return this.view(token);
  }

  /** Pide una canción para el DJ, sin cuenta: con el enlace del grupo. */
  async askSong(token: string, input: AskInput): Promise<RsvpView> {
    const { group, wedding } = await this.load(token);
    await this.requests.ask(wedding, group, null, input);
    return this.view(token);
  }

  private async music(
    wedding: WeddingDetail,
    group: GuestGroup,
  ): Promise<RsvpMusic | null> {
    const { state, isComing, until, left, own } = await this.requests.view(
      wedding,
      group,
    );
    return isComing && (state === 'OPEN' || state === 'PARTY')
      ? { until, left, own }
      : null;
  }

  /** En el historial, lo que ha cambiado con la respuesta del grupo. */
  private async recordAnswer(before: GuestGroup, after: GuestGroup) {
    const was = new Map(before.guests.map((g) => [g.id, g]));
    const still = new Set(after.guests.map((g) => g.id));
    await this.history.record({ guest: before.name }, before.weddingId, [
      ...after.guests.flatMap((g) => {
        const old = was.get(g.id);
        return old ? guestChanges(old, g) : guestAdded(g, after.name);
      }),
      ...before.guests.filter((g) => !still.has(g.id)).map(guestRemoved),
    ]);
  }

  private async load(token: string) {
    const group = token ? await this.guests.findGroupByToken(token) : null;
    if (!group) throw new WeddingRsvpNotFoundError();
    return { group, wedding: await this.liveWedding(group.weddingId) };
  }

  private async liveWedding(id: string): Promise<WeddingDetail> {
    const wedding = await this.weddings.findById(id);
    if (!wedding || wedding.status === 'CANCELLED') {
      throw new WeddingRsvpNotFoundError();
    }
    return wedding;
  }
}

/** Con la web publicada, el menú y la mesa se ven en ella, con cuenta. */
const withoutPersonal = (info: PortalInfo | null): PortalInfo | null =>
  info && {
    ...info,
    attending: info.attending && {
      ...info.attending,
      showMenu: false,
      showTables: false,
      menus: [],
      guests: [],
    },
  };

/** Sin fecha límite se puede cambiar la respuesta hasta que pase la boda. */
const canAnswer = (w: WeddingDetail) =>
  rsvpOpen(w.rsvpDeadline) && !weddingOver(w.date);

const publicWedding = (w: WeddingDetail): RsvpView['wedding'] => ({
  coupleNames: `${w.partnerAName} y ${w.partnerBName}`,
  date: w.date,
  venueName: w.venue?.name ?? null,
  venueCity: w.venue?.city ?? null,
  rsvpDeadline: w.rsvpDeadline,
});
