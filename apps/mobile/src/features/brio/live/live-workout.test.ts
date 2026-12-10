import { describe, expect, it } from 'vitest';
import type { Routine } from '../routines/routines.api';
import {
  liveUnits,
  moveExercise,
  plannedSummary,
  type LiveExercise,
  type LiveWorkout,
  isHybrid,
  linkWithNext,
  setRest,
  addExercise,
  addRest,
  addSet,
  clock,
  doneSummary,
  isExerciseDone,
  nextPending,
  nextToDo,
  isAssisted,
  previousAsSet,
  previousSetAt,
  previousSetLabel,
  removeLastSet,
  removeExercise,
  toggleWarmup,
  workNumber,
  editSet,
  previousLine,
  progress,
  routineFromWorkout,
  skipRest,
  startFromRoutine,
  toLogBody,
  toggleSet,
  restAfter,
  addLadderRound,
} from './live-workout';

const routine: Routine = {
  id: 'r1',
  name: 'Torso A',
  kind: 'STRENGTH',
  notes: null,
  plannedDurationMin: 60,
  plannedDistanceM: null,
  targetPaceSecPerKm: null,
  hevyRoutineId: null,
  hevySentAt: null,
  muscles: [],
  lastDoneAt: null,
  timesDone: 0,
  exercises: [
    {
      exerciseId: 'bench',
      code: 'bench_press',
      name: 'Press de banca',
      sets: 3,
      reps: 8,
      weightKg: null,
      restSec: 120,
      supersetGroup: null,
      measure: 'REPS',
      isBodyweight: false,
      distanceM: null,
      durationSec: null,
      calories: null,
      muscles: [
        { muscle: 'CHEST', weight: 1 },
        { muscle: 'TRICEPS', weight: 0.5 },
      ],
    },
    {
      exerciseId: 'row',
      code: null,
      name: 'Remo',
      sets: 2,
      reps: 10,
      weightKg: 50,
      restSec: null,
      supersetGroup: null,
      measure: 'REPS',
      isBodyweight: false,
      distanceM: null,
      durationSec: null,
      calories: null,
      muscles: [],
    },
  ],
};

const previous = [
  {
    exerciseId: 'bench',
    day: '2026-11-10T08:00:00Z',
    sets: [
      { weightKg: 70, reps: 8 },
      { weightKg: 72.5, reps: 6 },
    ],
  },
];
const T0 = 1_000_000;

describe('live-workout', () => {
  it('empieza con las series de la rutina y el peso de la última vez si la rutina no lo tiene', () => {
    const w = startFromRoutine(routine, previous, (m) => m, T0);
    expect(w.exercises[0].sets).toEqual([
      {
        weight: '72,5',
        reps: '8',
        distance: '',
        time: '',
        cal: '',
        done: false,
      },
      {
        weight: '72,5',
        reps: '8',
        distance: '',
        time: '',
        cal: '',
        done: false,
      },
      {
        weight: '72,5',
        reps: '8',
        distance: '',
        time: '',
        cal: '',
        done: false,
      },
    ]);
    expect(w.exercises[0].muscles).toBe('CHEST');
    expect(w.exercises[1].sets[0].weight).toBe('50');
  });

  it('marcar una serie arranca el descanso del ejercicio; desmarcarla no lo toca', () => {
    let w = startFromRoutine(routine, [], (m) => m, T0);
    w = editSet(w, 0, 0, { weight: '70' });
    w = toggleSet(w, 0, 0, T0 + 5000);
    expect(w.exercises[0].sets[0].done).toBe(true);
    expect(w.restUntil).toBe(T0 + 5000 + 120_000);
    // Las series siguientes sin peso heredan el de esta.
    expect(w.exercises[0].sets[1].weight).toBe('70');
    w = addRest(w, 15, T0 + 6000);
    expect(w.restFor).toBe(135);
    w = skipRest(w);
    expect(w.restUntil).toBeNull();
    // Remo no tiene descanso: no arranca contador.
    w = toggleSet(w, 1, 0, T0 + 10_000);
    expect(w.restUntil).toBeNull();
  });

  it('cuenta progreso y volumen solo con las series hechas', () => {
    let w = startFromRoutine(routine, previous, (m) => m, T0);
    w = toggleSet(w, 0, 0, T0);
    w = toggleSet(w, 0, 1, T0);
    w = addSet(w, 1);
    expect(progress(w)).toEqual({
      done: 2,
      total: 6,
      volumeKg: 1160,
      distanceM: 0,
    });
  });

  it('convierte en entreno para la API con la rutina enlazada', () => {
    let w = startFromRoutine(routine, previous, (m) => m, T0);
    w = toggleSet(w, 0, 0, T0);
    w = toggleSet(w, 0, 1, T0);
    w = editSet(w, 0, 1, { reps: '6' });
    const body = toLogBody(w, 'type-strength', 'VIGOROUS', T0 + 3_000_000);
    expect(body).toEqual({
      activityTypeId: 'type-strength',
      startedAt: new Date(T0).toISOString(),
      durationSec: 3000,
      effort: 'VIGOROUS',
      routineId: 'r1',
      exercises: [
        {
          exerciseId: 'bench',
          sets: [
            { weightKg: 72.5, reps: 8 },
            { weightKg: 72.5, reps: 6, restSec: 120 },
          ],
        },
      ],
    });
  });

  it('actualiza la rutina con el mayor peso hecho hoy y deja igual lo que no se hizo', () => {
    let w = startFromRoutine(routine, [], (m) => m, T0);
    w = editSet(w, 0, 0, { weight: '75' });
    w = toggleSet(w, 0, 0, T0);
    const body = routineFromWorkout(routine, w)!;
    expect(body.exercises?.map((e) => e.weightKg)).toEqual([75, 50]);
  });

  it('una pirámide de hoy se guarda en la rutina serie a serie, no solo el mayor peso', () => {
    let w = startFromRoutine(routine, [], (m) => m, T0);
    const sets = w.exercises[0].sets.length;
    for (let k = 0; k < sets; k += 1) {
      w = editSet(w, 0, k, { weight: String(60 + k * 5) });
      w = toggleSet(w, 0, k, T0);
    }
    const body = routineFromWorkout(routine, w)!;
    expect(body.exercises?.[0].setPlan?.map((p) => p.weightKg)).toEqual(Array.from({ length: sets }, (_, k) => 60 + k * 5));
    expect(body.exercises?.[0].weightKg).toBe(60 + (sets - 1) * 5);
  });

  it('con el mismo peso en todas las series, la rutina sigue con un solo peso', () => {
    let w = startFromRoutine(routine, [], (m) => m, T0);
    for (let k = 0; k < w.exercises[0].sets.length; k += 1) {
      w = editSet(w, 0, k, { weight: '80' });
      w = toggleSet(w, 0, k, T0);
    }
    expect(routineFromWorkout(routine, w)!.exercises?.[0].setPlan).toBeUndefined();
  });

  it('guarda la rutina como la dejaste: ejercicios añadidos y quitados, series, repeticiones, orden y superseries', () => {
    let w = startFromRoutine(routine, previous, (m) => m, T0);
    // Press: una serie más, la primera de calentamiento (no cuenta) y 6 repeticiones en todas.
    w = addSet(w, 0);
    w = toggleWarmup(w, 0, 0);
    for (let k = 1; k < 4; k += 1) w = editSet(w, 0, k, { weight: '75', reps: '6' });
    // Fuera el remo; entra un ejercicio nuevo con 2 series y va primero, en superserie con el press.
    w = removeExercise(w, 1);
    w = addExercise(w, { exerciseId: 'dips', name: 'Fondos', bodyweight: true, measure: 'REPS', muscles: '', restSec: 60 }, null);
    w = removeLastSet(w, 1);
    w = moveExercise(w, 1, 0);
    w = linkWithNext(w, 0);
    w = setRest(w, 1, 90);
    const body = routineFromWorkout(routine, w)!;
    expect(body).toMatchObject({ name: 'Torso A', kind: 'STRENGTH', plannedDurationMin: 60 });
    expect(body.exercises).toEqual([
      { exerciseId: 'dips', sets: 2, reps: 10, weightKg: null, restSec: 60, supersetGroup: 1, distanceM: null, durationSec: null, calories: null },
      { exerciseId: 'bench', sets: 3, reps: 6, weightKg: 75, restSec: 90, supersetGroup: 1, distanceM: null, durationSec: null, calories: null },
    ]);
  });

  it('sin ejercicios no hay rutina que guardar', () => {
    let w = startFromRoutine(routine, [], (m) => m, T0);
    w = removeExercise(removeExercise(w, 1), 0);
    expect(routineFromWorkout(routine, w)).toBeNull();
  });

  it('al cambiar el peso de una serie, las siguientes pendientes con el mismo peso toman el nuevo', () => {
    const base: LiveWorkout = {
      ...startFromRoutine(routine, [], (m) => m, T0),
    };
    const ex = base.exercises[0];
    const set = (weight: string, extra: Partial<LiveExercise['sets'][number]> = {}) => ({ ...ex.sets[0], weight, done: false, ...extra });
    let w: LiveWorkout = { ...base, exercises: [{ ...ex, sets: [set('60'), set('60'), set(''), set('60')] }, ...base.exercises.slice(1)] };
    // Se va escribiendo: «» → «6» → «65»; las de detrás siguen el mismo valor.
    w = editSet(w, 0, 0, { weight: '' });
    w = editSet(w, 0, 0, { weight: '6' });
    w = editSet(w, 0, 0, { weight: '65' });
    expect(w.exercises[0].sets.map((s) => s.weight)).toEqual(['65', '65', '65', '65']);
    // Las repeticiones no arrastran nada.
    w = editSet(w, 0, 1, { reps: '6' });
    expect(w.exercises[0].sets.map((s) => s.reps)).toEqual(['8', '6', '8', '8']);
  });

  it('el peso no pisa series hechas, calentamientos ni una pirámide', () => {
    const base = startFromRoutine(routine, [], (m) => m, T0);
    const ex = base.exercises[0];
    const set = (weight: string, extra: Partial<LiveExercise['sets'][number]> = {}) => ({ ...ex.sets[0], weight, done: false, ...extra });
    const pyramid: LiveWorkout = { ...base, exercises: [{ ...ex, sets: [set('60'), set('70'), set('60')] }] };
    expect(editSet(pyramid, 0, 0, { weight: '62,5' }).exercises[0].sets.map((s) => s.weight)).toEqual(['62,5', '70', '60']);

    const mixed: LiveWorkout = { ...base, exercises: [{ ...ex, sets: [set('40', { warmup: true }), set('60'), set('60', { warmup: true }), set('60')] }] };
    // Cambiar el calentamiento no toca las de trabajo.
    expect(editSet(mixed, 0, 0, { weight: '45' }).exercises[0].sets.map((s) => s.weight)).toEqual(['45', '60', '60', '60']);
    // Cambiar una de trabajo salta el calentamiento de en medio.
    expect(editSet(mixed, 0, 1, { weight: '65' }).exercises[0].sets.map((s) => s.weight)).toEqual(['40', '65', '60', '65']);

    const withDone: LiveWorkout = { ...base, exercises: [{ ...ex, sets: [set('60'), set('60', { done: true }), set('60')] }] };
    expect(editSet(withDone, 0, 0, { weight: '65' }).exercises[0].sets.map((s) => s.weight)).toEqual(['65', '60', '60']);
  });

  it('añade ejercicios sueltos con lo de la última vez', () => {
    const w = addExercise(
      startFromRoutine(routine, [], (m) => m, T0),
      {
        exerciseId: 'curl',
        name: 'Curl',
        bodyweight: false,
        measure: 'REPS',
        muscles: 'BICEPS',
        restSec: 60,
      },
      { exerciseId: 'curl', day: 'x', sets: [{ weightKg: 12, reps: 12 }] },
    );
    expect(w.exercises[2].sets[0]).toMatchObject({
      weight: '12',
      reps: '12',
      done: false,
    });
  });

  it('textos: la última vez y el reloj', () => {
    expect(previousLine(previous[0])).toBe('La última vez: 70×8, 72,5×6');
    expect(
      previousLine({
        exerciseId: 'x',
        day: '',
        sets: [
          { weightKg: 60, reps: 8 },
          { weightKg: 60, reps: 7 },
        ],
      }),
    ).toBe('La última vez: 60 kg × 8, 7');
    expect(previousLine(null)).toBeNull();
    expect(clock(65_000)).toBe('1:05');
    expect(clock(3_725_000)).toBe('1:02:05');
  });

  it('en superserie solo se descansa al acabar la vuelta, con el descanso del último', () => {
    let w = startFromRoutine(routine, [], (m) => m, T0);
    w = linkWithNext(w, 0);
    expect(w.exercises.map((e) => e.group)).toEqual([1, 1]);
    w = setRest(w, 1, 60);
    w = toggleSet(w, 0, 0, T0);
    expect(w.restUntil).toBeNull();
    w = toggleSet(w, 1, 0, T0);
    expect(w.restUntil).toBe(T0 + 60_000);
    // Separar vuelve a dejarlos sueltos.
    expect(linkWithNext(w, 0).exercises.map((e) => e.group)).toEqual([null, null]);
  });

  it('carrera y trineo: se guardan metros y tiempo, y el entreno cuenta como híbrido', () => {
    const hyrox: Routine = {
      ...routine,
      exercises: [
        {
          ...routine.exercises[1],
          exerciseId: 'run',
          name: 'Carrera',
          measure: 'DISTANCE',
          isBodyweight: true,
          sets: 1,
          reps: 1,
          weightKg: null,
          distanceM: 1000,
        },
        {
          ...routine.exercises[1],
          exerciseId: 'sled',
          name: 'Trineo',
          measure: 'DISTANCE',
          isBodyweight: false,
          sets: 1,
          reps: 1,
          weightKg: 152,
          distanceM: 50,
        },
      ],
    };
    let w = startFromRoutine(hyrox, [], (m) => m, T0);
    expect(isHybrid(w)).toBe(true);
    expect(w.exercises[0].sets[0]).toMatchObject({
      distance: '1000',
      time: '',
    });
    w = editSet(w, 0, 0, { time: '4:05' });
    w = toggleSet(w, 0, 0, T0);
    w = toggleSet(w, 1, 0, T0);
    expect(progress(w)).toMatchObject({
      done: 2,
      distanceM: 1050,
      volumeKg: 0,
    });
    expect(toLogBody(w, 'hyb', 'VIGOROUS', T0 + 600_000).exercises).toEqual([
      {
        exerciseId: 'run',
        sets: [{ weightKg: 0, reps: 0, distanceM: 1000, durationSec: 245 }],
      },
      { exerciseId: 'sled', sets: [{ weightKg: 152, reps: 0, distanceM: 50 }] },
    ]);
    expect(
      previousLine(
        {
          exerciseId: 'run',
          day: '',
          sets: [{ weightKg: 0, reps: 0, distanceM: 1000, durationSec: 245 }],
        },
        'DISTANCE',
      ),
    ).toBe('La última vez: 1 km en 4:05');
  });

  it('un ejercicio con todas sus series hechas cuenta como hecho y se salta al siguiente pendiente', () => {
    let w = startFromRoutine(routine, previous, (m) => m, T0);
    expect(isExerciseDone(w.exercises[0])).toBe(false);
    for (let k = 0; k < 3; k++) w = toggleSet(w, 0, k, T0);
    expect(isExerciseDone(w.exercises[0])).toBe(true);
    expect(nextPending(w, 0)).toBe(1);
    // Hecho el último, vuelve al primero que quede.
    w = startFromRoutine(routine, previous, (m) => m, T0);
    for (let k = 0; k < 2; k++) w = toggleSet(w, 1, k, T0);
    expect(nextPending(w, 1)).toBe(0);
    for (let k = 0; k < 3; k++) w = toggleSet(w, 0, k, T0);
    expect(nextPending(w, 0)).toBeNull();
  });

  it('columna «Anterior»: la serie de la última vez por orden, en corto y copiable', () => {
    const w = startFromRoutine(routine, previous, (m) => m, T0);
    const bench = w.exercises[0];
    expect(previousSetAt(bench, 1)).toEqual({ weightKg: 72.5, reps: 6 });
    expect(previousSetAt(bench, 2)).toBeNull();
    expect(previousSetLabel({ weightKg: 72.5, reps: 6 }, 'REPS', false)).toBe('72,5');
    expect(previousSetLabel({ weightKg: 0, reps: 12 }, 'REPS', true)).toBe('12 reps');
    expect(previousSetLabel({ weightKg: 10, reps: 8 }, 'REPS', true)).toBe('+10');
    expect(previousSetLabel({ weightKg: 0, reps: 0, distanceM: 1000, durationSec: 245 }, 'DISTANCE', false)).toBe('1 km');
    expect(previousSetLabel({ weightKg: 0, reps: 0, durationSec: 90 }, 'TIME', false)).toBe('1:30');
    expect(previousAsSet({ weightKg: 72.5, reps: 6 }, 'REPS')).toEqual({
      weight: '72,5',
      reps: '6',
    });
    const copied = editSet(w, 0, 0, previousAsSet({ weightKg: 72.5, reps: 6 }, 'REPS'));
    expect(copied.exercises[0].sets[0]).toMatchObject({
      weight: '72,5',
      reps: '6',
      done: false,
    });
  });

  it('resumen del ejercicio hecho: series y la mejor', () => {
    let w = startFromRoutine(routine, previous, (m) => m, T0);
    w = editSet(w, 0, 1, { weight: '75', reps: '6' });
    w = editSet(w, 0, 2, { weight: '75', reps: '7' });
    for (let k = 0; k < 3; k++) w = toggleSet(w, 0, k, T0);
    expect(doneSummary(w.exercises[0])).toBe('3 series · mejor 75 kg × 7');
  });

  it('calentamiento: sin número, empareja «Anterior» con las de trabajo y no cuenta para volumen ni rutina', () => {
    let w = startFromRoutine(routine, previous, (m) => m, T0);
    w = addSet(w, 0); // 4 series; la primera será calentamiento
    w = toggleWarmup(w, 0, 0);
    w = editSet(w, 0, 0, { weight: '40', reps: '10' });
    const bench = w.exercises[0];
    expect([0, 1, 2, 3].map((k) => workNumber(bench, k))).toEqual([null, 1, 2, 3]);
    expect(previousSetAt(bench, 0)).toBeNull();
    expect(previousSetAt(bench, 1)).toEqual({ weightKg: 70, reps: 8 });
    // Marcar el calentamiento no arrastra su peso a las de trabajo vacías.
    w = editSet(w, 0, 1, { weight: '' });
    w = toggleSet(w, 0, 0, T0);
    expect(w.exercises[0].sets[1].weight).toBe('');
    w = editSet(w, 0, 1, { weight: '70', reps: '8', rir: '2' });
    w = toggleSet(w, 0, 1, T0);
    expect(progress(w).volumeKg).toBe(560);
    const body = toLogBody(w, 'strength', 'MODERATE', T0 + 60_000);
    expect(body.exercises?.[0].sets).toEqual([
      { weightKg: 40, reps: 10, isWarmup: true },
      { weightKg: 70, reps: 8, rir: 2, restSec: 120 },
    ]);
    expect(routineFromWorkout(routine, w)!.exercises?.[0]?.weightKg).toBe(70);
    expect(doneSummary({ ...w.exercises[0], sets: w.exercises[0].sets.slice(0, 2) })).toBe('1 serie · mejor 70 kg × 8');
  });

  it('quitar la última serie solo si no está hecha y queda alguna', () => {
    let w = startFromRoutine(routine, previous, (m) => m, T0);
    w = removeLastSet(w, 0);
    expect(w.exercises[0].sets).toHaveLength(2);
    w = toggleSet(w, 0, 1, T0);
    expect(removeLastSet(w, 0).exercises[0].sets).toHaveLength(2);
    // Una serie añadida no hereda el calentamiento ni el RIR.
    w = toggleWarmup(editSet(w, 0, 1, { rir: '1' }), 0, 1);
    const added = addSet(w, 0).exercises[0].sets[2];
    expect(added).toMatchObject({ warmup: false, rir: '', done: false });
  });

  it('rutina con series distintas: cada serie empieza con lo suyo y se guarda con lo de hoy', () => {
    const r: Routine = {
      ...routine,
      exercises: [
        {
          ...routine.exercises[0],
          sets: 2,
          reps: 10,
          weightKg: 80,
          setPlan: [
            { reps: 10, weightKg: 70 },
            { reps: 6, weightKg: 80 },
          ],
        },
      ],
    };
    let w = startFromRoutine(r, [], (m) => m, T0);
    expect(w.exercises[0].sets.map((s) => [s.reps, s.weight])).toEqual([
      ['10', '70'],
      ['6', '80'],
    ]);
    w = editSet(w, 0, 1, { weight: '82,5' });
    w = toggleSet(w, 0, 0, T0);
    w = toggleSet(w, 0, 1, T0);
    expect(routineFromWorkout(r, w)!.exercises?.[0].setPlan).toEqual([
      { reps: 10, weightKg: 70 },
      { reps: 6, weightKg: 82.5 },
    ]);
  });
});

describe('bloques, resumen previsto y orden', () => {
  const ex = (name: string, group: number | null) => ({ ...base(name), group });
  function base(name: string): LiveExercise {
    return {
      exerciseId: name,
      name,
      bodyweight: false,
      measure: 'REPS',
      muscles: '',
      restSec: 90,
      group: null,
      previous: null,
      sets: [
        {
          weight: '60',
          reps: '10',
          distance: '',
          time: '',
          cal: '',
          done: false,
        },
        {
          weight: '60',
          reps: '10',
          distance: '',
          time: '',
          cal: '',
          done: false,
        },
        {
          weight: '60',
          reps: '10',
          distance: '',
          time: '',
          cal: '',
          done: false,
        },
      ],
    };
  }

  it('una superserie forma un solo bloque; lo suelto, uno por ejercicio', () => {
    expect(liveUnits([ex('a', null), ex('b', 1), ex('c', 1), ex('d', null), ex('e', 2), ex('f', 2)])).toEqual([[0], [1, 2], [3], [4, 5]]);
  });

  it('resume lo previsto', () => {
    expect(plannedSummary(base('a'))).toBe('3 series · 60 kg × 10');
    expect(
      plannedSummary({
        ...base('a'),
        bodyweight: true,
        sets: [{ ...base('a').sets[0], weight: '' }],
      }),
    ).toBe('1 serie · 10 reps');
  });

  it('mover un ejercicio rehace las superseries', () => {
    const w: LiveWorkout = {
      routineId: null,
      name: 't',
      startedAt: 0,
      restUntil: null,
      restFor: null,
      exercises: [ex('a', 1), ex('b', 1), ex('c', null)],
    };
    const moved = moveExercise(w, 0, 2);
    expect(moved.exercises.map((e) => e.name)).toEqual(['b', 'c', 'a']);
    // b y a ya no van seguidos: dejan de ser superserie.
    expect(moved.exercises.map((e) => e.group)).toEqual([null, null, null]);
    expect(moveExercise(w, 0, 0)).toBe(w);
  });
});

describe('lo que toca ahora (nextToDo)', () => {
  const set = (done: boolean) => ({ weight: '60', reps: '10', distance: '', time: '', cal: '', done });
  const exercise = (name: string, done: boolean[]): LiveExercise => ({
    exerciseId: name,
    name,
    bodyweight: false,
    measure: 'REPS',
    muscles: '',
    restSec: 90,
    group: null,
    previous: null,
    sets: done.map(set),
  });
  const w = (exs: LiveExercise[], focus?: number): LiveWorkout => ({
    routineId: null,
    name: 't',
    startedAt: 0,
    exercises: exs,
    restUntil: null,
    restFor: null,
    focus,
  });

  it('si te saltaste el segundo y vas por el tercero, sigue el tercero', () => {
    const workout = w([exercise('A', [true, true]), exercise('B', [false, false]), exercise('C', [true, false]), exercise('D', [false, false])], 2);
    expect(nextToDo(workout)).toEqual({ exercise: 2, set: 1 });
  });

  it('al terminar el actual pasa al siguiente que quede por debajo y luego a los de arriba', () => {
    const exs = [exercise('A', [true, true]), exercise('B', [false, false]), exercise('C', [true, true]), exercise('D', [false])];
    expect(nextToDo(w(exs, 2))).toEqual({ exercise: 3, set: 0 });
    expect(nextToDo(w([exercise('A', [false]), exercise('B', [true]), exercise('C', [true])], 2))).toEqual({ exercise: 0, set: 0 });
  });

  it('sin foco empieza por el primero y sin nada pendiente devuelve null', () => {
    expect(nextToDo(w([exercise('A', [false]), exercise('B', [false])]))).toEqual({ exercise: 0, set: 0 });
    expect(nextToDo(w([exercise('A', [true])], 0))).toBeNull();
  });
});

describe('ejercicios asistidos', () => {
  it('se reconocen por el nombre', () => {
    expect(isAssisted({ name: 'Dominadas asistidas' })).toBe(true);
    expect(isAssisted({ name: 'Fondos asistidos' })).toBe(true);
    expect(isAssisted({ name: 'Assisted Pull Up' })).toBe(true);
    expect(isAssisted({ name: 'Dominadas con lastre' })).toBe(false);
  });
});

describe('método escalera en vivo', () => {
  const LADDER = [3, 4, 5, 6, 7, 3, 4, 5, 6, 7];
  const ladderRoutine: Routine = {
    ...routine,
    exercises: [
      {
        ...routine.exercises[1],
        exerciseId: 'jalon',
        name: 'Jalón al pecho',
        sets: 10,
        reps: 3,
        weightKg: 45,
        setPlan: LADDER.map((reps) => ({ reps, weightKg: 45 })),
        restSec: 150,
        method: 'LADDER',
      },
    ],
  };

  it('15 s entre peldaños y 2:30 al acabar la escalera', () => {
    let w = startFromRoutine(ladderRoutine, [], (m) => m, T0);
    expect(w.exercises[0].method).toBe('LADDER');
    expect(w.exercises[0].sets.map((s) => s.reps)).toEqual(LADDER.map(String));
    w = toggleSet(w, 0, 0, T0);
    expect(w.restFor).toBe(15);
    expect(w.restUntil).toBe(T0 + 15_000);
    w = toggleSet(w, 0, 4, T0);
    expect(w.restFor).toBe(150);
    expect(restAfter(w, 0, 9)).toBe(150);
  });

  it('un calentamiento no cuenta como peldaño', () => {
    let w = startFromRoutine(ladderRoutine, [], (m) => m, T0);
    w = { ...w, exercises: [{ ...w.exercises[0], sets: [{ ...w.exercises[0].sets[0], reps: '10', warmup: true }, ...w.exercises[0].sets] }] };
    // Tras el calentamiento, el descanso largo antes de empezar la escalera.
    expect(restAfter(w, 0, 0)).toBe(150);
    expect(restAfter(w, 0, 1)).toBe(15);
    expect(restAfter(w, 0, 5)).toBe(150);
  });

  it('se apunta con el descanso de cada serie y se guarda como escalera', () => {
    let w = startFromRoutine(ladderRoutine, [], (m) => m, T0);
    for (let k = 0; k < 10; k += 1) w = toggleSet(w, 0, k, T0);
    const sets = toLogBody(w, 'strength', 'VIGOROUS', T0 + 600_000).exercises![0].sets;
    expect(sets.map((s) => s.restSec ?? null)).toEqual([null, 15, 15, 15, 15, 150, 15, 15, 15, 15]);
    const saved = routineFromWorkout(ladderRoutine, w)!;
    expect(saved.exercises![0]).toMatchObject({ method: 'LADDER', sets: 10 });
    expect(saved.exercises![0].setPlan?.map((s) => s.reps)).toEqual(LADDER);
  });

  it('«Añadir escalera» repite los peldaños con el último peso', () => {
    let w = startFromRoutine(ladderRoutine, [], (m) => m, T0);
    w = editSet(w, 0, 9, { weight: '47,5' });
    w = addLadderRound(w, 0);
    expect(w.exercises[0].sets.slice(10).map((s) => [s.reps, s.weight])).toEqual([
      ['3', '47,5'],
      ['4', '47,5'],
      ['5', '47,5'],
      ['6', '47,5'],
      ['7', '47,5'],
    ]);
  });
});
