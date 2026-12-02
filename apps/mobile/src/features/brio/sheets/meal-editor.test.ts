import { describe, expect, it } from 'vitest';
import type { MealEntry } from '../api';
import { changedQuantities, mealTotal, scaledKcal, validGrams } from './meal-editor';

const e = (id: string, foodId: string | null, quantityG: number, kcal: number) =>
  ({ id, foodId, quantityG, kcal, name: id, mealType: 'BREAKFAST' }) as unknown as MealEntry;

describe('editor de comida', () => {
  it('las kcal se escalan con la cantidad si es del catálogo', () => {
    expect(scaledKcal(e('a', 'f', 100, 200), 150)).toBe(300);
    expect(scaledKcal(e('b', null, 0, 450), 80)).toBe(450);
  });

  it('valida las cantidades', () => {
    expect(validGrams('80')).toBe(true);
    expect(validGrams('12,5')).toBe(true);
    expect(validGrams('0')).toBe(false);
    expect(validGrams('')).toBe(false);
    expect(validGrams('20000')).toBe(false);
  });

  it('solo marca como cambiadas las entradas del catálogo con otra cantidad', () => {
    const entries = [e('a', 'f', 100, 200), e('b', 'g', 50, 80), e('c', null, 0, 300)];
    expect(changedQuantities(entries, { a: '150', b: '50', c: '999' })).toEqual([{ id: 'a', quantityG: 150 }]);
    expect(changedQuantities(entries, { a: 'x' })).toEqual([]);
  });

  it('suma la comida con las cantidades nuevas', () => {
    const entries = [e('a', 'f', 100, 200), e('c', null, 0, 300)];
    expect(mealTotal(entries, {})).toBe(500);
    expect(mealTotal(entries, { a: '50' })).toBe(400);
  });
});
