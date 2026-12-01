import { describe, expect, it } from 'vitest';
import { emptyWorkout, addExercise, toggleSet, editSet } from './live-workout';
import { detectRecords, muscleLoad, epley, type ExerciseBest } from './records';

const bench = {
  exerciseId: 'b',
  name: 'Press banca',
  bodyweight: false,
  measure: 'REPS' as const,
  muscles: '',
  restSec: 90,
};

function workout(weight: string, reps: string, sets = 1, ex = bench) {
  let w = addExercise(emptyWorkout('t', 0), ex, null);
  w = {
    ...w,
    exercises: [{ ...w.exercises[0], sets: w.exercises[0].sets.slice(0, sets) }],
  };
  for (let k = 0; k < sets; k += 1) {
    w = editSet(w, 0, k, { weight, reps });
    w = toggleSet(w, 0, k, 0);
  }
  return w;
}

describe('marcas personales', () => {
  const best = (b: Partial<ExerciseBest>) =>
    new Map<string, ExerciseBest | null>([
      [
        'b',
        {
          heaviestKg: 80,
          bestSet: { weightKg: 80, reps: 5 },
          maxReps: null,
          ...b,
        },
      ],
    ]);

  it('más peso que nunca es marca de peso', () => {
    const [hit] = detectRecords(workout('82,5', '5'), best({}));
    expect(hit).toMatchObject({
      kind: 'weight',
      value: 82.5,
      previous: 80,
      reps: 5,
    });
  });

  it('con el mismo peso pero más repeticiones es mejor 1RM estimado', () => {
    const [hit] = detectRecords(workout('80', '8'), best({}));
    expect(hit.kind).toBe('e1rm');
    expect(hit.value).toBeGreaterThan(epley(80, 5));
  });

  it('igualar lo anterior no es marca', () => {
    expect(detectRecords(workout('80', '5'), best({}))).toEqual([]);
  });

  it('sin histórico no se celebra la primera vez', () => {
    expect(detectRecords(workout('100', '5'), new Map([['b', null]]))).toEqual([]);
    expect(detectRecords(workout('100', '5'), new Map())).toEqual([]);
  });

  it('el calentamiento no cuenta', () => {
    let w = workout('100', '5');
    w = {
      ...w,
      exercises: [
        {
          ...w.exercises[0],
          sets: w.exercises[0].sets.map((s) => ({ ...s, warmup: true })),
        },
      ],
    };
    expect(detectRecords(w, best({}))).toEqual([]);
  });

  it('en peso corporal cuentan las repeticiones', () => {
    const pull = {
      ...bench,
      exerciseId: 'p',
      name: 'Dominadas',
      bodyweight: true,
    };
    const w = workout('', '12', 1, pull);
    const [hit] = detectRecords(w, new Map([['p', { heaviestKg: null, bestSet: null, maxReps: 10 }]]));
    expect(hit).toMatchObject({ kind: 'reps', value: 12, previous: 10 });
  });
});

describe('músculos del entreno', () => {
  it('reparte las series entre los músculos según su peso y normaliza', () => {
    const w = workout('80', '5', 3);
    const load = muscleLoad(
      w,
      new Map([
        [
          'b',
          [
            { muscle: 'CHEST', weight: 1 },
            { muscle: 'TRICEPS', weight: 0.5 },
          ],
        ],
      ]),
    );
    expect(load.values).toEqual({ CHEST: 1, TRICEPS: 0.5 });
    expect(load.ranking[0]).toEqual({ muscle: 'CHEST', sets: 3 });
  });

  it('sin series hechas no hay carga', () => {
    const w = addExercise(emptyWorkout('t', 0), bench, null);
    expect(muscleLoad(w, new Map([['b', [{ muscle: 'CHEST', weight: 1 }]]])).values).toEqual({});
  });
});
