import type { ActivitySession } from '../../domain/entities/activity-session.entity';
import type { BrioActivityRepositoryPort } from '../ports/brio-activity-repository.port';
import {
  ListDuplicateSessionsUseCase,
  MergeDuplicateSessionsUseCase,
} from './duplicate-sessions.use-cases';
import type { RefreshDailyLogUseCase } from './refresh-daily-log.use-case';

const session = (over: Partial<ActivitySession>): ActivitySession => ({
  id: 'a',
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

function setup(rows: ActivitySession[]) {
  const activity = {
    listSessions: jest.fn(() => Promise.resolve(rows)),
    findSession: jest.fn((id: string, userId: string) =>
      Promise.resolve(
        rows.find((r) => r.id === id && r.userId === userId) ?? null,
      ),
    ),
    updateSession: jest.fn(() => Promise.resolve(true)),
    deleteSession: jest.fn(() => Promise.resolve(true)),
  };
  const refresh = { execute: jest.fn(() => Promise.resolve()) };
  return {
    activity,
    refresh,
    list: new ListDuplicateSessionsUseCase(
      activity as unknown as BrioActivityRepositoryPort,
    ),
    merge: new MergeDuplicateSessionsUseCase(
      activity as unknown as BrioActivityRepositoryPort,
      refresh as unknown as RefreshDailyLogUseCase,
    ),
  };
}

const watch = session({
  id: 'w',
  startedAt: new Date('2026-11-10T17:03:00Z'),
  source: 'GARMIN',
  avgHeartRate: 118,
});

describe('duplicados de entrenos', () => {
  it('detecta el grupo', async () => {
    const t = setup([session({ id: 'm' }), watch]);
    const groups = await t.list.execute('u');
    expect(groups).toHaveLength(1);
    expect(groups[0].sessions).toHaveLength(2);
  });

  it('fusiona: copia lo que falta y borra la repetida', async () => {
    const t = setup([session({ id: 'm' }), watch]);
    await t.merge.execute('u', 'm', ['w']);
    expect(t.activity.updateSession).toHaveBeenCalledWith('m', 'u', {
      avgHeartRate: 118,
    });
    expect(t.activity.deleteSession).toHaveBeenCalledWith('w', 'u');
    expect(t.refresh.execute).toHaveBeenCalledWith('u', '2026-11-10');
  });

  it('rechaza sesiones que no son repetidas y no borra nada', async () => {
    const far = session({
      id: 'f',
      startedAt: new Date('2026-11-10T21:00:00Z'),
    });
    const t = setup([session({ id: 'm' }), far]);
    await expect(t.merge.execute('u', 'm', ['f'])).rejects.toThrow(
      'BRIO_NOT_DUPLICATES',
    );
    expect(t.activity.deleteSession).not.toHaveBeenCalled();
  });

  it('no toca sesiones de otra cuenta', async () => {
    const t = setup([session({ id: 'm' }), { ...watch, userId: 'otro' }]);
    await expect(t.merge.execute('u', 'm', ['w'])).rejects.toBeDefined();
    expect(t.activity.deleteSession).not.toHaveBeenCalled();
  });
});
