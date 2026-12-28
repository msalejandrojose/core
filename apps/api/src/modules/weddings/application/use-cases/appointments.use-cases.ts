import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import { CATERER_ACCOUNTS } from '../../domain/services/active-roles';
import {
  agendaProblem,
  APPOINTMENT_KINDS,
  APPOINTMENT_NAME,
  canDecide,
  canEditAgenda,
  freeSlots,
  HORIZON_DAYS,
  isHost,
  slotText,
  type AgendaHour,
  type AppointmentHost,
  type AppointmentKind,
  type Slot,
} from '../../domain/services/appointments';
import { inCatererWindow } from '../../domain/services/caterer';
import { addDays, localDate } from '../../domain/services/reminders';
import {
  plannerCan,
  plannerSeesAll,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_APPOINTMENT_REPOSITORY,
  type AppointmentRow,
  type WeddingAppointmentRepositoryPort,
} from '../ports/wedding-appointment-repository.port';
import {
  WEDDING_CATERER_REPOSITORY,
  type WeddingCatererRepositoryPort,
} from '../ports/wedding-caterer-repository.port';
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
import { NoticesUseCases } from './notices.use-cases';

const TAKEN = 'Ese hueco ya no está libre. Elige otro.';
/** Los datos de quien pidió una visita sin cuenta, tras la visita. */
const CONTACT_DAYS = 30;

/** Con quién es una cita, ya comprobado. */
export interface Place {
  host: AppointmentHost;
  name: string;
}

export interface AppointmentView extends AppointmentRow {
  canDecide: boolean;
  canCancel: boolean;
}

/** Qué se puede pedir para una boda y en qué huecos. */
export interface AppointmentOption {
  kind: AppointmentKind;
  placeName: string | null;
  slots: Slot[];
  /** Por qué no hay huecos, si no los hay. */
  problem: string | null;
}

export interface AgendaView {
  hours: AgendaHour[];
  canEdit: boolean;
}

/**
 * Citas para probar el menú o visitar la finca. Se piden sobre un hueco libre
 * y las confirma la finca o el catering; si las pone quien recibe, quedan
 * confirmadas.
 */
@Injectable()
export class AppointmentsUseCases {
  private readonly logger = new Logger(AppointmentsUseCases.name);

  constructor(
    @Inject(WEDDING_APPOINTMENT_REPOSITORY)
    private readonly repo: WeddingAppointmentRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
    @Inject(WEDDING_CATERER_REPOSITORY)
    private readonly caterers: WeddingCatererRepositoryPort,
    private readonly history: HistoryUseCases,
    private readonly notices: NoticesUseCases,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly config: ConfigService,
  ) {}

  // ── Con quién y cuándo ────────────────────────────────────────────────

  /**
   * Con quién es la cita de una boda: la visita, con su finca; la prueba de
   * menú, con su catering o, si cocina la finca o el catering no tiene
   * cuenta, con la finca.
   */
  async placeOf(
    actor: WeddingActor,
    kind: AppointmentKind,
    weddingId: string,
    now = new Date(),
  ): Promise<Place & { wedding: WeddingDetail }> {
    const w = await this.weddings.findById(weddingId);
    if (!w) throw new WeddingNotFoundError(weddingId);
    const place: Place | null =
      kind === 'TASTING' && w.caterer && (CATERER_ACCOUNTS || !w.venue)
        ? { host: { supplierId: w.caterer.id }, name: w.caterer.name }
        : w.venue && { host: { venueId: w.venue.id }, name: w.venue.name };
    if (
      !actor.coupleWeddingIds.includes(w.id) &&
      !plannerCan(actor, 'weddings', 'WRITE', w.id) &&
      !(place && isHost(actor, place.host))
    )
      throw new WeddingNotFoundError(weddingId);
    if (!place)
      throw new WeddingInvalidError(
        kind === 'TASTING'
          ? 'La boda todavía no tiene catering ni finca.'
          : 'La boda todavía no tiene finca.',
      );
    if (w.status === 'CANCELLED')
      throw new WeddingInvalidError('La boda está cancelada.');
    if (
      (w.status !== 'INQUIRY' && w.status !== 'BOOKED') ||
      (w.date && dayOf(w.date) < localDate(now))
    )
      throw new WeddingInvalidError('La boda ya se ha celebrado.');
    if ('supplierId' in place.host && !inCatererWindow(w, now))
      throw new WeddingInvalidError(
        'La prueba de menú se pide cuando la boda está confirmada.',
      );
    return { ...place, wedding: w };
  }

  /**
   * Las citas que esta persona puede pedir para una boda, con sus huecos
   * libres antes del día de la boda. El catering solo ve las pruebas de menú;
   * la finca, lo que se hace con ella.
   */
  async options(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<AppointmentOption[]> {
    const out: AppointmentOption[] = [];
    let denied: WeddingNotFoundError | null = null;
    for (const kind of APPOINTMENT_KINDS) {
      try {
        const place = await this.placeOf(actor, kind, weddingId, now);
        const slots = await this.slots(
          place.host,
          untilWedding(place.wedding),
          now,
        );
        out.push({
          kind,
          placeName: place.name,
          slots,
          problem: slots.length
            ? null
            : `${place.name} no tiene horas libres para citas.`,
        });
      } catch (e) {
        if (e instanceof WeddingNotFoundError) denied = e;
        else if (e instanceof WeddingInvalidError)
          out.push({ kind, placeName: null, slots: [], problem: e.message });
        else throw e;
      }
    }
    if (denied && !out.length) throw denied;
    return out;
  }

  /** Una finca abierta a visitas de quien aún no es cliente. */
  async publicPlace(venueId: string): Promise<Place> {
    const v = await this.venues.findById(venueId);
    if (!v?.isActive) throw new WeddingInvalidError('No existe esa finca.');
    return { host: { venueId: v.id }, name: v.name };
  }

  async slots(
    host: AppointmentHost,
    range: { from?: string; to?: string } = {},
    now = new Date(),
  ): Promise<Slot[]> {
    const hours = await this.repo.hours(host);
    if (!hours.length) return [];
    const today = localDate(now);
    const until = addDays(today, HORIZON_DAYS + 1);
    const [taken, days] = await Promise.all([
      this.repo.taken(host, now, new Date(`${until}T23:59:59Z`)),
      this.repo.busyDays(host, new Date(today), new Date(until)),
    ]);
    return freeSlots(hours, { taken, days: new Set(days) }, { ...range, now });
  }

  /** El hueco que empieza a esa hora, si sigue libre. */
  async freeSlot(
    host: AppointmentHost,
    startsAt: Date,
    now = new Date(),
  ): Promise<Slot> {
    const slot = (await this.slots(host, {}, now)).find(
      (s) => s.startsAt.getTime() === startsAt.getTime(),
    );
    if (!slot) throw new WeddingInvalidError(TAKEN);
    return slot;
  }

  // ── Pedir ─────────────────────────────────────────────────────────────

  async request(
    actor: WeddingActor,
    input: {
      kind: AppointmentKind;
      weddingId: string;
      startsAt: Date;
      people: number | null;
    },
    now = new Date(),
  ): Promise<AppointmentRow> {
    const { host, name, wedding } = await this.placeOf(
      actor,
      input.kind,
      input.weddingId,
      now,
    );
    if (wedding.date && localDate(input.startsAt) >= dayOf(wedding.date))
      throw new WeddingInvalidError(
        'La cita tiene que ser antes del día de la boda.',
      );
    const slot = await this.freeSlot(host, input.startsAt, now);
    const own = isHost(actor, host);
    const id = await this.repo.create({
      ...slot,
      kind: input.kind,
      status: own ? 'CONFIRMED' : 'REQUESTED',
      host,
      weddingId: input.weddingId,
      people: input.people,
      requestedById: actor.userId,
      contactEmail: null,
    });
    if (!id) throw new WeddingInvalidError(TAKEN);
    const row = (await this.repo.find(id))!;
    await this.record(
      actor,
      row,
      `${own ? 'puso' : 'pidió'} una ${APPOINTMENT_NAME[row.kind]} en ${name} para el ${slotText(row.startsAt)}`,
    );
    await this.notices.appointment(row, actor.userId, now);
    return row;
  }

  /** Pedirla a mano, desde la app o el backoffice. */
  async ask(
    actor: WeddingActor,
    input: Parameters<AppointmentsUseCases['request']>[1],
  ): Promise<AppointmentView> {
    return view(actor, await this.request(actor, input));
  }

  /** Desde la web, con el permiso de la persona para escribirle. */
  async requestVisit(
    input: {
      venueId: string;
      startsAt: Date;
      people: number | null;
      email: string;
    },
    now = new Date(),
  ): Promise<AppointmentRow> {
    const { host } = await this.publicPlace(input.venueId);
    const slot = await this.freeSlot(host, input.startsAt, now);
    const id = await this.repo.create({
      ...slot,
      kind: 'VISIT',
      status: 'REQUESTED',
      host,
      weddingId: null,
      people: input.people,
      requestedById: null,
      contactEmail: input.email,
    });
    if (!id) throw new WeddingInvalidError(TAKEN);
    const row = (await this.repo.find(id))!;
    await this.notices.appointment(row, null, now);
    return row;
  }

  /** Cambiar la hora mientras no la hayan confirmado. `actor` null: desde la web. */
  async reschedule(
    actor: WeddingActor | null,
    id: string,
    startsAt: Date,
    now = new Date(),
  ): Promise<AppointmentRow> {
    const row = await this.repo.find(id);
    if (!row || (actor ? !canCancel(actor, row) : row.wedding))
      throw new WeddingInvalidError('Esa cita no existe.');
    const host = hostOf(row);
    const slot = await this.freeSlot(host, startsAt, now);
    if (row.status !== 'REQUESTED')
      throw new WeddingInvalidError('Esa cita ya no se puede cambiar.');
    if (!(await this.repo.reschedule(id, host, slot)))
      throw new WeddingInvalidError(TAKEN);
    const moved = (await this.repo.find(id))!;
    if (actor)
      await this.record(
        actor,
        moved,
        `cambió la ${APPOINTMENT_NAME[moved.kind]} al ${slotText(moved.startsAt)}`,
      );
    await this.notices.appointment(moved, actor?.userId ?? null, now);
    return moved;
  }

  // ── Ver y contestar ───────────────────────────────────────────────────

  async list(
    actor: WeddingActor,
    weddingId?: string,
    now = new Date(),
  ): Promise<AppointmentView[]> {
    const rows = await this.repo.list(
      plannerSeesAll(actor)
        ? { all: true }
        : {
            all: false,
            weddingIds: [
              ...actor.coupleWeddingIds,
              ...(actor.planner.read
                ? (actor.planner.onlyWeddingIds ?? [])
                : []),
            ],
            venueIds: actor.venues.map((v) => v.venueId),
            supplierIds: actor.catererIds ?? [],
          },
      { from: now, weddingId },
    );
    return rows.filter((r) => canSee(actor, r)).map((r) => view(actor, r));
  }

  /** Cómo están ahora unas citas concretas. */
  states(ids: string[]): Promise<AppointmentRow[]> {
    return this.repo.findMany(ids);
  }

  async decide(
    actor: WeddingActor,
    id: string,
    accept: boolean,
    now = new Date(),
  ): Promise<AppointmentView> {
    const row = await this.visible(actor, id);
    if (!decides(actor, row))
      throw new WeddingForbiddenError('appointment.decide');
    if (row.startsAt <= now)
      throw new WeddingInvalidError('Esa cita ya ha pasado.');
    return this.settle(
      actor,
      row,
      ['REQUESTED'],
      accept ? 'CONFIRMED' : 'DECLINED',
      now,
    );
  }

  async cancel(
    actor: WeddingActor,
    id: string,
    now = new Date(),
  ): Promise<AppointmentView> {
    const row = await this.visible(actor, id);
    if (!canCancel(actor, row))
      throw new WeddingForbiddenError('appointment.cancel');
    return this.settle(
      actor,
      row,
      ['REQUESTED', 'CONFIRMED'],
      'CANCELLED',
      now,
    );
  }

  // ── Horario ───────────────────────────────────────────────────────────

  async agenda(
    actor: WeddingActor,
    host: AppointmentHost,
  ): Promise<AgendaView> {
    if (!canDecide(actor, host)) throw new WeddingForbiddenError('agenda.read');
    return {
      hours: await this.repo.hours(host),
      canEdit: canEditAgenda(actor, host),
    };
  }

  async saveAgenda(
    actor: WeddingActor,
    host: AppointmentHost,
    hours: AgendaHour[],
  ): Promise<AgendaView> {
    if (!canEditAgenda(actor, host))
      throw new WeddingForbiddenError('agenda.write');
    const exists =
      'venueId' in host
        ? await this.venues.findById(host.venueId)
        : (await this.caterers.find(host.supplierId))?.isCatering;
    if (!exists)
      throw new WeddingInvalidError('No existe esa finca o ese catering.');
    const problem = agendaProblem(hours);
    if (problem) throw new WeddingInvalidError(problem);
    await this.repo.replaceHours(host, hours);
    return this.agenda(actor, host);
  }

  /** Repaso diario: el email de las visitas de la web no se guarda más. */
  async forgetContacts(now = new Date()): Promise<void> {
    const n = await this.repo.forgetContacts(
      new Date(now.getTime() - CONTACT_DAYS * 86_400_000),
    );
    if (n) this.logger.log(`Olvidados ${n} emails de visitas pasadas.`);
  }

  // ── Ayudas ────────────────────────────────────────────────────────────

  private async settle(
    actor: WeddingActor,
    row: AppointmentRow,
    from: ('REQUESTED' | 'CONFIRMED')[],
    status: 'CONFIRMED' | 'DECLINED' | 'CANCELLED',
    now: Date,
  ): Promise<AppointmentView> {
    if (!(await this.repo.setStatus(row.id, from, status, actor.userId, now)))
      throw new WeddingInvalidError('Esa cita ya no se puede cambiar.');
    const done = { ...row, status };
    const verb = {
      CONFIRMED: 'confirmó',
      DECLINED: 'rechazó',
      CANCELLED: 'canceló',
    }[status];
    await this.record(
      actor,
      done,
      `${verb} la ${APPOINTMENT_NAME[row.kind]} del ${slotText(row.startsAt)}`,
    );
    await this.notices.appointment(done, actor.userId, now);
    if (row.contactEmail) await this.tellVisitor(done, row.contactEmail);
    return view(actor, done);
  }

  /** Que falle el email no deshace lo que la finca ha contestado. */
  private async tellVisitor(row: AppointmentRow, to: string): Promise<void> {
    const venue = row.venue?.name ?? 'la finca';
    const when = slotText(row.startsAt);
    const [subject, intro] =
      row.status === 'CONFIRMED'
        ? [
            `Visita confirmada: ${venue}`,
            `Os esperan en ${venue} el ${when}. Si no podéis ir, avisad a la finca.`,
          ]
        : [
            `Sobre vuestra visita a ${venue}`,
            `${venue} no puede atenderos el ${when}. Podéis pedir otro día desde nuestra web.`,
          ];
    const url = new URL(
      '/',
      this.config.get<string>('RSVP_PUBLIC_URL') ??
        this.config.get<string>('APP_URL') ??
        'http://localhost:3000',
    ).toString();
    try {
      await this.mailer.send({
        to,
        subject,
        html: renderActionEmail({
          title: subject,
          intro,
          cta: 'Ir a Unaly',
          url,
        }),
        text: `${intro}\n${url}`,
      });
    } catch (err) {
      this.logger.error(
        `No se pudo avisar de la visita ${row.id}: ${String(err)}`,
      );
    }
  }

  private async visible(
    actor: WeddingActor,
    id: string,
  ): Promise<AppointmentRow> {
    const row = await this.repo.find(id);
    if (!row || !canSee(actor, row))
      throw new WeddingInvalidError('Esa cita no existe.');
    return row;
  }

  private async record(
    actor: WeddingActor,
    row: AppointmentRow,
    action: string,
  ): Promise<void> {
    if (!row.wedding) return;
    const caterer = !!row.supplier && isHost(actor, hostOf(row));
    await this.history.record({ actor, caterer }, row.wedding.id, [
      { section: 'WEDDING', action },
    ]);
  }
}

/** Hasta la víspera de la boda, si tiene fecha. */
export function untilWedding(w: Pick<WeddingDetail, 'date'>): { to?: string } {
  return w.date ? { to: addDays(dayOf(w.date), -1) } : {};
}

const dayOf = (d: Date): string => d.toISOString().slice(0, 10);

export function hostOf(row: AppointmentRow): AppointmentHost {
  return row.supplier
    ? { supplierId: row.supplier.id }
    : { venueId: row.venue!.id };
}

/** Quien la recibe, si la boda sigue siendo suya (puede cambiar de finca). */
function hosts(actor: WeddingActor, row: AppointmentRow): boolean {
  if (!isHost(actor, hostOf(row))) return false;
  if (!row.wedding) return true;
  return row.supplier
    ? row.wedding.catererId === row.supplier.id
    : row.wedding.venueId === row.venue?.id;
}

function canSee(actor: WeddingActor, row: AppointmentRow): boolean {
  if (hosts(actor, row)) return true;
  return row.wedding
    ? actor.coupleWeddingIds.includes(row.wedding.id) ||
        plannerCan(actor, 'weddings', 'READ', row.wedding.id)
    : plannerSeesAll(actor) && plannerCan(actor, 'venues', 'READ');
}

function decides(actor: WeddingActor, row: AppointmentRow): boolean {
  return (
    hosts(actor, row) ||
    (canSee(actor, row) && plannerCan(actor, 'venues', 'WRITE'))
  );
}

function canCancel(actor: WeddingActor, row: AppointmentRow): boolean {
  if (decides(actor, row)) return true;
  return (
    row.wedding !== null &&
    (actor.coupleWeddingIds.includes(row.wedding.id) ||
      plannerCan(actor, 'weddings', 'WRITE', row.wedding.id))
  );
}

function view(actor: WeddingActor, row: AppointmentRow): AppointmentView {
  return {
    ...row,
    canDecide: row.status === 'REQUESTED' && decides(actor, row),
    canCancel:
      (row.status === 'REQUESTED' || row.status === 'CONFIRMED') &&
      canCancel(actor, row),
  };
}
