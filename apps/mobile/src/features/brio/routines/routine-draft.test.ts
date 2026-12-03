import { describe, expect, it } from 'vitest';
import {
  EMPTY_ROUTINE,
  addRow,
  draftFrom,
  exerciseSetsLine,
  newRows,
  resizeRows,
  rowsPlan,
  musclesLine,
  musclesOf,
  paceToSec,
  routineBody,
  routineSummary,
  workoutDraftFrom,
} from './routine-draft';
import type { Routine } from './routines.api';

const bench = {
  exerciseId: 'e1',
  code: 'bench_press',
  name: 'Press de banca',
  sets: 4,
  reps: 8,
  weightKg: 62.5,
  restSec: 120,
  supersetGroup: null,
  measure: 'REPS' as const,
  isBodyweight: false,
  distanceM: null,
  durationSec: null,
  calories: null,
  muscles: [
    { muscle: 'CHEST', weight: 1 },
    { muscle: 'TRICEPS', weight: 0.5 },
  ],
};

const torso: Routine = {
  id: 'r1',
  name: 'Torso A',
  kind: 'STRENGTH',
  notes: null,
  plannedDurationMin: 60,
  plannedDistanceM: null,
  targetPaceSecPerKm: null,
  hevyRoutineId: null,
  hevySentAt: null,
  exercises: [bench],
  muscles: [],
  lastDoneAt: null,
  timesDone: 0,
};

describe('routine-draft', () => {
  it('ida y vuelta: rutina → borrador → cuerpo para la API', () => {
    const d = draftFrom(torso);
    expect(d.exercises[0].rows).toEqual(Array.from({ length: 4 }, () => ({ reps: '8', weight: '62,5' })));
    expect(d.exercises[0].rest).toBe('120');
    expect(routineBody(d)).toEqual({
      name: 'Torso A',
      kind: 'STRENGTH',
      notes: null,
      plannedDurationMin: 60,
      exercises: [{ exerciseId: 'e1', sets: 4, reps: 8, weightKg: 62.5, restSec: 120, supersetGroup: null }],
    });
  });

  it('cardio: distancia en metros y ritmo en segundos, sin ejercicios', () => {
    const body = routineBody({ ...EMPTY_ROUTINE, name: ' Series ', kind: 'RUN', minutes: '50', distanceKm: '8,5', pace: '4:30' });
    expect(body).toEqual({
      name: 'Series',
      kind: 'RUN',
      notes: null,
      plannedDurationMin: 50,
      plannedDistanceM: 8500,
      targetPaceSecPerKm: 270,
    });
    expect(paceToSec('4:7')).toBeNull();
  });

  it('reparte por músculos como la API y lo cuenta en una línea', () => {
    const m = musclesOf([bench, { sets: 2, muscles: [{ muscle: 'TRICEPS', weight: 1 }] }]);
    expect(m.map((x) => [x.muscle, x.share])).toEqual([
      ['CHEST', 0.5],
      ['TRICEPS', 0.5],
    ]);
    expect(musclesLine(m)).toBe('Pectoral y Tríceps');
  });

  it('resume la rutina en una línea', () => {
    expect(routineSummary(torso)).toBe('1 ejercicio · 4 series · 60 min');
    expect(
      routineSummary({ kind: 'RUN', exercises: [], plannedDurationMin: 45, plannedDistanceM: 8000, targetPaceSecPerKm: 330 }),
    ).toBe('45 min · 8 km · 5:30/km');
  });

  it('prepara el registro con una fila por serie prevista', () => {
    const w = workoutDraftFrom(torso);
    expect(w[0].sets).toHaveLength(4);
    expect(w[0].sets[0]).toEqual({ weight: '62,5', reps: '8', rir: '', warmup: false });
    expect(w[0].rest).toBe('120');
  });

  it('ejercicios por distancia o tiempo: objetivo en metros o segundos', () => {
    const run = { ...bench, exerciseId: 'run', name: 'Carrera', measure: 'DISTANCE' as const, isBodyweight: true, reps: 1, weightKg: null, distanceM: 1000 };
    const plank = { ...bench, exerciseId: 'plank', name: 'Plancha', measure: 'TIME' as const, isBodyweight: true, reps: 1, weightKg: null, durationSec: 75 };
    const d = draftFrom({ ...torso, exercises: [run, plank] });
    expect(d.exercises.map((e) => [e.distance, e.time])).toEqual([
      ['1000', ''],
      ['', '1:15'],
    ]);
    const body = routineBody(d);
    expect(body.exercises?.[0]).toMatchObject({ distanceM: 1000 });
    expect(body.exercises?.[1]).toMatchObject({ durationSec: 75 });
    // El registro rápido solo trae los de repeticiones.
    expect(workoutDraftFrom({ ...torso, exercises: [bench, run] })).toHaveLength(1);
  });

  it('series una a una: cada serie con sus repeticiones y su peso', () => {
    const pyramid = {
      ...bench,
      sets: 3,
      reps: 12,
      weightKg: 70,
      setPlan: [
        { reps: 12, weightKg: 50 },
        { reps: 10, weightKg: 60 },
        { reps: 8, weightKg: 70 },
      ],
    };
    const d = draftFrom({ ...torso, exercises: [pyramid] });
    expect(d.exercises[0].rows).toEqual([
      { reps: '12', weight: '50' },
      { reps: '10', weight: '60' },
      { reps: '8', weight: '70' },
    ]);
    // Se cambia la última serie y se añade otra (copia de la última).
    const rows = addRow(d.exercises[0].rows.map((r, k) => (k === 2 ? { reps: '6', weight: '72,5' } : r)));
    const body = routineBody({ ...d, exercises: [{ ...d.exercises[0], rows }] });
    expect(body.exercises?.[0]).toMatchObject({
      sets: 4,
      reps: 12,
      weightKg: 72.5,
      setPlan: [
        { reps: 12, weightKg: 50 },
        { reps: 10, weightKg: 60 },
        { reps: 6, weightKg: 72.5 },
        { reps: 6, weightKg: 72.5 },
      ],
    });
    // Y el registro rápido trae cada serie como estaba prevista.
    expect(workoutDraftFrom({ ...torso, exercises: [pyramid] })[0].sets.map((x) => [x.reps, x.weight])).toEqual([
      ['12', '50'],
      ['10', '60'],
      ['8', '70'],
    ]);
  });

  it('cambiar el número de series en lo que no va por repeticiones', () => {
    const rows = newRows(1);
    expect(resizeRows(rows, 3)).toHaveLength(3);
    expect(resizeRows(resizeRows(rows, 3), 0)).toHaveLength(1);
    expect(rowsPlan([{ reps: '', weight: '0' }])).toEqual([{ reps: 10, weightKg: null }]);
  });
});

describe('exerciseSetsLine', () => {
  const ex = { sets: 4, reps: 8, weightKg: 100, setPlan: null, measure: 'REPS' as const };
  it('series iguales: «4 × 8 · 100 kg»', () => {
    expect(exerciseSetsLine(ex)).toBe('4 × 8 · 100 kg');
    expect(exerciseSetsLine({ ...ex, weightKg: 22.5 })).toBe('4 × 8 · 22,5 kg');
    expect(exerciseSetsLine({ ...ex, weightKg: null })).toBe('4 × 8');
  });
  it('repeticiones distintas con el mismo peso', () => {
    const setPlan = [10, 8, 6].map((reps) => ({ reps, weightKg: null }));
    expect(exerciseSetsLine({ ...ex, weightKg: 60, setPlan })).toBe('3 × 10/8/6 · 60 kg');
  });
  it('pirámide: cada serie con su peso', () => {
    const setPlan = [
      { reps: 10, weightKg: 60 },
      { reps: 8, weightKg: 70 },
      { reps: 6, weightKg: 80 },
    ];
    expect(exerciseSetsLine({ ...ex, setPlan })).toBe('10×60, 8×70, 6×80 kg');
  });
  it('lo que no va por repeticiones: solo las series', () => {
    expect(exerciseSetsLine({ ...ex, sets: 1, measure: 'DISTANCE' })).toBe('1 serie');
  });
});
