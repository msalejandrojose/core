import {
  applyChange,
  canRunDay,
  expectedEnd,
  expectedStart,
  isOpen,
  planAction,
  stateOf,
  trustedTime,
  type DayAction,
  type DayTimes,
} from './day';
import type { WeddingActor } from './wedding-actor';

const t = (hhmm: string, d = '2027-06-12') => new Date(`${d}T${hhmm}:00Z`);
const item = (
  id: string,
  start: string,
  end?: string,
  d?: string,
): DayTimes => ({
  id,
  startsAt: t(start, d),
  endsAt: end ? t(end, d) : null,
  startedAt: null,
  finishedAt: null,
  delayMin: 0,
});
const day = () => [
  item('ceremonia', '16:00', '16:45'),
  item('coctel', '17:00', '18:30'),
  item('banquete', '18:30', '21:00'),
  item('tornaboda', '11:00', undefined, '2027-06-13'),
];
const run = (items: DayTimes[], a: Omit<DayAction, 'at'> & { at?: Date }) => {
  const r = planAction(items, { at: t('16:10'), ...a });
  if (!r.ok) throw new Error(r.reason);
  return r.change ? applyChange(items, r.change) : items;
};
const get = (items: DayTimes[], id: string) => items.find((i) => i.id === id)!;

describe('el día en directo', () => {
  it('un retraso mueve ese momento y los siguientes del día, no el plan ni la tornaboda', () => {
    const d = run(day(), { type: 'DELAY', itemId: 'coctel', minutes: 20 });
    expect(d.map((i) => i.delayMin)).toEqual([0, 20, 20, 0]);
    expect(get(d, 'banquete').startsAt).toEqual(t('18:30'));
    expect(expectedStart(get(d, 'banquete'))).toEqual(t('18:50'));
    expect(expectedEnd(get(d, 'banquete'))).toEqual(t('21:20'));
  });

  it('los retrasos se suman, se pueden recuperar y no tocan lo ya empezado', () => {
    let d = run(day(), { type: 'START', itemId: 'coctel' });
    d = run(d, { type: 'DELAY', itemId: 'ceremonia', minutes: 15 });
    d = run(d, { type: 'DELAY', itemId: 'ceremonia', minutes: -5 });
    expect(d.map((i) => i.delayMin)).toEqual([10, 0, 10, 0]);
  });

  it('no deja mover lo que ya ha empezado, ni cero minutos, ni más de 8 horas', () => {
    const d = run(day(), { type: 'START', itemId: 'ceremonia' });
    const at = t('16:10');
    for (const a of [
      { itemId: 'ceremonia', minutes: 10 },
      { itemId: 'coctel', minutes: 0 },
      { itemId: 'coctel', minutes: 481 },
      { itemId: 'no-existe', minutes: 5 },
    ])
      expect(planAction(d, { type: 'DELAY', at, ...a }).ok).toBe(false);
  });

  it('empezar tarde alarga el final previsto; terminar sin empezar cuenta como hecho', () => {
    const d = run(day(), { type: 'START', itemId: 'ceremonia' });
    expect(expectedEnd(get(d, 'ceremonia'))).toEqual(t('16:55'));
    const f = run(day(), { type: 'FINISH', itemId: 'ceremonia' });
    expect(get(f, 'ceremonia')).toMatchObject({
      startedAt: t('16:10'),
      finishedAt: t('16:10'),
    });
  });

  it('pulsar dos veces no cambia nada; deshacer va paso a paso', () => {
    const d = run(day(), { type: 'START', itemId: 'ceremonia' });
    expect(
      planAction(d, { type: 'START', itemId: 'ceremonia', at: t('16:20') }),
    ).toEqual({ ok: true, change: null });
    let f = run(d, { type: 'FINISH', itemId: 'ceremonia' });
    f = run(f, { type: 'REOPEN', itemId: 'ceremonia' });
    expect(get(f, 'ceremonia')).toMatchObject({
      startedAt: t('16:10'),
      finishedAt: null,
    });
    f = run(f, { type: 'REOPEN', itemId: 'ceremonia' });
    expect(get(f, 'ceremonia').startedAt).toBeNull();
  });

  it('avisa de que va tarde pasados 5 minutos, contando el retraso', () => {
    const c = get(day(), 'ceremonia');
    expect(stateOf(c, t('16:05'))).toBe('PENDING');
    expect(stateOf(c, t('16:06'))).toBe('LATE');
    expect(stateOf({ ...c, delayMin: 15 }, t('16:06'))).toBe('PENDING');
    expect(stateOf({ ...c, startedAt: t('16:03') }, t('16:06'))).toBe('LIVE');
  });

  it('solo se abre alrededor del día', () => {
    expect(isOpen([], t('16:00'))).toBe(false);
    expect(isOpen(day(), t('16:00', '2027-06-11'))).toBe(true);
    expect(isOpen(day(), t('15:59', '2027-06-11'))).toBe(false);
    expect(isOpen(day(), t('12:00', '2027-06-14'))).toBe(false);
  });

  it('no se fía de relojes adelantados ni de acciones muy viejas', () => {
    const now = t('16:00');
    expect(trustedTime(t('15:20'), now)).toEqual(t('15:20'));
    expect(trustedTime(t('16:30'), now)).toEqual(now);
    expect(trustedTime(t('10:00', '2027-06-10'), now)).toEqual(now);
  });

  it('marca el personal de su finca; no los novios ni quien solo mira', () => {
    const base: WeddingActor = {
      userId: 'u',
      planner: { read: false, write: false },
      venues: [],
      coupleWeddingIds: [],
    };
    const w = { id: 'w1', venueId: 'v1' };
    const staff = (venueId: string): WeddingActor => ({
      ...base,
      venues: [{ venueId, role: 'STAFF' }],
    });
    expect(canRunDay(staff('v1'), w)).toBe(true);
    expect(canRunDay(staff('v2'), w)).toBe(false);
    expect(canRunDay({ ...base, coupleWeddingIds: ['w1'] }, w)).toBe(false);
    expect(
      canRunDay({ ...base, planner: { read: true, write: false } }, w),
    ).toBe(false);
  });
});
