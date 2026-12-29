import { Inject, Injectable } from '@nestjs/common';
import { MagicLinkUseCase } from '../../../iam/application/use-cases/magic-link.use-case';
import {
  WeddingDateTakenError,
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
  WeddingVenueNotFoundError,
} from '../../domain/errors/wedding.errors';
import { CATERER_ACCOUNTS } from '../../domain/services/active-roles';
import {
  canSeeWedding,
  canSeeWeddingAmounts,
  plannerCan,
  plannerPermissions,
  plannerSeesAll,
  primaryProfile,
  profilesOf,
  weddingScopeOf,
  weddingTitle,
  type PlannerPermissions,
  type WeddingActor,
  type WeddingProfile,
  type WeddingStatus,
} from '../../domain/services/wedding-actor';
import type { ChangeEntry } from '../../domain/services/history';
import { partnerNames } from '../../domain/services/onboarding';
import { personName } from '../../domain/services/team';
import {
  WEDDING_OFFER_REPOSITORY,
  type WeddingOfferRepositoryPort,
} from '../ports/wedding-offer-repository.port';
import { canSeeOffer, leadsToWedding } from '../../domain/services/offers';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingListFilter,
  type WeddingListItem,
  type WeddingPack,
  type WeddingPerson,
  type WeddingRepositoryPort,
  type WeddingUpdateData,
} from '../ports/wedding-repository.port';
import {
  WEDDING_VENUE_REPOSITORY,
  type WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';
import {
  WEDDING_TEAM_REPOSITORY,
  type WeddingTeamRepositoryPort,
} from '../ports/wedding-team-repository.port';
import { HistoryUseCases } from './history.use-cases';
import { NoticesUseCases } from './notices.use-cases';
import {
  WEDDING_CATERER_REPOSITORY,
  type WeddingCatererRepositoryPort,
} from '../ports/wedding-caterer-repository.port';
import { WeddingActorResolver } from './wedding-actor.resolver';

/** Días que la finca guarda una pre-reserva antes de liberarla. */
export const HOLD_DAYS = 14;

/** Datos de los 4 pasos del alta: pareja, fecha y finca, paquete, equipo. */
export interface CreateWeddingInput {
  partnerAName: string;
  partnerBName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  partnerALastName?: string | null;
  partnerBLastName?: string | null;
  partnerBEmail?: string | null;
  partnerBPhone?: string | null;
  leadSource: string | null;
  date: Date | null;
  estimatedGuests: number | null;
  venueId: string | null;
  packId: string | null;
  budgetTargetCents: number | null;
  coordinatorId: string | null;
  notes: string | null;
  /** Crea la cuenta de los novios y les manda el enlace a su app. */
  inviteCouple: boolean;
  /** Pide la fecha a la finca como reserva provisional. */
  requestVenueHold: boolean;
  /** Presupuesto firmado de la finca del que sale: ya tiene la fecha. */
  offerId?: string | null;
}

export interface UpdateWeddingInput {
  title?: string;
  partnerAName?: string;
  partnerBName?: string;
  contactEmail?: string | null;
  contactPhone?: string | null;
  partnerALastName?: string | null;
  partnerBLastName?: string | null;
  partnerBEmail?: string | null;
  partnerBPhone?: string | null;
  leadSource?: string | null;
  date?: Date | null;
  status?: WeddingStatus;
  venueId?: string | null;
  packId?: string | null;
  coordinatorId?: string | null;
  estimatedGuests?: number | null;
  budgetTargetCents?: number | null;
  rsvpDeadline?: Date | null;
  catererId?: string | null;
  notes?: string | null;
}

export interface WeddingContext {
  user: WeddingPerson;
  profiles: WeddingProfile[];
  primaryProfile: WeddingProfile | null;
  canManage: boolean;
  canManageAgents: boolean;
  /** Nivel del organizador por área y si ve todas las bodas. */
  permissions: PlannerPermissions;
  venues: { id: string; name: string; role: 'MANAGER' | 'STAFF' }[];
  weddings: { id: string; title: string; date: Date | null }[];
  /** Caterings en cuyo equipo está. */
  caterers: { id: string; name: string }[];
  /** Si los caterings entran con cuenta propia. */
  catererAccounts: boolean;
}

/** Estados en los que la boda ocupa la fecha de la finca. */
const OCCUPYING: WeddingStatus[] = [
  'INQUIRY',
  'BOOKED',
  'CELEBRATED',
  'CLOSED',
];

@Injectable()
export class WeddingsUseCases {
  constructor(
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
    private readonly actors: WeddingActorResolver,
    private readonly magicLink: MagicLinkUseCase,
    @Inject(WEDDING_TEAM_REPOSITORY)
    private readonly team: WeddingTeamRepositoryPort,
    private readonly history: HistoryUseCases,
    private readonly notices: NoticesUseCases,
    @Inject(WEDDING_CATERER_REPOSITORY)
    private readonly caterers: WeddingCatererRepositoryPort,
    @Inject(WEDDING_OFFER_REPOSITORY)
    private readonly offers: WeddingOfferRepositoryPort,
  ) {}

  /** Perfil del usuario: qué vistas puede abrir y sobre qué fincas/bodas. */
  async context(actor: WeddingActor): Promise<WeddingContext> {
    const user = await this.actors.findUser(actor.userId);
    if (!user) throw new WeddingForbiddenError('context');
    const [venues, weddings, caterers] = await Promise.all([
      actor.venues.length
        ? this.venues.list({ venueIds: actor.venues.map((v) => v.venueId) })
        : Promise.resolve([]),
      Promise.all(
        actor.coupleWeddingIds.map((id) => this.weddings.findById(id)),
      ),
      actor.catererIds?.length
        ? this.caterers.membershipsOf(actor.userId)
        : Promise.resolve([]),
    ]);
    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      profiles: profilesOf(actor),
      primaryProfile: primaryProfile(actor),
      canManage: plannerCan(actor, 'weddings', 'WRITE'),
      canManageAgents: await this.actors.managesAgents(actor.userId),
      permissions: plannerPermissions(actor),
      venues: venues.map((v) => ({
        id: v.id,
        name: v.name,
        role: actor.venues.find((m) => m.venueId === v.id)!.role,
      })),
      weddings: weddings
        .filter((w): w is WeddingDetail => w !== null)
        .map((w) => ({ id: w.id, title: w.title, date: w.date })),
      caterers,
      catererAccounts: CATERER_ACCOUNTS,
    };
  }

  async list(
    actor: WeddingActor,
    filter: WeddingListFilter,
  ): Promise<{ items: WeddingListItem[]; total: number }> {
    const scope = weddingScopeOf(actor);
    if (!scope.all && !scope.venueIds.length && !scope.weddingIds.length) {
      return { items: [], total: 0 };
    }
    const page = await this.weddings.list(scope, filter);
    return { ...page, items: page.items.map((w) => this.redact(actor, w)) };
  }

  async countByStatus(
    actor: WeddingActor,
  ): Promise<Record<WeddingStatus, number>> {
    return this.weddings.countByStatus(weddingScopeOf(actor));
  }

  async get(actor: WeddingActor, id: string): Promise<WeddingDetail> {
    const wedding = await this.weddings.findById(id);
    if (
      !wedding ||
      !canSeeWedding(actor, { id, venueId: wedding.venue?.id ?? null })
    ) {
      throw new WeddingNotFoundError(id);
    }
    return this.redact(actor, wedding);
  }

  async create(
    actor: WeddingActor,
    input: CreateWeddingInput,
  ): Promise<WeddingDetail> {
    if (!plannerCan(actor, 'weddings', 'WRITE'))
      throw new WeddingForbiddenError('wedding.create');
    // Quien solo ve sus bodas la coordina por defecto, para no perderla de vista.
    const coordinatorId = plannerSeesAll(actor)
      ? input.coordinatorId
      : (input.coordinatorId ?? actor.userId);
    const partnerAName = input.partnerAName.trim();
    const partnerBName = input.partnerBName.trim();
    if (!partnerAName || !partnerBName) {
      throw new WeddingInvalidError('Escribe los nombres de los dos novios.');
    }
    const people = {
      partnerAName,
      partnerBName,
      partnerALastName: input.partnerALastName?.trim() || null,
      partnerBLastName: input.partnerBLastName?.trim() || null,
      contactEmail: input.contactEmail?.trim() || null,
      partnerBEmail: input.partnerBEmail?.trim() || null,
    };
    const invited = input.inviteCouple ? accessOf(people) : [];
    if (input.inviteCouple && !invited.length) {
      throw new WeddingInvalidError(
        'Para invitar a la pareja a su app hace falta su email.',
      );
    }
    if (input.requestVenueHold && (!input.venueId || !input.date)) {
      throw new WeddingInvalidError(
        'Para pedir la fecha a la finca elige la finca y la fecha.',
      );
    }
    await this.assertRefs(input);
    const offer = input.offerId
      ? await this.assertOffer(actor, input.offerId, input)
      : null;
    if (!offer && input.venueId && input.date)
      await this.assertDateFree(input.venueId, input.date);

    // La cuenta de los novios se resuelve antes de crear la boda: si el email
    // está cogido por un usuario del backoffice, no queda nada a medias.
    const couple: { id: string; name: string | null }[] = [];
    for (const { email, firstName, lastName } of invited) {
      const { id } = await this.actors.findOrCreateUser({
        email,
        userType: 'APP',
        firstName,
        lastName,
      });
      couple.push({ id, name: invited.length > 1 ? firstName : null });
    }

    // Si la pareja lo guardó en su cuenta, ya tiene boda: es la misma.
    const saved = input.offerId
      ? await this.offers.savedIn(input.offerId)
      : null;
    const own = saved && (await this.weddings.findById(saved.weddingId));
    const joinWeddingId = own && !own.venue ? own.id : null;

    const id = await this.weddings.create(
      {
        title: weddingTitle(partnerAName, partnerBName),
        ...people,
        contactEmail: people.contactEmail?.toLowerCase() ?? null,
        partnerBEmail: people.partnerBEmail?.toLowerCase() ?? null,
        contactPhone: input.contactPhone?.trim() || null,
        partnerBPhone: input.partnerBPhone?.trim() || null,
        leadSource: input.leadSource?.trim() || null,
        date: input.date,
        status: 'INQUIRY',
        venueId: input.venueId,
        coordinatorId,
        packId: input.packId,
        estimatedGuests: input.estimatedGuests,
        budgetTargetCents: input.budgetTargetCents,
        notes: input.notes?.trim() || null,
      },
      {
        offerId: input.offerId ?? null,
        joinWeddingId,
        hold:
          input.requestVenueHold && !offer?.signed
            ? { status: 'HOLD', holdUntil: addDays(new Date(), HOLD_DAYS) }
            : null,
        coupleUserIds: [...new Set(couple.map((c) => c.id))],
      },
    );

    if (!plannerSeesAll(actor) && coordinatorId !== actor.userId)
      await this.team.addToWedding(id, actor.userId);
    for (const c of couple)
      await this.sendCoupleInvite(c.id, partnerAName, partnerBName, c.name);
    await this.history.record({ actor }, id, [
      { section: 'WEDDING', action: 'dio de alta la boda' },
      ...(couple.length ? [COUPLE_INVITED] : []),
    ]);
    return (await this.weddings.findById(id))!;
  }

  async update(
    actor: WeddingActor,
    id: string,
    input: UpdateWeddingInput,
  ): Promise<WeddingDetail> {
    if (!plannerCan(actor, 'weddings', 'WRITE', id))
      throw new WeddingForbiddenError('wedding.update');
    const current = await this.weddings.findById(id);
    if (!current) throw new WeddingNotFoundError(id);

    const patch: WeddingUpdateData = {};
    const text = (v: string | null | undefined) =>
      v === undefined ? undefined : v?.trim() ? v.trim() : null;

    if (input.partnerAName !== undefined || input.partnerBName !== undefined) {
      const a = (input.partnerAName ?? current.partnerAName).trim();
      const b = (input.partnerBName ?? current.partnerBName).trim();
      if (!a || !b)
        throw new WeddingInvalidError('Escribe los nombres de los dos novios.');
      patch.partnerAName = a;
      patch.partnerBName = b;
      if (
        input.title === undefined &&
        current.title ===
          weddingTitle(current.partnerAName, current.partnerBName)
      ) {
        patch.title = weddingTitle(a, b);
      }
    }
    if (input.title !== undefined) {
      const t = input.title.trim();
      if (!t) throw new WeddingInvalidError('La boda necesita un nombre.');
      patch.title = t;
    }
    const email = text(input.contactEmail);
    patch.contactEmail = email ? email.toLowerCase() : email;
    patch.contactPhone = text(input.contactPhone);
    patch.partnerALastName = text(input.partnerALastName);
    patch.partnerBLastName = text(input.partnerBLastName);
    const emailB = text(input.partnerBEmail);
    patch.partnerBEmail = emailB ? emailB.toLowerCase() : emailB;
    patch.partnerBPhone = text(input.partnerBPhone);
    patch.leadSource = text(input.leadSource);
    patch.notes = text(input.notes);
    if (input.date !== undefined) patch.date = input.date;
    if (input.status !== undefined) patch.status = input.status;
    if (input.venueId !== undefined) patch.venueId = input.venueId;
    if (input.packId !== undefined) patch.packId = input.packId;
    if (input.coordinatorId !== undefined)
      patch.coordinatorId = input.coordinatorId;
    if (input.estimatedGuests !== undefined)
      patch.estimatedGuests = input.estimatedGuests;
    if (input.budgetTargetCents !== undefined)
      patch.budgetTargetCents = input.budgetTargetCents;
    // El pack y el presupuesto objetivo son cosa de quien lleva el dinero.
    if (!plannerCan(actor, 'finance', 'WRITE', id)) {
      delete patch.packId;
      delete patch.budgetTargetCents;
    }
    if (input.rsvpDeadline !== undefined)
      patch.rsvpDeadline = input.rsvpDeadline;
    const newCaterer =
      input.catererId !== undefined &&
      input.catererId !== (current.caterer?.id ?? null);
    if (newCaterer) {
      if (input.catererId) await this.assertCaterer(input.catererId);
      patch.catererId = input.catererId;
    }

    await this.assertRefs({
      venueId: input.venueId ?? null,
      packId: input.packId ?? null,
      coordinatorId: input.coordinatorId ?? null,
    });

    const venueId =
      patch.venueId !== undefined ? patch.venueId : (current.venue?.id ?? null);
    const date = patch.date !== undefined ? patch.date : current.date;
    const status = patch.status ?? current.status;
    const occupies = OCCUPYING.includes(status);
    if (venueId && date && occupies)
      await this.assertDateFree(venueId, date, id);

    await this.weddings.update(id, patch);
    // Lo que vio el catering de antes no lo ha visto el nuevo.
    if (newCaterer) await this.caterers.clearReceipts(id);
    // Si solo ve sus bodas y le pasa la coordinación a otra persona, sigue
    // en el equipo de la boda.
    if (
      !plannerSeesAll(actor) &&
      patch.coordinatorId !== undefined &&
      patch.coordinatorId !== actor.userId
    )
      await this.team.addToWedding(id, actor.userId);

    // La reserva de la fecha sigue a la boda: confirmar la boda la confirma,
    // cancelarla o quitarle finca/fecha la libera, y moverla la traslada.
    const hadHold = current.venueHold;
    const holdStatus: 'HOLD' | 'BOOKED' | null =
      !venueId || !date || !occupies
        ? null
        : status === 'INQUIRY'
          ? hadHold
            ? hadHold.status
            : null
          : 'BOOKED';
    if (holdStatus && venueId && date) {
      await this.weddings.setVenueHold(id, {
        venueId,
        date,
        status: holdStatus,
        holdUntil:
          holdStatus === 'HOLD'
            ? (hadHold?.holdUntil ?? addDays(new Date(), HOLD_DAYS))
            : null,
      });
    } else if (hadHold) {
      await this.weddings.setVenueHold(id, null);
    }

    const updated = (await this.weddings.findById(id))!;
    if (updated.venue?.id !== current.venue?.id)
      await this.notices.venueChanged(id);
    if (newCaterer && input.catererId) await this.notices.catererAssigned(id);
    await this.history.record({ actor }, id, weddingChanges(current, updated));
    return updated;
  }

  /**
   * Crea (si hace falta) la cuenta de los novios y les reenvía el enlace a su
   * app. Sin email, a cada uno de los que lo tengan puesto.
   */
  async inviteCouple(
    actor: WeddingActor,
    id: string,
    email: string | null,
  ): Promise<WeddingDetail> {
    if (!plannerCan(actor, 'weddings', 'WRITE', id))
      throw new WeddingForbiddenError('wedding.invite');
    const wedding = await this.weddings.findById(id);
    if (!wedding) throw new WeddingNotFoundError(id);
    const known = accessOf(wedding);
    const wanted = email?.trim().toLowerCase();
    const targets = wanted
      ? [
          known.find((p) => p.email.toLowerCase() === wanted) ?? {
            email: wanted,
            firstName: wedding.couple.length ? null : wedding.partnerAName,
            lastName: null,
          },
        ]
      : known;
    if (!targets.length) {
      throw new WeddingInvalidError(
        'La boda no tiene el email de ninguno de los dos.',
      );
    }
    for (const t of targets) {
      const user = await this.actors.findOrCreateUser({
        ...t,
        userType: 'APP',
      });
      await this.weddings.addCouple(id, user.id);
      if (!wedding.contactEmail && !known.length)
        await this.weddings.update(id, { contactEmail: user.email });
      await this.sendCoupleInvite(
        user.id,
        wedding.partnerAName,
        wedding.partnerBName,
        known.length > 1 ? t.firstName : null,
      );
    }
    await this.history.record({ actor }, id, [COUPLE_INVITED]);
    return (await this.weddings.findById(id))!;
  }

  /**
   * Quien ya ha entrado invita a su pareja. Mientras la otra persona no entre
   * se le puede reenviar el enlace o corregir el email; después, ya no.
   */
  async invitePartner(
    actor: WeddingActor,
    id: string,
    email: string,
  ): Promise<WeddingDetail> {
    if (!actor.coupleWeddingIds.includes(id))
      throw new WeddingForbiddenError('wedding.invitePartner');
    const wedding = await this.weddings.findById(id);
    if (!wedding) throw new WeddingNotFoundError(id);
    const inviter = await this.actors.findUser(actor.userId);
    const target = email.trim().toLowerCase();
    if (target === inviter?.email.toLowerCase())
      throw new WeddingInvalidError(
        'Ese es tu email. Escribe el de tu pareja, para que tenga su propio acceso.',
      );
    const others = wedding.couple.filter((c) => c.id !== actor.userId);
    if (others.some((c) => c.lastLoginAt) || others.length > 1)
      throw new WeddingInvalidError('Ya estáis los dos en la app.');

    const { me, partner } = partnerNames(wedding, inviter?.firstName ?? null);
    const user = await this.actors.findOrCreateUser({
      email: target,
      userType: 'APP',
      firstName: partner,
      lastName: null,
    });
    // Nadie mete en su boda a quien ya lleva la suya.
    const theirs = await this.weddings.coupleWeddingIdsOf(user.id);
    if (theirs.some((w) => w !== id))
      throw new WeddingInvalidError(
        'Ese email ya se usa en otra boda. Probad con otro o escribid a la organización.',
      );
    for (const c of others)
      if (c.id !== user.id) await this.weddings.removeCouple(id, c.id);
    await this.weddings.addCouple(id, user.id);
    // Su email, en su ficha: si estaba vacío o era el que se ha corregido.
    const slot =
      partner === wedding.partnerBName ? 'partnerBEmail' : 'contactEmail';
    if (!wedding[slot] || others.some((c) => c.email === wedding[slot]))
      await this.weddings.update(id, { [slot]: target });
    await this.magicLink.send(user, {
      subject: `${me} te invita a preparar vuestra boda`,
      title: 'Vuestra boda, también en tu móvil',
      intro: `Hola, ${partner}. ${me} ya está en la app de vuestra boda y te ha dado acceso: los dos veis y cambiáis lo mismo. No hace falta contraseña: entra con este enlace y la app te recordará.`,
      cta: 'Entrar en nuestra boda',
    });
    await this.history.record({ actor }, id, [
      { section: 'ACCESS', action: 'invitó a su pareja a la app' },
    ]);
    return (await this.weddings.findById(id))!;
  }

  async packs(actor: WeddingActor): Promise<WeddingPack[]> {
    if (!plannerCan(actor, 'weddings', 'READ'))
      throw new WeddingForbiddenError('packs');
    return this.weddings.listPacks();
  }

  async planners(actor: WeddingActor): Promise<WeddingPerson[]> {
    if (!plannerCan(actor, 'weddings', 'READ'))
      throw new WeddingForbiddenError('planners');
    return this.weddings.listPlanners();
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  /** Con `name`, a cada uno el suyo; sin él, un correo para los dos. */
  private async sendCoupleInvite(
    userId: string,
    a: string,
    b: string,
    name: string | null,
  ) {
    const user = await this.actors.findUser(userId);
    if (!user) return;
    await this.magicLink.send(user, {
      subject: `${a} y ${b}: vuestra boda ya está en marcha`,
      title: 'Vuestra boda, en vuestro móvil',
      intro: `Hola, ${name ?? `${a} y ${b}`}. Ya podéis entrar en la app de vuestra boda para preparar la lista de invitados y seguir cada paso con nosotros. No hace falta contraseña: entrad con este enlace y la app os recordará.`,
      cta: 'Entrar en nuestra boda',
    });
  }

  private async assertRefs(input: {
    venueId: string | null;
    packId: string | null;
    coordinatorId: string | null;
  }) {
    if (input.venueId) {
      const venue = await this.venues.findById(input.venueId);
      if (!venue || !venue.isActive)
        throw new WeddingVenueNotFoundError(input.venueId);
    }
    if (input.packId && !(await this.weddings.packExists(input.packId))) {
      throw new WeddingInvalidError('Ese paquete no existe.');
    }
    if (
      input.coordinatorId &&
      !(await this.weddings.isPlanner(input.coordinatorId))
    ) {
      throw new WeddingInvalidError(
        'El coordinador tiene que ser del equipo organizador.',
      );
    }
  }

  /**
   * Solo se da de alta lo que se firmó o lo que les interesa sin firma: esa
   * finca, ese día y una vez. Sin firma, la fecha puede haberse ocupado.
   */
  private async assertOffer(
    actor: WeddingActor,
    offerId: string,
    input: CreateWeddingInput,
  ) {
    const offer = await this.offers.find(offerId);
    if (!offer || !canSeeOffer(actor, offer))
      throw new WeddingInvalidError('Ese presupuesto ya no existe.');
    if (!leadsToWedding(offer))
      throw new WeddingInvalidError(
        offer.asksSignature
          ? 'Ese presupuesto no está firmado.'
          : 'La pareja aún no ha dicho que le interesa ese presupuesto.',
      );
    if (offer.weddingId)
      throw new WeddingInvalidError(
        'La boda de ese presupuesto ya está dada de alta.',
      );
    if (
      !offer.date ||
      input.venueId !== offer.venueId ||
      input.date?.toISOString().slice(0, 10) !== offer.date
    )
      throw new WeddingInvalidError(
        'La finca y la fecha tienen que ser las del presupuesto.',
      );
    const signed = offer.status === 'SIGNED';
    if (
      !signed &&
      (await this.offers.dateStatus(
        offer.venueId,
        offer.date,
        offerId,
        new Date(),
      )) !== 'FREE'
    )
      throw new WeddingDateTakenError(offer.venueId, offer.date);
    return { signed };
  }

  private async assertCaterer(id: string) {
    const caterer = await this.caterers.find(id);
    if (!caterer?.isCatering)
      throw new WeddingInvalidError('Ese proveedor no es de catering.');
    if (!caterer.isActive)
      throw new WeddingInvalidError('Ese catering está desactivado.');
  }

  private async assertDateFree(
    venueId: string,
    date: Date,
    exceptWeddingId?: string,
  ) {
    const status = (
      await this.venues.availabilityOn(date, exceptWeddingId)
    ).get(venueId);
    if (status && status !== 'FREE') {
      throw new WeddingDateTakenError(venueId, date.toISOString().slice(0, 10));
    }
  }

  /** La finca no ve los importes de la pareja. */
  private redact<T extends WeddingListItem>(actor: WeddingActor, w: T): T {
    if (canSeeWeddingAmounts(actor, w.id)) return w;
    return 'pack' in w
      ? { ...w, budgetTargetCents: null, pack: null }
      : { ...w, budgetTargetCents: null };
  }
}

/** Con qué email entra cada uno, si lo han dado. El mismo para los dos, una vez. */
function accessOf(w: {
  partnerAName: string;
  partnerBName: string;
  partnerALastName: string | null;
  partnerBLastName: string | null;
  contactEmail: string | null;
  partnerBEmail: string | null;
}): { email: string; firstName: string | null; lastName: string | null }[] {
  const out = [
    {
      email: w.contactEmail,
      firstName: w.partnerAName,
      lastName: w.partnerALastName,
    },
    {
      email: w.partnerBEmail,
      firstName: w.partnerBName,
      lastName: w.partnerBLastName,
    },
  ].flatMap((p) => (p.email ? [{ ...p, email: p.email }] : []));
  return out.filter(
    (p, i) =>
      out.findIndex((x) => x.email.toLowerCase() === p.email.toLowerCase()) ===
      i,
  );
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 24 * 60 * 60 * 1000);
}

const COUPLE_INVITED: ChangeEntry = {
  section: 'ACCESS',
  action: 'mandó a la pareja el enlace para entrar en la app',
};

const STATUS_LABEL: Record<WeddingStatus, string> = {
  INQUIRY: 'Solicitud',
  BOOKED: 'Confirmada',
  CELEBRATED: 'Celebrada',
  CLOSED: 'Cerrada',
  CANCELLED: 'Cancelada',
};

const dateText = (d: Date | null) =>
  d
    ? d.toLocaleDateString('es-ES', { dateStyle: 'long', timeZone: 'UTC' })
    : 'Sin fecha';

/** Lo del dinero no se apunta: el historial también lo ven quienes no lo ven. */
function weddingChanges(
  before: WeddingDetail,
  after: WeddingDetail,
): ChangeEntry[] {
  const out: ChangeEntry[] = [];
  const add = (action: string, a: string, b: string) => {
    if (a !== b) out.push({ section: 'WEDDING', action, before: a, after: b });
  };
  add('cambió el nombre de la boda', before.title, after.title);
  add(
    'cambió la fecha de la boda',
    dateText(before.date),
    dateText(after.date),
  );
  add(
    'cambió el estado de la boda',
    STATUS_LABEL[before.status],
    STATUS_LABEL[after.status],
  );
  add(
    'cambió la finca',
    before.venue?.name ?? 'Sin finca',
    after.venue?.name ?? 'Sin finca',
  );
  add(
    'cambió el catering',
    before.caterer?.name ?? 'Sin catering',
    after.caterer?.name ?? 'Sin catering',
  );
  add(
    'cambió la fecha límite para confirmar',
    dateText(before.rsvpDeadline),
    dateText(after.rsvpDeadline),
  );
  const coordinator = (w: WeddingDetail) =>
    w.coordinator ? personName(w.coordinator) : 'Nadie';
  if (before.coordinator?.id !== after.coordinator?.id)
    out.push({
      section: 'ACCESS',
      action: 'cambió quién coordina la boda',
      before: coordinator(before),
      after: coordinator(after),
    });
  if (
    before.contactEmail !== after.contactEmail ||
    before.contactPhone !== after.contactPhone ||
    before.partnerALastName !== after.partnerALastName ||
    before.partnerBLastName !== after.partnerBLastName ||
    before.partnerBEmail !== after.partnerBEmail ||
    before.partnerBPhone !== after.partnerBPhone
  )
    out.push({
      section: 'WEDDING',
      action: 'cambió los datos de la pareja',
    });
  return out;
}
