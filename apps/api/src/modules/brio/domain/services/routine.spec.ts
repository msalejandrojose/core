import {
  cleanSets,
  expandSets,
  InvalidRoutineError,
  normalizeSupersets,
  cleanRoutine,
  hevyRoutineFrom,
  kindMatches,
  routineForHevyWorkout,
  routineMuscles,
  ladderRestAfter,
  ladderShape,
} from './routine';

describe('routine', () => {
  it('limpia una rutina de gimnasio y acota series, repeticiones y peso', () => {
    const r = cleanRoutine({
      name: '  Torso   A ',
      kind: 'STRENGTH',
      plannedDistanceM: 5000,
      exercises: [
        { exerciseId: 'e1', sets: 40, reps: 0, weightKg: 61.3, restSec: 2000 },
        { exerciseId: 'e2', sets: 3, reps: 12, weightKg: 0 },
      ],
    });
    expect(r.name).toBe('Torso A');
    expect(r.plannedDistanceM).toBeNull();
    expect(r.exercises).toEqual([
      {
        exerciseId: 'e1',
        supersetGroup: null,
        method: null,
        sets: 20,
        reps: 1,
        weightKg: 61.25,
        setPlan: null,
        restSec: 900,
        distanceM: null,
        durationSec: null,
        calories: null,
      },
      {
        exerciseId: 'e2',
        supersetGroup: null,
        method: null,
        sets: 3,
        reps: 12,
        weightKg: null,
        setPlan: null,
        restSec: null,
        distanceM: null,
        durationSec: null,
        calories: null,
      },
    ]);
  });

  it('exige nombre y, en gimnasio, al menos un ejercicio', () => {
    expect(() => cleanRoutine({ name: ' ', kind: 'RUN' })).toThrow(
      InvalidRoutineError,
    );
    expect(() => cleanRoutine({ name: 'Pierna', kind: 'STRENGTH' })).toThrow(
      'BRIO_ROUTINE_EXERCISES_REQUIRED',
    );
  });

  it('las de cardio no guardan ejercicios', () => {
    const r = cleanRoutine({
      name: 'Series 6×800',
      kind: 'RUN',
      plannedDistanceM: 8000,
      targetPaceSecPerKm: 270,
      exercises: [{ exerciseId: 'e1', sets: 3, reps: 10 }],
    });
    expect(r.exercises).toEqual([]);
    expect(r.targetPaceSecPerKm).toBe(270);
  });

  it('reparte el trabajo por músculos según series y peso del músculo', () => {
    const m = routineMuscles([
      {
        sets: 4,
        muscles: [
          { muscle: 'CHEST', weight: 1 },
          { muscle: 'TRICEPS', weight: 0.5 },
        ],
      },
      { sets: 2, muscles: [{ muscle: 'TRICEPS', weight: 1 }] },
    ]);
    // Pecho 4, tríceps 2 + 2 = 4 → mitad y mitad.
    expect(m).toEqual([
      { muscle: 'CHEST', share: 0.5, primary: true },
      { muscle: 'TRICEPS', share: 0.5, primary: true },
    ]);
    expect(routineMuscles([])).toEqual([]);
  });

  it('traduce a Hevy con una serie por cada serie prevista', () => {
    const r = hevyRoutineFrom(
      [
        {
          exerciseId: 'e1',
          name: 'Press de banca',
          sets: 2,
          reps: 8,
          weightKg: 70,
          restSec: 120,
        },
        {
          exerciseId: 'e2',
          name: 'Raro',
          sets: 3,
          reps: 10,
          weightKg: null,
          restSec: null,
        },
      ],
      (id) => (id === 'e1' ? 'T-BENCH' : undefined),
    );
    expect(r.skipped).toEqual(['Raro']);
    expect(r.exercises).toEqual([
      {
        exercise_template_id: 'T-BENCH',
        superset_id: null,
        rest_seconds: 120,
        notes: null,
        sets: [
          { type: 'normal', weight_kg: 70, reps: 8 },
          { type: 'normal', weight_kg: 70, reps: 8 },
        ],
      },
    ]);
  });

  it('enlaza un entreno de Hevy por id de rutina o por nombre', () => {
    const routines = [
      { id: 'a', name: 'Torso A', hevyRoutineId: 'H1' },
      { id: 'b', name: 'Pierna', hevyRoutineId: null },
    ];
    expect(
      routineForHevyWorkout(routines, { routineId: 'H1', title: 'X' })?.id,
    ).toBe('a');
    expect(
      routineForHevyWorkout(routines, { routineId: null, title: 'pierna ' })
        ?.id,
    ).toBe('b');
    expect(
      routineForHevyWorkout(routines, { routineId: 'H9', title: 'Otra' }),
    ).toBeNull();
  });

  it('«otro cardio» acepta cualquier cardio; el resto solo su disciplina', () => {
    expect(kindMatches('RUN', 'RUN')).toBe(true);
    expect(kindMatches('RUN', 'CYCLE')).toBe(false);
    expect(kindMatches('OTHER_CARDIO', 'SWIM')).toBe(true);
    expect(kindMatches('OTHER_CARDIO', 'STRENGTH')).toBe(false);
  });

  it('superseries: solo seguidas, de dos o más, numeradas desde 1', () => {
    expect(normalizeSupersets([7, 7, null, 3, 3, 3, 5, 7])).toEqual([
      1,
      1,
      null,
      2,
      2,
      2,
      null,
      null,
    ]);
    expect(normalizeSupersets([4, null, 4])).toEqual([null, null, null]);
  });

  it('manda las superseries a Hevy numeradas desde 0', () => {
    const r = hevyRoutineFrom(
      [
        {
          exerciseId: 'a',
          name: 'A',
          sets: 1,
          reps: 8,
          weightKg: null,
          restSec: null,
          supersetGroup: 1,
        },
        {
          exerciseId: 'b',
          name: 'B',
          sets: 1,
          reps: 8,
          weightKg: null,
          restSec: 90,
          supersetGroup: 1,
        },
        {
          exerciseId: 'c',
          name: 'C',
          sets: 1,
          reps: 8,
          weightKg: null,
          restSec: 60,
          supersetGroup: null,
        },
      ],
      (id) => `T-${id}`,
    );
    expect(r.exercises.map((e) => e.superset_id)).toEqual([0, 0, null]);
  });

  describe('series una a una', () => {
    it('con plan por serie, cada serie lleva sus repeticiones y su peso', () => {
      const r = cleanSets({
        sets: 3,
        reps: 10,
        weightKg: 60,
        setPlan: [
          { reps: 12, weightKg: 50 },
          { reps: 10, weightKg: 60.1 },
          { reps: 0, weightKg: 70 },
          { reps: 6 },
        ],
      });
      expect(r).toEqual({
        sets: 4,
        reps: 12,
        weightKg: 70,
        setPlan: [
          { reps: 12, weightKg: 50 },
          { reps: 10, weightKg: 60 },
          { reps: 1, weightKg: 70 },
          { reps: 6, weightKg: null },
        ],
      });
    });

    it('si todas las series son iguales no guarda plan', () => {
      expect(
        cleanSets({
          sets: 9,
          reps: 1,
          setPlan: [
            { reps: 8, weightKg: 40 },
            { reps: 8, weightKg: 40 },
          ],
        }),
      ).toEqual({ sets: 2, reps: 8, weightKg: 40, setPlan: null });
    });

    it('sin plan, todas iguales', () => {
      expect(expandSets({ sets: 2, reps: 5, weightKg: 100 })).toEqual([
        { reps: 5, weightKg: 100 },
        { reps: 5, weightKg: 100 },
      ]);
    });

    it('a Hevy va cada serie con su peso', () => {
      const r = hevyRoutineFrom(
        [
          {
            exerciseId: 'e1',
            name: 'Sentadilla',
            sets: 2,
            reps: 8,
            weightKg: 100,
            setPlan: [
              { reps: 8, weightKg: 90 },
              { reps: 5, weightKg: 100 },
            ],
            restSec: 120,
          },
        ],
        () => 'T1',
      );
      expect(r.exercises[0].sets.map((s) => [s.reps, s.weight_kg])).toEqual([
        [8, 90],
        [5, 100],
      ]);
    });
  });

  describe('método escalera', () => {
    const ladder = [3, 4, 5, 6, 7, 3, 4, 5, 6, 7].map((reps) => ({
      reps,
      weightKg: 40,
    }));

    it('guarda los peldaños y el método', () => {
      const r = cleanRoutine({
        name: 'Espalda',
        kind: 'STRENGTH',
        exercises: [
          {
            exerciseId: 'e1',
            sets: 1,
            reps: 1,
            setPlan: ladder,
            restSec: 150,
            method: 'LADDER',
          },
        ],
      });
      expect(r.exercises[0]).toMatchObject({
        method: 'LADDER',
        sets: 10,
        reps: 3,
        weightKg: 40,
        restSec: 150,
      });
      expect(r.exercises[0].setPlan?.map((s) => s.reps)).toEqual(
        ladder.map((s) => s.reps),
      );
    });

    it('ignora métodos que no existen', () => {
      const r = cleanRoutine({
        name: 'X',
        kind: 'STRENGTH',
        exercises: [
          { exerciseId: 'e1', sets: 3, reps: 8, method: 'NOPE' as 'LADDER' },
        ],
      });
      expect(r.exercises[0].method).toBeNull();
    });

    it('15 s entre peldaños y el descanso del ejercicio al acabar la escalera', () => {
      expect(ladderRestAfter(ladder, 0, 150)).toBe(15);
      expect(ladderRestAfter(ladder, 3, 150)).toBe(15);
      expect(ladderRestAfter(ladder, 4, 150)).toBe(150);
      expect(ladderRestAfter(ladder, 9, 150)).toBe(150);
    });

    it('reconoce la forma de la escalera', () => {
      expect(ladderShape(ladder)).toEqual({ from: 3, to: 7, rounds: 2 });
      expect(ladderShape([{ reps: 3 }, { reps: 5 }])).toBeNull();
    });

    it('a Hevy va con 15 s de descanso y una nota', () => {
      const r = hevyRoutineFrom(
        [
          {
            exerciseId: 'e1',
            name: 'Jalón',
            sets: 10,
            reps: 3,
            weightKg: 40,
            setPlan: ladder,
            restSec: 150,
            method: 'LADDER',
          },
        ],
        () => 'T1',
      );
      expect(r.exercises[0].rest_seconds).toBe(15);
      expect(r.exercises[0].notes).toBe(
        'Escalera: 15 s entre peldaños y 2:30 al acabar cada escalera.',
      );
    });
  });
});
