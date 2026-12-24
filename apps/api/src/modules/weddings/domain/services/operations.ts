// Fase 6: la operativa de la finca (disponibilidad, personal, espacios de la
// boda) y los mensajes entre las partes. Reglas puras, sin Nest ni Prisma.

import {
  plannerCan,
  plannerSeesAll,
  venueRoleOf,
  type WeddingActor,
} from './wedding-actor';

export const MANUAL_DAY_STATUSES = ['AVAILABLE', 'HOLD', 'BLOCKED'] as const;
export type ManualDayStatus = (typeof MANUAL_DAY_STATUSES)[number];

/** Estado de un día en el calendario de una finca. */
export type VenueDayStatus = 'HOLD' | 'BOOKED' | 'BLOCKED';

export interface WeddingOnDay {
  id: string;
  title: string;
  status: string;
}

export interface ManualDay {
  status: 'HOLD' | 'BOOKED' | 'BLOCKED' | 'AVAILABLE';
  holdUntil: Date | null;
  weddingId: string | null;
}

/**
 * Estado efectivo de un día: una boda confirmada ocupa la fecha; una boda en
 * solicitud o una pre-reserva vigente la retienen; un bloqueo manual la cierra.
 * `null` = libre.
 */
export function dayStatus(
  weddings: WeddingOnDay[],
  manual: ManualDay | null,
  now: Date,
): VenueDayStatus | null {
  const live = weddings.filter((w) => w.status !== 'CANCELLED');
  if (live.some((w) => w.status !== 'INQUIRY')) return 'BOOKED';
  if (manual?.status === 'BOOKED') return 'BOOKED';
  if (manual?.status === 'BLOCKED') return 'BLOCKED';
  if (live.length) return 'HOLD';
  if (
    manual?.status === 'HOLD' &&
    (!manual.holdUntil || manual.holdUntil > now)
  )
    return 'HOLD';
  return null;
}

export interface WeddingRef {
  id: string;
  venueId: string | null;
}

const isVenueMember = (actor: WeddingActor, w: WeddingRef) =>
  w.venueId !== null && venueRoleOf(actor, w.venueId) !== null;

/** Personal asignado y espacios: los ven organizador, finca y novios (espacios). */
export function canSeeOperations(actor: WeddingActor, w: WeddingRef): boolean {
  return plannerCan(actor, 'weddings', 'READ', w.id) || isVenueMember(actor, w);
}

/** Asignar personal y reservar espacios: organizador o gerente de la finca. */
export function canEditOperations(actor: WeddingActor, w: WeddingRef): boolean {
  if (w.venueId === null) return false;
  return (
    plannerCan(actor, 'weddings', 'WRITE', w.id) ||
    venueRoleOf(actor, w.venueId) === 'MANAGER'
  );
}

export interface TimeRange {
  startsAt: Date;
  endsAt: Date;
}

export const overlaps = (a: TimeRange, b: TimeRange) =>
  a.startsAt < b.endsAt && b.startsAt < a.endsAt;

// ── Mensajes ─────────────────────────────────────────────────────────────

export type PartyRole = 'PLANNER' | 'VENUE' | 'COUPLE';

export interface ThreadRef {
  weddingId: string | null;
  /** Finca de la boda (o la del hilo, si no hay boda). */
  venueId: string | null;
  includesVenue: boolean;
  includesCouple: boolean;
}

/**
 * El organizador con el área de mensajes, en los hilos de las bodas que lleva
 * (los de una finca sin boda, solo si ve todas las bodas).
 */
export function plannerOnThread(
  actor: WeddingActor,
  weddingId: string | null,
  need: 'READ' | 'WRITE',
): boolean {
  if (weddingId) return plannerCan(actor, 'messages', need, weddingId);
  return plannerCan(actor, 'messages', need) && plannerSeesAll(actor);
}

/** El organizador ve todos; la finca y los novios, los hilos en los que están. */
export function canSeeThread(actor: WeddingActor, t: ThreadRef): boolean {
  return roleInThread(actor, t) !== null;
}

/**
 * Con qué papel escribe el usuario en el hilo. Si tiene varios perfiles, gana
 * el de organizador, luego finca y luego novios.
 */
export function roleInThread(
  actor: WeddingActor,
  t: ThreadRef,
): PartyRole | null {
  if (plannerOnThread(actor, t.weddingId, 'READ')) return 'PLANNER';
  if (
    t.includesVenue &&
    t.venueId !== null &&
    venueRoleOf(actor, t.venueId) !== null
  )
    return 'VENUE';
  if (
    t.includesCouple &&
    t.weddingId !== null &&
    actor.coupleWeddingIds.includes(t.weddingId)
  )
    return 'COUPLE';
  return null;
}

export interface NewThread {
  wedding: WeddingRef | null;
  venueId: string | null;
  includesVenue: boolean;
  includesCouple: boolean;
}

/**
 * Quién abre un hilo. El organizador, cualquiera. La finca, con el
 * organizador (y sin los novios) sobre una boda suya o sobre la finca. Los
 * novios, con el organizador sobre su boda.
 * Devuelve el hilo normalizado o un motivo de rechazo.
 */
export function normalizeNewThread(
  actor: WeddingActor,
  t: NewThread,
): { ok: true; thread: ThreadRef } | { ok: false; reason: string } {
  const venueId = t.wedding ? t.wedding.venueId : t.venueId;
  if (plannerOnThread(actor, t.wedding?.id ?? null, 'WRITE')) {
    if (t.includesCouple && !t.wedding)
      return {
        ok: false,
        reason: 'Los novios solo pueden estar en hilos de su boda.',
      };
    if (t.includesVenue && !venueId)
      return { ok: false, reason: 'Esta boda todavía no tiene finca.' };
    return {
      ok: true,
      thread: {
        weddingId: t.wedding?.id ?? null,
        venueId: t.includesVenue ? venueId : null,
        includesVenue: t.includesVenue,
        includesCouple: t.includesCouple,
      },
    };
  }
  if (venueId && venueRoleOf(actor, venueId) !== null) {
    return {
      ok: true,
      thread: {
        weddingId: t.wedding?.id ?? null,
        venueId,
        includesVenue: true,
        includesCouple: false,
      },
    };
  }
  if (t.wedding && actor.coupleWeddingIds.includes(t.wedding.id)) {
    return {
      ok: true,
      thread: {
        weddingId: t.wedding.id,
        venueId: null,
        includesVenue: false,
        includesCouple: true,
      },
    };
  }
  return { ok: false, reason: 'No puedes abrir una conversación aquí.' };
}
