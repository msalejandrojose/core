import type { MealEntry } from '../api';

/** Gramos que se pueden poner a un alimento. */
export const MIN_GRAMS = 1;
export const MAX_GRAMS = 10000;
/** Lo que suman y restan los botones − y +. */
export const GRAM_STEP = 10;

export const toNumber = (v: string) => Number(v.replace(',', '.'));

/** ¿Es una cantidad válida? */
export const validGrams = (v: string) => {
  const g = toNumber(v);
  return Number.isFinite(g) && g >= MIN_GRAMS && g <= MAX_GRAMS;
};

/** kcal de una entrada con otra cantidad: las del catálogo se escalan; las rápidas se quedan como están. */
export function scaledKcal(entry: Pick<MealEntry, 'foodId' | 'quantityG' | 'kcal'>, grams: number): number {
  if (!entry.foodId || !(entry.quantityG > 0)) return entry.kcal;
  return (entry.kcal * grams) / entry.quantityG;
}

/** Las entradas del catálogo cuya cantidad ha cambiado (id → gramos nuevos). */
export function changedQuantities(entries: MealEntry[], edited: Record<string, string>): { id: string; quantityG: number }[] {
  const out: { id: string; quantityG: number }[] = [];
  for (const e of entries) {
    if (!e.foodId) continue;
    const raw = edited[e.id];
    if (raw === undefined || !validGrams(raw)) continue;
    const g = toNumber(raw);
    if (Math.round(g) !== Math.round(e.quantityG)) out.push({ id: e.id, quantityG: g });
  }
  return out;
}

/** Suma las kcal de la comida con las cantidades que se están poniendo. */
export function mealTotal(entries: MealEntry[], edited: Record<string, string>): number {
  return entries.reduce((sum, e) => {
    const raw = edited[e.id];
    return sum + (raw !== undefined && validGrams(raw) ? scaledKcal(e, toNumber(raw)) : e.kcal);
  }, 0);
}
