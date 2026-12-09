import { describe, expect, it } from 'vitest';
import { emptyWorkout, addExercise, toggleSet, editSet } from './live-workout';
import { detectRecords, muscleLoad, epley, recordForSet, type ExerciseBest } from './records';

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

describe('medalla en directo', () => {
  const best: ExerciseBest = { heaviestKg: 80, bestSet: { weightKg: 80, reps: 5 }, maxReps: null };
  const withSets = (sets: { weight: string; reps: string; done?: boolean; warmup?: boolean }[]) => {
    let w = addExercise(emptyWorkout('t', 0), bench, null);
    w = {
      ...w,
      exercises: [
        { ...w.exercises[0], sets: sets.map((s) => ({ weight: s.weight, reps: s.reps, distance: '', time: '', cal: '', done: !!s.done, warmup: s.warmup })) },
      ],
    };
    return w.exercises[0];
  };

  it('la primera serie que supera el máximo se lleva la medalla; las siguientes iguales no', () => {
    const e = withSets([
      { weight: '82,5', reps: '5', done: true },
      { weight: '82,5', reps: '5' },
    ]);
    expect(recordForSet(e, 0, best)).toBe('weight');
    // La segunda ya no supera lo que acabas de hacer.
    expect(recordForSet(e, 1, best)).toBeNull();
    // Subir más sí vuelve a darla.
    const more = withSets([
      { weight: '82,5', reps: '5', done: true },
      { weight: '85', reps: '5' },
    ]);
    expect(recordForSet(more, 1, best)).toBe('weight');
  });

  it('mismo peso con más repeticiones: mejor 1RM estimado', () => {
    expect(recordForSet(withSets([{ weight: '80', reps: '8' }]), 0, best)).toBe('e1rm');
  });

  it('el calentamiento, lo que no supera y sin histórico no dan medalla', () => {
    expect(recordForSet(withSets([{ weight: '100', reps: '5', warmup: true }]), 0, best)).toBeNull();
    expect(recordForSet(withSets([{ weight: '70', reps: '5' }]), 0, best)).toBeNull();
    expect(recordForSet(withSets([{ weight: '100', reps: '5' }]), 0, null)).toBeNull();
    expect(recordForSet(withSets([{ weight: '100', reps: '5' }]), 0, undefined)).toBeNull();
  });
});

describe('ejercicios asistidos: menos ayuda es mejor', () => {
  const pullUps = {
    exerciseId: 'd',
    name: 'Dominadas asistidas',
    bodyweight: true,
    measure: 'REPS' as const,
    muscles: '',
    restSec: 90,
  };
  const best = (b: Partial<ExerciseBest>) =>
    new Map<string, ExerciseBest | null>([['d', { heaviestKg: 40, bestSet: { weightKg: 40, reps: 8 }, maxReps: 8, lightestKg: 20, ...b }]]);

  it('usar menos ayuda que nunca es marca', () => {
    expect(detectRecords(workout('15', '6', 1, pullUps), best({}))[0]).toMatchObject({ kind: 'assist', value: 15, previous: 20 });
    expect(recordForSet(workout('15', '6', 1, pullUps).exercises[0], 0, best({}).get('d'))).toBe('assist');
  });

  it('usar más ayuda que antes no es marca, aunque el peso sea mayor', () => {
    expect(detectRecords(workout('45', '8', 1, pullUps), best({}))).toEqual([]);
    expect(recordForSet(workout('45', '8', 1, pullUps).exercises[0], 0, best({}).get('d'))).toBeNull();
  });

  it('sin ayuda (0 kg) bate cualquier marca con ayuda', () => {
    expect(recordForSet(workout('0', '1', 1, pullUps).exercises[0], 0, best({}).get('d'))).toBe('assist');
  });

  it('con la misma ayuda, más repeticiones es marca', () => {
    expect(detectRecords(workout('20', '10', 1, pullUps), best({}))[0]).toMatchObject({ kind: 'reps', previous: 8 });
  });

  it('sin histórico no hay medalla', () => {
    expect(recordForSet(workout('10', '5', 1, pullUps).exercises[0], 0, null)).toBeNull();
  });
});
