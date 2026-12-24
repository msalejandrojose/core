// El día de la boda, en directo: qué está pasando, qué viene y cuánto se
// retrasa. Reglas puras, sin Nest ni Prisma.
//
// El plan (`startsAt`) no cambia nunca: los retrasos se acumulan en `delayMin`
// y la hora prevista es plan + retraso.

import { canEditTimeline, type WeddingRef } from './planning';
import { venueRoleOf, type WeddingActor } from './wedding-actor';

const MIN = 60_000;
const HOUR = 60 * MIN;
/** Cortesía antes de decir que un momento va tarde. */
export const LATE_GRACE_MIN = 5;
/** Un retraso no pasa a los momentos de otro día (tornaboda). */
const SAME_DAY_MS = 18 * HOUR;
/** El directo se abre un día antes del primer momento y cierra uno después. */
const WINDOW_MS = 24 * HOUR;
export const MAX_DELAY_MIN = 8 * 60;

export type DayState = 'PENDING' | 'LATE' | 'LIVE' | 'DONE';
export type DayActionType = 'START' | 'FINISH' | 'REOPEN' | 'DELAY';

export interface DayTimes {
  id: string;
  startsAt: Date;
  endsAt: Date | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  delayMin: number;
}

export interface DayAction {
  type: DayActionType;
  itemId: string;
  minutes?: number | null;
  at: Date;
}

/** Marcar qué empieza y acaba: quien edita el cronograma y todo el personal de la finca. */
export function canRunDay(actor: WeddingActor, w: WeddingRef): boolean {
  return (
    canEditTimeline(actor, w) ||
    (w.venueId !== null && venueRoleOf(actor, w.venueId) !== null)
  );
}

const plus = (d: Date, min: number) => new Date(d.getTime() + min * MIN);

export function expectedStart(i: DayTimes): Date {
  return i.startedAt ?? plus(i.startsAt, i.delayMin);
}

/** Si ya ha empezado, dura lo previsto desde que empezó de verdad. */
export function expectedEnd(i: DayTimes): Date | null {
  if (i.finishedAt) return i.finishedAt;
  if (!i.endsAt) return null;
  return new Date(
    expectedStart(i).getTime() + (i.endsAt.getTime() - i.startsAt.getTime()),
  );
}

export function stateOf(i: DayTimes, now: Date): DayState {
  if (i.finishedAt) return 'DONE';
  if (i.startedAt) return 'LIVE';
  return now > plus(expectedStart(i), LATE_GRACE_MIN) ? 'LATE' : 'PENDING';
}

/** Cuándo se puede usar el directo. `null` si no hay cronograma. */
export function dayWindow(items: DayTimes[]): { from: Date; to: Date } | null {
  if (!items.length) return null;
  const starts = items.map((i) => i.startsAt.getTime());
  const ends = items.map((i) => (i.endsAt ?? i.startsAt).getTime());
  return {
    from: new Date(Math.min(...starts) - WINDOW_MS),
    to: new Date(Math.max(...ends) + WINDOW_MS),
  };
}

export function isOpen(items: DayTimes[], now: Date): boolean {
  const w = dayWindow(items);
  return !!w && now >= w.from && now <= w.to;
}

/**
 * Hora que se guarda: la del dispositivo si es creíble. Un reloj adelantado o
 * una acción de hace más de un día se apuntan con la hora del servidor.
 */
export function trustedTime(at: Date, now: Date): Date {
  const age = now.getTime() - at.getTime();
  return age < 0 || age > WINDOW_MS ? now : at;
}

export interface DayChange {
  itemId: string;
  startedAt?: Date | null;
  finishedAt?: Date | null;
  /** Momentos que se mueven y cuánto. */
  shift?: { ids: string[]; minutes: number };
}

/**
 * Qué cambia con una acción. `null` si ya estaba hecho (dos personas pulsan a
 * la vez): no es un error.
 */
export function planAction(
  items: DayTimes[],
  a: DayAction,
): { ok: true; change: DayChange | null } | { ok: false; reason: string } {
  const item = items.find((i) => i.id === a.itemId);
  if (!item) return { ok: false, reason: 'Ese momento ya no existe.' };
  const done = { ok: true as const, change: null };
  switch (a.type) {
    case 'START':
      if (item.startedAt) return done;
      return { ok: true, change: { itemId: item.id, startedAt: a.at } };
    case 'FINISH':
      if (item.finishedAt) return done;
      return {
        ok: true,
        change: {
          itemId: item.id,
          startedAt: item.startedAt ?? a.at,
          finishedAt: a.at,
        },
      };
    case 'REOPEN':
      if (item.finishedAt)
        return { ok: true, change: { itemId: item.id, finishedAt: null } };
      if (item.startedAt)
        return { ok: true, change: { itemId: item.id, startedAt: null } };
      return done;
    case 'DELAY': {
      const minutes = a.minutes ?? 0;
      if (!Number.isInteger(minutes) || minutes === 0)
        return { ok: false, reason: 'Di cuántos minutos se mueve.' };
      if (item.startedAt)
        return { ok: false, reason: 'Ese momento ya ha empezado.' };
      const from = item.startsAt.getTime();
      const moved = items.filter((i) => {
        const t = i.startsAt.getTime();
        return !i.startedAt && t >= from && t - from < SAME_DAY_MS;
      });
      if (moved.some((i) => Math.abs(i.delayMin + minutes) > MAX_DELAY_MIN))
        return {
          ok: false,
          reason: 'Son más de 8 horas: cambia la hora en el cronograma.',
        };
      return {
        ok: true,
        change: {
          itemId: item.id,
          shift: { ids: moved.map((i) => i.id), minutes },
        },
      };
    }
  }
}

export function applyChange<T extends DayTimes>(items: T[], c: DayChange): T[] {
  return items.map((i) => {
    const next = { ...i };
    if (c.shift?.ids.includes(i.id)) next.delayMin += c.shift.minutes;
    if (i.id === c.itemId) {
      if (c.startedAt !== undefined) next.startedAt = c.startedAt;
      if (c.finishedAt !== undefined) next.finishedAt = c.finishedAt;
    }
    return next;
  });
}
