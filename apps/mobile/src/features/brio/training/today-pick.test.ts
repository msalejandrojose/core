import { describe, expect, it } from 'vitest';
import type { PlanWeek } from '../plan/plan.api';
import type { Routine } from '../routines/routines.api';
import { lastDoneLabel, pickToday, recentRoutines } from './today-pick';

const r = (id: string, lastDoneAt: string | null, kind: Routine['kind'] = 'STRENGTH', timesDone = 1) =>
  ({ id, name: id, kind, lastDoneAt, timesDone, exercises: [] }) as unknown as Routine;

const week = (sessions: unknown[]): PlanWeek =>
  ({
    today: '2026-12-10',
    days: [{ day: '2026-12-10', planned: null, sessions, status: 'TODAY', actual: null, autoCompleted: false }],
  }) as unknown as PlanWeek;

describe('pickToday', () => {
  it('la sesión de hoy pendiente, con su rutina', () => {
    const s = { id: 's', title: 'Torso A', kind: 'STRENGTH', load: 'MODERATE', status: 'TODAY', structure: { routineId: 'a' } };
    const pick = pickToday(week([s]), [r('a', null), r('b', null)]);
    expect(pick?.kind).toBe('planned');
    expect(pick && pick.kind === 'planned' && pick.routine?.id).toBe('a');
  });

  it('sin plan: la rutina de gimnasio que más tiempo llevas sin hacer', () => {
    const pick = pickToday(week([]), [r('a', '2026-12-08'), r('b', '2026-12-01'), r('c', null, 'RUN')]);
    expect(pick).toEqual({ kind: 'suggested', routine: expect.objectContaining({ id: 'b' }) });
  });

  it('sin rutinas ni plan, nada', () => {
    expect(pickToday(week([]), [])).toBeNull();
  });
});

describe('lastDoneLabel', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  it('en palabras', () => {
    expect(lastDoneLabel(null, now)).toBe('aún no la has hecho');
    expect(lastDoneLabel('2026-12-10T08:00:00Z', now)).toBe('la hiciste hoy');
    expect(lastDoneLabel('2026-12-09T08:00:00Z', now)).toBe('la hiciste ayer');
    expect(lastDoneLabel('2026-12-04T08:00:00Z', now)).toBe('la hiciste hace 6 días');
    expect(lastDoneLabel('2026-12-04T08:00:00Z', now, true)).toBe('Hace 6 días');
    expect(lastDoneLabel(null, now, true)).toBe('Sin estrenar');
  });
});

describe('recentRoutines', () => {
  it('las últimas hechas primero', () => {
    expect(recentRoutines([r('a', '2026-12-01'), r('b', '2026-12-09'), r('c', null)]).map((x) => x.id)).toEqual(['b', 'a', 'c']);
  });
});
