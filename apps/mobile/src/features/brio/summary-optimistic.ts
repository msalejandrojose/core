import type { DaySummary, MealEntry, MealType } from './api';
import type { RelogItem } from './relog';

/**
 * Cambios al resumen del día que se pintan al instante, antes de que conteste
 * el servidor, y se corrigen cuando llega lo real. Todo puro. El servidor sigue
 * mandando: tras cada escritura se vuelve a pedir el día en segundo plano.
 */

const round1 = (n: number) => Math.round(n * 10) / 10;

type Totals = DaySummary['totals'];

/** Las kcal que quedan: objetivo − ingeridas + gastadas que cuentan (null sin objetivo). */
function remaining(t: Totals, kcalIn: number, burnedCounted: number): number | null {
  return t.kcalTarget === null ? null : Math.round(t.kcalTarget - kcalIn + burnedCounted);
}

function withMealTotals(s: DaySummary, meals: DaySummary['meals']): DaySummary {
  const sum = (pick: (e: MealEntry) => number) => meals.reduce((t, e) => t + pick(e), 0);
  const kcalIn = Math.round(sum((e) => e.kcal));
  return {
    ...s,
    meals,
    totals: {
      ...s.totals,
      kcalIn,
      proteinG: round1(sum((e) => e.proteinG)),
      carbsG: round1(sum((e) => e.carbsG)),
      fatG: round1(sum((e) => e.fatG)),
      kcalRemaining: remaining(s.totals, kcalIn, s.totals.kcalBurnedCounted),
    },
  };
}

/** Una entrada provisional con lo que ya sabemos (el servidor la recalcula al guardarla). */
export function tempMeal(item: RelogItem, mealType: MealType, day: string, n: number): MealEntry {
  return {
    id: `tmp-${Date.now().toString(36)}-${n}`,
    loggedOn: day,
    mealType,
    name: item.name,
    foodId: item.foodId,
    servingId: null,
    quantityG: item.quantityG,
    kcal: item.kcal,
    proteinG: item.proteinG,
    carbsG: item.carbsG,
    fatG: item.fatG,
  } as MealEntry;
}

export const isTemp = (id: string) => id.startsWith('tmp-');

export function addMeals(s: DaySummary, entries: MealEntry[]): DaySummary {
  return withMealTotals(s, [...s.meals, ...entries]);
}

export function removeMeals(s: DaySummary, ids: string[]): DaySummary {
  const drop = new Set(ids);
  return withMealTotals(
    s,
    s.meals.filter((m) => !drop.has(m.id)),
  );
}

/** Cambia lo provisional por lo que devolvió el servidor, sin volver a pedir el día. */
export function replaceMeals(s: DaySummary, tempIds: string[], real: MealEntry[]): DaySummary {
  const drop = new Set(tempIds);
  return withMealTotals(s, [...s.meals.filter((m) => !drop.has(m.id)), ...real]);
}

/** Quita un entreno del día y lo que gastó (en la misma proporción que cuenta para el objetivo). */
export function removeSession(s: DaySummary, id: string): DaySummary {
  const gone = s.sessions.find((x) => x.id === id);
  if (!gone) return s;
  const burned = Math.max(0, s.totals.kcalBurned - gone.kcalBurned);
  const counted = s.totals.kcalBurned > 0 ? Math.round((s.totals.kcalBurnedCounted * burned) / s.totals.kcalBurned) : 0;
  return {
    ...s,
    sessions: s.sessions.filter((x) => x.id !== id),
    totals: { ...s.totals, kcalBurned: burned, kcalBurnedCounted: counted, kcalRemaining: remaining(s.totals, s.totals.kcalIn, counted) },
  };
}
