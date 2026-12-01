import type { ActivitySession } from '../entities/activity-session.entity';
import { findDuplicateGroups } from './duplicates';

const base = (over: Partial<ActivitySession>): ActivitySession => ({
  id: 'x',
  userId: 'u',
  activityTypeId: 'fuerza',
  activityTypeName: 'Fuerza',
  startedAt: new Date('2026-11-10T17:00:00Z'),
  loggedOn: '2026-11-10',
  durationSec: 3600,
  distanceM: null,
  avgHeartRate: null,
  maxHeartRate: null,
  elevationGainM: null,
  cadence: null,
  rpe: null,
  zoneSeconds: null,
  kind: 'STRENGTH',
  sets: [],
  effort: null,
  kcalBurned: 300,
  notes: null,
  source: 'MANUAL',
  ...over,
});
const set = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    exerciseId: 'e',
    exerciseOrder: 0,
    setOrder: i + 1,
    weightKg: 50,
    reps: 8,
    rir: null,
    restSec: null,
    isWarmup: false,
  }));

describe('findDuplicateGroups', () => {
  it('agrupa manual y reloj a la misma hora y conserva el que tiene series', () => {
    const manual = base({ id: 'm', sets: set(4) });
    const watch = base({
      id: 'w',
      startedAt: new Date('2026-11-10T17:05:00Z'),
      source: 'GARMIN',
      avgHeartRate: 120,
    });
    const g = findDuplicateGroups([watch, manual]);
    expect(g).toHaveLength(1);
    expect(g[0].sessions.map((s) => s.id)).toEqual(['m', 'w']);
    expect(g[0].keepId).toBe('m');
  });

  it('no junta entrenos de distinto día/hora ni de distinto tipo', () => {
    const morning = base({ id: 'a' });
    const evening = base({
      id: 'b',
      startedAt: new Date('2026-11-10T21:00:00Z'),
    });
    const run = base({
      id: 'c',
      activityTypeId: 'run',
      kind: 'RUN',
      sets: [],
    });
    expect(findDuplicateGroups([morning, evening, run])).toEqual([]);
  });

  it('une cadenas de solapes en un solo grupo', () => {
    const a = base({ id: 'a' });
    const b = base({ id: 'b', startedAt: new Date('2026-11-10T17:50:00Z') });
    const c = base({ id: 'c', startedAt: new Date('2026-11-10T18:40:00Z') });
    const g = findDuplicateGroups([a, b, c]);
    expect(g).toHaveLength(1);
    expect(g[0].sessions).toHaveLength(3);
  });
});
