import { describe, expect, it } from 'vitest';
import type { PlanDay, PlanWeek } from '../plan/plan.api';
import { weekChart } from './week-chart';

const planned = (day: string) => ({
  id: day,
  day,
  kind: 'STRENGTH',
  templateCode: null,
  title: 'Torso',
  load: 'MEDIUM' as const,
  startTime: null,
  plannedDurationMin: 60,
  plannedDistanceM: null,
  targetPaceSecPerKm: null,
  structure: null,
  notes: null,
  completedAt: null,
  completedSessionId: null,
  actualNotes: null,
  skipped: false,
});
const day = (d: string, status: PlanDay['status'], withPlan: boolean, workouts = 0): PlanDay => ({
  day: d,
  status,
  planned: withPlan ? planned(d) : null,
  actual: null,
  autoCompleted: false,
  workouts: Array.from({ length: workouts }, (_, i) => ({ id: `${d}-${i}`, kind: 'STRENGTH', title: 'x', durationSec: 3600, distanceM: null })),
});

const week = (days: PlanDay[], today: string): PlanWeek => ({
  from: days[0].day,
  to: days[days.length - 1].day,
  isoWeek: 48,
  today,
  days,
  summary: { planned: 0, done: 0, missed: 0, plannedMinutes: 0 },
  plan: null,
  diet: null,
  baseKcal: null,
});

describe('weekChart', () => {
  it('cuenta hechos, por hacer y sin hacer', () => {
    const w = week(
      [
        day('2026-11-23', 'DONE', true, 1),
        day('2026-11-24', 'MISSED', true),
        day('2026-11-25', 'TODAY', true),
        day('2026-11-26', 'PLANNED', true),
        day('2026-11-27', 'REST', false),
      ],
      '2026-11-25',
    );
    const c = weekChart(w);
    expect(c.done).toBe(1);
    expect(c.todo).toBe(2);
    expect(c.missed).toBe(1);
  });

  it('cuenta un entreno libre (sin plan) como hecho', () => {
    const c = weekChart(week([day('2026-11-23', 'FREE', false, 2)], '2026-11-25'));
    expect(c.done).toBe(2);
    expect(c.todo).toBe(0);
  });
});
