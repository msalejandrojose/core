import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
  WeddingStaffNotFoundError,
  WeddingVenueNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  canEditOperations,
  canSeeOperations,
  dayStatus,
  overlaps,
  type ManualDay,
  type ManualDayStatus,
  type VenueDayStatus,
  type WeddingRef,
} from '../../domain/services/operations';
import {
  canEditVenue,
  canSeeVenue,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_OPS_REPOSITORY,
  type SpaceBooking,
  type Staff,
  type StaffAssignment,
  type StaffData,
  type StaffShift,
  type WeddingOpsRepositoryPort,
} from '../ports/wedding-ops-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_VENUE_REPOSITORY,
  type WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RANGE_DAYS = 400;

export interface CalendarDay {
  date: string;
  status: VenueDayStatus;
  weddings: { id: string; title: string; status: string }[];
  manual: {
    status: 'HOLD' | 'BLOCKED' | 'BOOKED';
    holdUntil: Date | null;
    notes: string | null;
    /** Lo puso el alta de una boda: se cambia desde la boda. */
    fromWedding: boolean;
    /** Lo puso un presupuesto: se cambia desde ahí. */
    offerId: string | null;
  } | null;
}

export interface VenueCalendar {
  canEdit: boolean;
  days: CalendarDay[];
}

export interface DayInput {
  status: ManualDayStatus;
  /** YYYY-MM-DD; solo para HOLD. */
  holdUntil?: string | null;
  notes?: string | null;
}

export interface StaffInput {
  name: string;
  position: string;
  phone?: string | null;
  email?: string | null;
  isActive?: boolean;
}

export interface WeddingStaffView {
  canEdit: boolean;
  assignments: StaffAssignment[];
  /** Personas que ese día también están en otra boda. */
  conflicts: StaffShift[];
}

export interface AssignmentInput {
  staffId: string;
  role?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
}

export interface WeddingSpacesView {
  canEdit: boolean;
  bookings: SpaceBooking[];
}

export interface SpaceBookingInput {
  spaceId: string;
  purpose: string;
  startsAt: string;
  endsAt: string;
}

const clean = (s: string | null | undefined) => s?.trim() || null;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

function parseDay(s: string, what = 'fecha'): Date {
  if (!DAY.test(s)) throw new WeddingInvalidError(`La ${what} no es válida.`);
  const d = new Date(`${s}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || ymd(d) !== s)
    throw new WeddingInvalidError(`La ${what} no es válida.`);
  return d;
}

function parseInstant(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime()))
    throw new WeddingInvalidError('Hay una hora que no es válida.');
  return d;
}

/**
 * Operativa de la finca (fase 6): calendario de disponibilidad, personal y su
 * asignación a cada boda, y reserva de espacios durante el día.
 */
@Injectable()
export class OperationsUseCases {
  constructor(
    @Inject(WEDDING_OPS_REPOSITORY)
    private readonly ops: WeddingOpsRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
  ) {}

  // ── Disponibilidad ─────────────────────────────────────────────────────

  async calendar(
    actor: WeddingActor,
    venueId: string,
    range: { from: string; to: string },
    now = new Date(),
  ): Promise<VenueCalendar> {
    await this.assertSeeVenue(actor, venueId);
    const from = parseDay(range.from);
    const to = parseDay(range.to);
    const span = (to.getTime() - from.getTime()) / 86_400_000;
    if (span < 0 || span > MAX_RANGE_DAYS)
      throw new WeddingInvalidError('El rango de fechas no es válido.');

    const [weddings, manual] = await Promise.all([
      this.ops.weddingsBetween(venueId, from, to),
      this.ops.manualDaysBetween(venueId, from, to),
    ]);
    const dates = new Set([
      ...weddings.map((w) => ymd(w.date)),
      ...manual.map((m) => ymd(m.date)),
    ]);
    const days: CalendarDay[] = [];
    for (const date of [...dates].sort()) {
      const ws = weddings.filter((w) => ymd(w.date) === date);
      const m = manual.find((x) => ymd(x.date) === date) ?? null;
      const status = dayStatus(ws, m, now);
      if (!status) continue;
      days.push({
        date,
        status,
        weddings: ws.map((w) => ({
          id: w.id,
          title: w.title,
          status: w.status,
        })),
        manual:
          m && m.status !== 'AVAILABLE'
            ? {
                status: m.status,
                holdUntil: m.holdUntil,
                notes: m.notes,
                fromWedding: m.weddingId !== null,
                offerId: heldByOffer(m, now) ? m.offerId! : null,
              }
            : null,
      });
    }
    return { canEdit: canEditVenue(actor, venueId), days };
  }

  /** Pre-reservar, bloquear o liberar un día de la finca entera. */
  async setDay(
    actor: WeddingActor,
    venueId: string,
    date: string,
    input: DayInput,
    now = new Date(),
  ): Promise<VenueCalendar> {
    await this.assertSeeVenue(actor, venueId);
    if (!canEditVenue(actor, venueId))
      throw new WeddingForbiddenError('venue.availability');
    const day = parseDay(date);
    const current = await this.ops.findManualDay(venueId, day);
    if (current?.weddingId)
      throw new WeddingInvalidError(
        'Esta fecha la retiene una boda: cámbiala desde la ficha de la boda.',
      );
    if (current && heldByOffer(current, now))
      throw new WeddingInvalidError(
        'Esta fecha la guarda un presupuesto: cámbiala desde Presupuestos.',
      );
    if (input.status === 'AVAILABLE') {
      await this.ops.clearManualDay(venueId, day);
    } else {
      const ws = await this.ops.weddingsBetween(venueId, day, day);
      if (ws.some((w) => w.status !== 'INQUIRY'))
        throw new WeddingInvalidError('Ese día ya hay una boda confirmada.');
      const holdUntil =
        input.status === 'HOLD' && input.holdUntil
          ? parseDay(input.holdUntil, 'fecha de caducidad')
          : null;
      if (holdUntil && holdUntil <= now)
        throw new WeddingInvalidError(
          'La pre-reserva tiene que caducar en el futuro.',
        );
      await this.ops.saveManualDay(venueId, day, {
        status: input.status,
        holdUntil,
        notes: clean(input.notes),
      });
    }
    return this.calendar(actor, venueId, { from: date, to: date }, now);
  }

  // ── Personal ───────────────────────────────────────────────────────────

  async listStaff(actor: WeddingActor, venueId: string): Promise<Staff[]> {
    await this.assertSeeVenue(actor, venueId);
    return this.ops.listStaff(venueId);
  }

  async createStaff(
    actor: WeddingActor,
    venueId: string,
    input: StaffInput,
  ): Promise<Staff> {
    await this.assertSeeVenue(actor, venueId);
    if (!canEditVenue(actor, venueId))
      throw new WeddingForbiddenError('venue.staff');
    const id = await this.ops.createStaff(venueId, this.staffData(input));
    return (await this.ops.findStaff(id))!;
  }

  async updateStaff(
    actor: WeddingActor,
    staffId: string,
    input: Partial<StaffInput>,
  ): Promise<Staff> {
    const staff = await this.editableStaff(actor, staffId);
    const data: Partial<StaffData> = {};
    if (input.name !== undefined)
      data.name = this.required(input.name, 'nombre');
    if (input.position !== undefined)
      data.position = this.required(input.position, 'puesto');
    if (input.phone !== undefined) data.phone = clean(input.phone);
    if (input.email !== undefined)
      data.email = clean(input.email)?.toLowerCase() ?? null;
    if (input.isActive !== undefined) data.isActive = input.isActive;
    await this.ops.updateStaff(staff.id, data);
    return (await this.ops.findStaff(staff.id))!;
  }

  async deleteStaff(actor: WeddingActor, staffId: string): Promise<void> {
    const staff = await this.editableStaff(actor, staffId);
    await this.ops.deleteStaff(staff.id);
  }

  async weddingStaff(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<WeddingStaffView> {
    const { ref, date } = await this.visible(actor, weddingId);
    const assignments = await this.ops.assignments(weddingId);
    const conflicts = date
      ? await this.ops.shiftsOn(
          assignments.map((a) => a.staff.id),
          date,
          weddingId,
        )
      : [];
    return { canEdit: canEditOperations(actor, ref), assignments, conflicts };
  }

  async setWeddingStaff(
    actor: WeddingActor,
    weddingId: string,
    input: AssignmentInput[],
  ): Promise<WeddingStaffView> {
    const { ref } = await this.visible(actor, weddingId);
    if (!canEditOperations(actor, ref))
      throw new WeddingForbiddenError('wedding.staff');
    const staff = await this.ops.listStaff(ref.venueId!);
    const ids = new Set(staff.map((s) => s.id));
    const seen = new Set<string>();
    const rows = input.map((a) => {
      if (!ids.has(a.staffId))
        throw new WeddingInvalidError(
          'Esa persona no es del personal de la finca.',
        );
      if (seen.has(a.staffId))
        throw new WeddingInvalidError('Hay una persona repetida.');
      seen.add(a.staffId);
      const startsAt = parseInstant(a.startsAt);
      const endsAt = parseInstant(a.endsAt);
      if (startsAt && endsAt && endsAt <= startsAt)
        throw new WeddingInvalidError(
          'El turno tiene que acabar después de empezar.',
        );
      return { staffId: a.staffId, role: clean(a.role), startsAt, endsAt };
    });
    await this.ops.replaceAssignments(weddingId, rows);
    return this.weddingStaff(actor, weddingId);
  }

  // ── Espacios de la boda ────────────────────────────────────────────────

  async weddingSpaces(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<WeddingSpacesView> {
    const { ref } = await this.visible(actor, weddingId);
    return {
      canEdit: canEditOperations(actor, ref),
      bookings: await this.ops.spaceBookings(weddingId),
    };
  }

  async setWeddingSpaces(
    actor: WeddingActor,
    weddingId: string,
    input: SpaceBookingInput[],
  ): Promise<WeddingSpacesView> {
    const { ref } = await this.visible(actor, weddingId);
    if (!canEditOperations(actor, ref))
      throw new WeddingForbiddenError('wedding.spaces');
    const spaces = await this.venues.listSpaces(ref.venueId!);
    const names = new Map(spaces.map((s) => [s.id, s.name]));
    const rows = input.map((b) => {
      if (!names.has(b.spaceId))
        throw new WeddingInvalidError(
          'Ese espacio no es de la finca de la boda.',
        );
      const startsAt = parseInstant(b.startsAt);
      const endsAt = parseInstant(b.endsAt);
      if (!startsAt || !endsAt || endsAt <= startsAt)
        throw new WeddingInvalidError(
          'Cada franja tiene que acabar después de empezar.',
        );
      return {
        spaceId: b.spaceId,
        purpose: this.required(b.purpose, 'uso del espacio'),
        startsAt,
        endsAt,
      };
    });
    // Dentro de la misma boda, un espacio no puede estar dos veces a la vez.
    for (let i = 0; i < rows.length; i++)
      for (let j = i + 1; j < rows.length; j++)
        if (rows[i].spaceId === rows[j].spaceId && overlaps(rows[i], rows[j]))
          throw new WeddingInvalidError(
            `${names.get(rows[i].spaceId)} está dos veces a la misma hora.`,
          );
    const clashes = await this.ops.spaceClashes(rows, weddingId);
    if (clashes.length) {
      const c = clashes[0];
      throw new WeddingInvalidError(
        `${names.get(c.spaceId)} ya está reservado para ${c.weddingTitle} a esa hora.`,
      );
    }
    await this.ops.replaceSpaceBookings(weddingId, rows);
    return this.weddingSpaces(actor, weddingId);
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async assertSeeVenue(actor: WeddingActor, venueId: string) {
    if (!canSeeVenue(actor, venueId) || !(await this.venues.findById(venueId)))
      throw new WeddingVenueNotFoundError(venueId);
  }

  private async editableStaff(actor: WeddingActor, staffId: string) {
    const staff = await this.ops.findStaff(staffId);
    if (!staff || !canSeeVenue(actor, staff.venueId))
      throw new WeddingStaffNotFoundError(staffId);
    if (!canEditVenue(actor, staff.venueId))
      throw new WeddingForbiddenError('venue.staff');
    return staff;
  }

  private async visible(actor: WeddingActor, weddingId: string) {
    const w = await this.weddings.findById(weddingId);
    const ref: WeddingRef = { id: weddingId, venueId: w?.venue?.id ?? null };
    if (!w || !canSeeOperations(actor, ref))
      throw new WeddingNotFoundError(weddingId);
    return { ref, date: w.date };
  }

  private staffData(input: StaffInput): StaffData {
    return {
      name: this.required(input.name, 'nombre'),
      position: this.required(input.position, 'puesto'),
      phone: clean(input.phone),
      email: clean(input.email)?.toLowerCase() ?? null,
      isActive: input.isActive ?? true,
    };
  }

  private required(s: string, what: string): string {
    const v = s.trim();
    if (!v) throw new WeddingInvalidError(`Falta el ${what}.`);
    return v;
  }
}

/** Si la fecha guardada ya caducó, el día vuelve a ser de la finca. */
const heldByOffer = (m: ManualDay, now: Date) =>
  Boolean(m.offerId) &&
  (m.status === 'BOOKED' || (m.holdUntil !== null && m.holdUntil > now));
