import { describe, expect, it } from 'vitest';
import { clampLadder, closesLadder, ladderLine, ladderReps, ladderRestAfter, ladderRounds, ladderShape } from './ladder';
import { exerciseSetsLine, ladderOf, routineBody, withMethod, type RoutineDraftExercise } from './routine-draft';

const LADDER = [3, 4, 5, 6, 7, 3, 4, 5, 6, 7];

describe('método escalera', () => {
  it('3→7 dos veces son diez series', () => {
    expect(ladderReps({ from: 3, to: 7, rounds: 2 })).toEqual(LADDER);
    expect(ladderShape(LADDER)).toEqual({ from: 3, to: 7, rounds: 2 });
    expect(ladderShape([3, 5, 7])).toBeNull();
    expect(ladderLine(LADDER)).toBe('Escalera 3→7 × 2');
  });

  it('15 s entre peldaños y el descanso del ejercicio al acabar cada escalera', () => {
    expect(ladderRestAfter(LADDER, 0, 150)).toBe(15);
    expect(ladderRestAfter(LADDER, 4, 150)).toBe(150);
    expect(ladderRestAfter(LADDER, 9, 150)).toBe(150);
    expect(closesLadder(LADDER, 3)).toBe(false);
    expect(ladderRounds(LADDER)).toEqual([
      [0, 1, 2, 3, 4],
      [5, 6, 7, 8, 9],
    ]);
  });

  it('no deja pasar de 20 series ni escaleras sin peldaños', () => {
    expect(clampLadder({ from: 3, to: 12, rounds: 5 })).toEqual({ from: 3, to: 12, rounds: 2 });
    expect(clampLadder({ from: 5, to: 5, rounds: 1 })).toEqual({ from: 5, to: 6, rounds: 1 });
  });

  it('pasar un ejercicio a escalera y de vuelta conserva el peso', () => {
    const e: RoutineDraftExercise = {
      exerciseId: 'jalon',
      name: 'Jalón al pecho',
      bodyweight: false,
      muscles: [],
      rows: [{ reps: '10', weight: '45' }],
      rest: '90',
      group: null,
      measure: 'REPS',
      distance: '',
      time: '',
      calories: '',
    };
    const ladder = { ...e, ...withMethod(e, 'LADDER') };
    expect(ladder.rest).toBe('150');
    expect(ladderOf(ladder.rows)).toEqual({ from: 3, to: 7, rounds: 2 });
    expect(ladder.rows.every((r) => r.weight === '45')).toBe(true);
    const body = routineBody({ name: 'Espalda', kind: 'STRENGTH', notes: '', minutes: '', distanceKm: '', pace: '', exercises: [ladder] });
    expect(body.exercises?.[0]).toMatchObject({ method: 'LADDER', sets: 10, reps: 3, restSec: 150 });
    expect(body.exercises?.[0].setPlan?.map((s) => s.reps)).toEqual(LADDER);
    const back = { ...ladder, ...withMethod(ladder, null) };
    expect(back.method).toBeNull();
    expect(back.rows).toEqual(Array.from({ length: 3 }, () => ({ reps: '10', weight: '45' })));
  });

  it('se resume como escalera', () => {
    const plan = LADDER.map((reps) => ({ reps, weightKg: 45 }));
    expect(exerciseSetsLine({ sets: 10, reps: 3, weightKg: 45, setPlan: plan, measure: 'REPS', method: 'LADDER' })).toBe('Escalera 3→7 × 2 · 45 kg');
  });
});
