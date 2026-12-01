import { brioApi, type MealEntry, type MealType } from './api';
import { useBrioStore } from './brio.store';
import { logItems, type RelogItem } from './relog';
import { menuApi, type Meal, type MenuMeal } from './plan/menu.api';
import { addMeals, removeMeals, removeSession, replaceMeals, tempMeal } from './summary-optimistic';

/**
 * Escrituras con respuesta optimista: la pantalla cambia al momento y la
 * petición va detrás. Si falla, se deshace y se avisa; si sale bien, se
 * cambia lo provisional por lo real y el día se vuelve a pedir en segundo
 * plano para que mande el servidor (objetivos, totales recalculados…).
 */

/** Aplica un cambio al día que se está viendo (si es el de `day`); devuelve cómo deshacerlo. */
function patch(day: string, f: Parameters<ReturnType<typeof useBrioStore.getState>['patchSummary']>[0]): () => void {
  const s = useBrioStore.getState();
  return s.summary?.day === day ? s.patchSummary(f) : () => undefined;
}

const reconcile = () => void useBrioStore.getState().refreshDay();

/** Registra alimentos: salen en el día al instante y la petición (en serie) va detrás. */
export async function logMealsOptimistic(items: RelogItem[], mealType: MealType, day?: string): Promise<MealEntry[]> {
  const target = day ?? useBrioStore.getState().day;
  const temps = items.map((it, i) => tempMeal(it, mealType, target, i));
  const undo = patch(target, (s) => addMeals(s, temps));
  try {
    const created = await logItems(items, mealType, day);
    patch(target, (s) => replaceMeals(s, temps.map((t) => t.id), created));
    reconcile();
    return created;
  } catch (e) {
    undo();
    throw e;
  }
}

/** Borra una comida del diario: desaparece al instante. */
export async function deleteMealOptimistic(id: string, day: string): Promise<void> {
  const undo = patch(day, (s) => removeMeals(s, [id]));
  try {
    await brioApi.deleteMeal(id);
    reconcile();
  } catch (e) {
    undo();
    throw e;
  }
}

/** Deshacer un registro: quita las entradas ya creadas al instante. */
export async function undoMealsOptimistic(ids: string[], day: string): Promise<void> {
  const undo = patch(day, (s) => removeMeals(s, ids));
  try {
    for (const id of ids) await brioApi.deleteMeal(id).catch(() => undefined);
    reconcile();
  } catch (e) {
    undo();
    throw e;
  }
}

/** Borra un entreno del día: desaparece al instante. */
export async function deleteWorkoutOptimistic(id: string, day: string): Promise<void> {
  const undo = patch(day, (s) => removeSession(s, id));
  try {
    await brioApi.deleteActivity(id);
    reconcile();
  } catch (e) {
    undo();
    throw e;
  }
}

/** «Lo he comido» del menú: lo planificado sale en el día al instante y se apunta detrás. */
export async function logMenuMealOptimistic(day: string, meal: Meal, planned: MenuMeal): Promise<void> {
  const items: RelogItem[] = (planned.items ?? []).map((i) => ({
    foodId: i.foodId,
    name: i.name,
    quantityG: i.quantityG,
    kcal: i.kcal,
    proteinG: i.proteinG,
    carbsG: i.carbsG,
    fatG: i.fatG,
  }));
  const temps = items.map((it, n) => tempMeal(it, meal, day, n));
  const undo = patch(day, (s) => addMeals(s, temps));
  try {
    const { entries } = await menuApi.logMeal(day, meal);
    patch(day, (s) => replaceMeals(s, temps.map((t) => t.id), entries as MealEntry[]));
    reconcile();
  } catch (e) {
    undo();
    throw e;
  }
}
