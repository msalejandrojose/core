import { describe, expect, it } from 'vitest';
import type { DraftExercise } from '../sheets/workout-draft';
import { setsSummary } from './sets-summary';

const ex = (sets: [string, string, boolean?][], bodyweight = false): DraftExercise => ({
  exerciseId: 'e',
  name: 'Press banca',
  bodyweight,
  rest: '',
  sets: sets.map(([weight, reps, warmup]) => ({ weight, reps, rir: '', warmup: !!warmup })),
});

describe('setsSummary', () => {
  it('series iguales: «4 × 8 · 60 kg»', () => {
    expect(
      setsSummary(
        ex([
          ['60', '8'],
          ['60', '8'],
          ['60', '8'],
          ['60', '8'],
        ]),
      ),
    ).toBe('4 × 8 · 60 kg');
  });
  it('series distintas: cada una', () => {
    expect(
      setsSummary(
        ex([
          ['60', '8'],
          ['60', '6'],
          ['55', '8'],
        ]),
      ),
    ).toBe('60×8 · 60×6 · 55×8');
  });
  it('cuenta aparte el calentamiento', () => {
    expect(
      setsSummary(
        ex([
          ['40', '10', true],
          ['60', '8'],
          ['60', '8'],
        ]),
      ),
    ).toBe('2 × 8 · 60 kg (+1 de calentamiento)');
  });
  it('peso corporal', () => {
    expect(
      setsSummary(
        ex(
          [
            ['0', '12'],
            ['0', '10'],
          ],
          true,
        ),
      ),
    ).toBe('12 · 10 reps');
    expect(
      setsSummary(
        ex(
          [
            ['0', '12'],
            ['0', '12'],
          ],
          true,
        ),
      ),
    ).toBe('2 × 12');
  });
});
