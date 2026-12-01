import { describe, expect, it } from 'vitest';
import { emptyWorkout, tidyWeights, type LiveExercise } from './live-workout';

const ex = (weights: string[]): LiveExercise => ({
  exerciseId: 'a',
  name: 'A',
  bodyweight: false,
  measure: 'REPS',
  muscles: '',
  restSec: 90,
  group: null,
  previous: null,
  sets: weights.map((weight) => ({ weight, reps: '10', distance: '', time: '', cal: '', done: false })),
});

describe('pesos con demasiados decimales', () => {
  it('se quedan en dos como mucho; lo que ya está bien no cambia', () => {
    const w = { ...emptyWorkout('t', 0), exercises: [ex(['15,909090909', '15.909090909', '20', '102,5', '', '7,25'])] };
    const t = tidyWeights(w);
    expect(t.exercises[0].sets.map((s) => s.weight)).toEqual(['15,91', '15,91', '20', '102,5', '', '7,25']);
    // Idempotente: el mismo objeto si no hay nada que cambiar.
    expect(tidyWeights(t)).toBe(t);
  });
});
