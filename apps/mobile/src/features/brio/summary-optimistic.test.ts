import { describe, expect, it } from 'vitest';
import type { DaySummary, MealEntry } from './api';
import { addMeals, isTemp, removeMeals, removeSession, replaceMeals, tempMeal } from './summary-optimistic';

const meal = (id: string, kcal: number, p = 0): MealEntry => ({ id, loggedOn: '2026-12-01', mealType: 'LUNCH', name: id, foodId: null, servingId: null, quantityG: 100, kcal, proteinG: p, carbsG: 0, fatG: 0 }) as MealEntry;

const summary = (): DaySummary =>
  ({
    day: '2026-12-01',
    meals: [meal('a', 500, 30)],
    sessions: [{ id: 's1', kcalBurned: 400 }, { id: 's2', kcalBurned: 100 }],
    totals: { kcalIn: 500, kcalBurned: 500, kcalBurnedCounted: 250, kcalTarget: 2000, kcalRemaining: 1750, proteinG: 30, carbsG: 0, fatG: 0, weightKg: null },
  }) as unknown as DaySummary;

describe('cambios optimistas del día', () => {
  it('añadir una comida suma sus kcal y macros y baja lo que queda', () => {
    const s = addMeals(summary(), [meal('b', 300, 20)]);
    expect(s.meals.map((m) => m.id)).toEqual(['a', 'b']);
    expect(s.totals).toMatchObject({ kcalIn: 800, proteinG: 50, kcalRemaining: 1450 });
  });

  it('quitar una comida lo deshace', () => {
    const s = removeMeals(addMeals(summary(), [meal('b', 300, 20)]), ['b']);
    expect(s.totals).toMatchObject({ kcalIn: 500, proteinG: 30, kcalRemaining: 1750 });
  });

  it('cambiar lo provisional por lo real usa los valores del servidor', () => {
    const temp = tempMeal({ foodId: null, name: 'Pasta', quantityG: 200, kcal: 300, proteinG: 10, carbsG: 0, fatG: 0 }, 'LUNCH', '2026-12-01', 0);
    expect(isTemp(temp.id)).toBe(true);
    const withTemp = addMeals(summary(), [temp]);
    const s = replaceMeals(withTemp, [temp.id], [meal('real', 320, 11)]);
    expect(s.meals.map((m) => m.id)).toEqual(['a', 'real']);
    expect(s.totals.kcalIn).toBe(820);
    expect(isTemp('real')).toBe(false);
  });

  it('sin objetivo, lo que queda sigue siendo null', () => {
    const s = summary();
    s.totals.kcalTarget = null;
    s.totals.kcalRemaining = null;
    expect(addMeals(s, [meal('b', 100)]).totals.kcalRemaining).toBeNull();
  });

  it('borrar un entreno quita lo que gastó y reparte lo que cuenta en proporción', () => {
    const s = removeSession(summary(), 's1');
    expect(s.sessions.map((x) => x.id)).toEqual(['s2']);
    expect(s.totals.kcalBurned).toBe(100);
    // Contaba la mitad (250 de 500): ahora, la mitad de 100.
    expect(s.totals.kcalBurnedCounted).toBe(50);
    expect(s.totals.kcalRemaining).toBe(2000 - 500 + 50);
    // Un entreno que no existe no cambia nada.
    const same = summary();
    expect(removeSession(same, 'nope')).toBe(same);
  });
});
