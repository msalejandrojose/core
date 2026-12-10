import { describe, expect, it } from 'vitest';
import type { Exercise } from '../performance/perf.api';
import { EMPTY_LIVE_SET, type LiveExercise, type LiveWorkout } from './live-workout';
import {
  addWarmups,
  alternatives,
  applyWeight,
  canWarmUp,
  dropExercise,
  stepValue,
  suggestWeight,
  swapExercise,
  unlinkExercise,
  warmupPlan,
  zoneAt,
} from './smart';

const set = (weight: string, reps: string, extra: Partial<LiveExercise['sets'][number]> = {}) => ({ ...EMPTY_LIVE_SET, weight, reps, ...extra });

const ex = (id: string, extra: Partial<LiveExercise> = {}): LiveExercise => ({
  exerciseId: id,
  name: id,
  bodyweight: false,
  measure: 'REPS',
  muscles: '',
  restSec: 90,
  group: null,
  sets: [set('80', '8'), set('80', '8'), set('80', '8')],
  previous: null,
  ...extra,
});

const workout = (exercises: LiveExercise[], focus?: number): LiveWorkout => ({
  routineId: null,
  name: 'Torso',
  startedAt: 0,
  restUntil: null,
  restFor: null,
  exercises,
  ...(focus !== undefined ? { focus } : {}),
});

const prev = (sets: { weightKg: number; reps: number; rir?: number | null }[]) => ({ exerciseId: 'x', day: '2026-12-01', sets });

describe('suggestWeight', () => {
  it('sube 2,5 kg si completaste todas las reps', () => {
    const s = suggestWeight(ex('a', { previous: prev([{ weightKg: 80, reps: 8 }, { weightKg: 80, reps: 8 }]) }));
    expect(s).toMatchObject({ kg: 82.5, progress: true });
  });

  it('repite peso si fallaste reps', () => {
    const s = suggestWeight(ex('a', { previous: prev([{ weightKg: 80, reps: 8 }, { weightKg: 80, reps: 6 }]) }));
    expect(s).toMatchObject({ kg: 80, progress: false });
  });

  it('repite peso si fuiste al límite (0 en reserva)', () => {
    const s = suggestWeight(ex('a', { previous: prev([{ weightKg: 80, reps: 8, rir: 0 }]) }));
    expect(s).toMatchObject({ kg: 80, progress: false });
  });

  it('sube 1 kg en pesos pequeños', () => {
    const s = suggestWeight(ex('a', { sets: [set('12', '12')], previous: prev([{ weightKg: 12, reps: 12 }]) }));
    expect(s?.kg).toBe(13);
  });

  it('en asistidos baja la ayuda', () => {
    const s = suggestWeight(ex('a', { name: 'Dominadas asistidas', sets: [set('30', '8')], previous: prev([{ weightKg: 30, reps: 8 }]) }));
    expect(s).toMatchObject({ kg: 27.5, progress: true });
  });

  it('sin historial, en escalera o sin peso no sugiere nada', () => {
    expect(suggestWeight(ex('a'))).toBeNull();
    expect(suggestWeight(ex('a', { method: 'LADDER', previous: prev([{ weightKg: 80, reps: 8 }]) }))).toBeNull();
    expect(suggestWeight(ex('a', { previous: prev([{ weightKg: 0, reps: 8 }]) }))).toBeNull();
  });
});

describe('applyWeight', () => {
  it('solo cambia las series de trabajo pendientes', () => {
    const w = workout([ex('a', { sets: [set('40', '8', { warmup: true }), set('80', '8', { done: true }), set('80', '8')] })]);
    expect(applyWeight(w, 0, 82.5).exercises[0].sets.map((s) => s.weight)).toEqual(['40', '80', '82,5']);
  });
});

describe('calentamiento', () => {
  it('rampas según el peso', () => {
    expect(warmupPlan(100)).toEqual([
      { kg: 50, reps: 8 },
      { kg: 70, reps: 5 },
      { kg: 85, reps: 3 },
    ]);
    expect(warmupPlan(40)).toEqual([
      { kg: 20, reps: 8 },
      { kg: 30, reps: 4 },
    ]);
    expect(warmupPlan(15)).toEqual([]);
  });

  it('añade las series delante y solo una vez', () => {
    const w = addWarmups(workout([ex('a')]), 0);
    const sets = w.exercises[0].sets;
    expect(sets.filter((s) => s.warmup).map((s) => s.weight)).toEqual(['40', '55', '67,5']);
    expect(sets).toHaveLength(6);
    expect(canWarmUp(w.exercises[0])).toBe(false);
    expect(addWarmups(w, 0)).toBe(w);
  });
});

describe('alternatives', () => {
  const c = (id: string, muscles: [string, number][], measure: Exercise['measure'] = 'REPS') =>
    ({ id, name: id, isBodyweight: false, measure, muscles: muscles.map(([muscle, weight]) => ({ muscle, weight })) }) as unknown as Exercise;
  const catalog = [
    c('banca', [
      ['CHEST', 1],
      ['TRICEPS', 0.5],
      ['FRONT_DELT', 0.5],
    ]),
    c('mancuernas', [
      ['CHEST', 1],
      ['TRICEPS', 0.5],
      ['FRONT_DELT', 0.5],
    ]),
    c('aperturas', [
      ['CHEST', 1],
      ['FRONT_DELT', 0.25],
    ]),
    c('sentadilla', [
      ['QUADS', 1],
      ['GLUTES', 1],
    ]),
    c('remoergo', [['CHEST', 1]], 'DISTANCE'),
  ];

  it('ordena por parecido y descarta lo que no se parece o se mide distinto', () => {
    expect(alternatives('banca', catalog).map((x) => x.id)).toEqual(['mancuernas', 'aperturas']);
  });

  it('no repite los que ya están en el entreno', () => {
    expect(alternatives('banca', catalog, ['mancuernas']).map((x) => x.id)).toEqual(['aperturas']);
  });
});

describe('swapExercise', () => {
  it('mantiene series, reps, grupo y descanso; el peso, el de la última vez', () => {
    const w = workout([ex('a', { group: 1, sets: [set('40', '5', { warmup: true }), set('80', '8'), set('80', '8')] }), ex('b', { group: 1 })]);
    const out = swapExercise(w, 0, { exerciseId: 'n', name: 'Nuevo', bodyweight: false, measure: 'REPS', muscles: 'Pecho' }, prev([{ weightKg: 30, reps: 10 }]));
    const e = out.exercises[0];
    expect(e).toMatchObject({ exerciseId: 'n', name: 'Nuevo', group: 1, restSec: 90 });
    expect(e.sets.map((s) => [s.weight, s.reps, !!s.warmup])).toEqual([
      ['30', '8', false],
      ['30', '8', false],
    ]);
  });

  it('no cambia un ejercicio ya empezado', () => {
    const w = workout([ex('a', { sets: [set('80', '8', { done: true })] })]);
    expect(swapExercise(w, 0, { exerciseId: 'n', name: 'n', bodyweight: false, measure: 'REPS', muscles: '' }, null)).toBe(w);
  });
});

describe('stepValue', () => {
  it('suma y resta sin bajar de cero', () => {
    expect(stepValue('80', 2.5)).toBe('82,5');
    expect(stepValue('82,5', -2.5)).toBe('80');
    expect(stepValue('', 2.5)).toBe('2,5');
    expect(stepValue('1', -2.5)).toBe('0');
  });
});

describe('arrastrar', () => {
  const ids = (w: LiveWorkout) => w.exercises.map((e) => `${e.exerciseId}${e.group ?? ''}`);

  it('zonas: arriba, centro y abajo', () => {
    expect(zoneAt(0.1)).toBe('before');
    expect(zoneAt(0.5)).toBe('join');
    expect(zoneAt(0.9)).toBe('after');
  });

  it('cambia el orden al soltar antes o después', () => {
    const w = workout([ex('a'), ex('b'), ex('c')]);
    expect(ids(dropExercise(w, 2, 0, 'before'))).toEqual(['c', 'a', 'b']);
    expect(ids(dropExercise(w, 0, 2, 'after'))).toEqual(['b', 'c', 'a']);
  });

  it('soltar encima junta en superserie', () => {
    const w = workout([ex('a'), ex('b'), ex('c')]);
    expect(ids(dropExercise(w, 2, 0, 'join'))).toEqual(['a1', 'c1', 'b']);
  });

  it('soltar encima de una superserie la amplía, detrás del último', () => {
    const w = workout([ex('a', { group: 1 }), ex('b', { group: 1 }), ex('c')]);
    expect(ids(dropExercise(w, 2, 0, 'join'))).toEqual(['a1', 'b1', 'c1']);
  });

  it('sacar uno de una superserie de dos la deshace', () => {
    const w = workout([ex('a', { group: 1 }), ex('b', { group: 1 }), ex('c')]);
    expect(ids(dropExercise(w, 0, 2, 'after'))).toEqual(['b', 'c', 'a']);
  });

  it('soltar entre dos de la misma superserie entra en ella', () => {
    const w = workout([ex('a', { group: 1 }), ex('b', { group: 1 }), ex('c')]);
    expect(ids(dropExercise(w, 2, 1, 'before'))).toEqual(['a1', 'c1', 'b1']);
  });

  it('el foco sigue al ejercicio', () => {
    const w = workout([ex('a'), ex('b'), ex('c')], 0);
    expect(dropExercise(w, 0, 2, 'after').focus).toBe(2);
    expect(dropExercise(w, 2, 0, 'before').focus).toBe(1);
    expect(dropExercise(w, 1, 0, 'join').focus).toBe(0);
  });

  it('unlinkExercise lo deja suelto detrás de su superserie', () => {
    const w = workout([ex('a', { group: 1 }), ex('b', { group: 1 }), ex('c', { group: 1 }), ex('d')]);
    expect(ids(unlinkExercise(w, 0))).toEqual(['b1', 'c1', 'a', 'd']);
    expect(ids(unlinkExercise(w, 2))).toEqual(['a1', 'b1', 'c', 'd']);
  });
});
