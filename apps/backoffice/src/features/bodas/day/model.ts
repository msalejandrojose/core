import type { components } from '@core/api-client';

type S = components['schemas'];
export type Day = S['WeddingDayDto'];
export type DayItem = S['DayItemDto'];
export type DaySupplier = S['DaySupplierDto'];
export type DayEvent = S['DayEventDto'];
export type DayAction = S['DayActionDto'];

const MIN = 60_000;
const SAME_DAY_MS = 18 * 60 * MIN;
const LATE_GRACE_MIN = 5;

const shift = (iso: string, min: number) =>
  new Date(Date.parse(iso) + min * MIN).toISOString();

/**
 * Lo que se verá cuando el servidor reciba la acción, para enseñarlo ya
 * aunque no haya cobertura. Mismas reglas que `domain/services/day.ts` en la
 * API, que es quien decide.
 */
export function applyLocal(items: DayItem[], a: DayAction): DayItem[] {
  const target = items.find((i) => i.id === a.itemId);
  if (!target) return items;
  if (a.type === 'DELAY') {
    const minutes = a.minutes ?? 0;
    const from = Date.parse(target.startsAt);
    if (target.startedAt) return items;
    return items.map((i) => {
      const t = Date.parse(i.startsAt);
      if (i.startedAt || t < from || t - from >= SAME_DAY_MS) return i;
      return {
        ...i,
        delayMin: i.delayMin + minutes,
        expectedStartsAt: shift(i.expectedStartsAt, minutes),
        expectedEndsAt: i.expectedEndsAt && shift(i.expectedEndsAt, minutes),
      };
    });
  }
  const start = (at: string | null): Partial<DayItem> => {
    const expected = at ?? shift(target.startsAt, target.delayMin);
    const length = target.endsAt
      ? Date.parse(target.endsAt) - Date.parse(target.startsAt)
      : null;
    return {
      startedAt: at,
      expectedStartsAt: expected,
      expectedEndsAt: length === null ? null : shift(expected, length / MIN),
    };
  };
  let patch: Partial<DayItem> = {};
  if (a.type === 'START' && !target.startedAt)
    patch = { ...start(a.at), state: 'LIVE' };
  if (a.type === 'FINISH' && !target.finishedAt)
    patch = {
      ...(target.startedAt ? {} : start(a.at)),
      finishedAt: a.at,
      expectedEndsAt: a.at,
      state: 'DONE',
    };
  if (a.type === 'REOPEN')
    patch = target.finishedAt
      ? { ...start(target.startedAt), finishedAt: null, state: 'LIVE' }
      : { ...start(null), state: 'PENDING' };
  return items.map((i) => (i.id === target.id ? { ...i, ...patch } : i));
}

/** El paso del tiempo también cambia el estado entre una consulta y otra. */
export function withClock(items: DayItem[], now: number): DayItem[] {
  return items.map((i) =>
    i.startedAt || i.finishedAt
      ? i
      : {
          ...i,
          state:
            now > Date.parse(i.expectedStartsAt) + LATE_GRACE_MIN * MIN
              ? 'LATE'
              : 'PENDING',
        },
  );
}

export const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });

/** "en 25 min", "ahora", "hace 1 h 10 min" */
export function relative(iso: string, now: number): string {
  const min = Math.round((Date.parse(iso) - now) / MIN);
  if (min === 0) return 'ahora';
  return `${min > 0 ? 'en' : 'hace'} ${duration(Math.abs(min))}`;
}

export function duration(min: number): string {
  if (min >= 48 * 60) return `${Math.round(min / 1440)} días`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ') || '0 min';
}
