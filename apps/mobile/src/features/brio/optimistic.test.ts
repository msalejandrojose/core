import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/api/client', () => ({ apiClient: {} }));
import { brioApi, type DaySummary, type MealEntry } from './api';
import { useBrioStore } from './brio.store';
import { deleteMealOptimistic, deleteWorkoutOptimistic, logMealsOptimistic } from './optimistic';

const entry = (id: string, kcal: number): MealEntry => ({ id, loggedOn: '2026-12-01', mealType: 'LUNCH', name: id, foodId: null, servingId: null, quantityG: 100, kcal, proteinG: 0, carbsG: 0, fatG: 0 }) as MealEntry;
const base = (): DaySummary =>
  ({
    day: '2026-12-01',
    meals: [entry('a', 500)],
    sessions: [{ id: 's1', kcalBurned: 300 }],
    totals: { kcalIn: 500, kcalBurned: 300, kcalBurnedCounted: 300, kcalTarget: 2000, kcalRemaining: 1800, proteinG: 0, carbsG: 0, fatG: 0, weightKg: null },
  }) as unknown as DaySummary;

const item = { foodId: null, name: 'Pasta', quantityG: 200, kcal: 300, proteinG: 0, carbsG: 0, fatG: 0 };
const refresh = vi.fn();

beforeEach(() => {
  refresh.mockReset();
  useBrioStore.setState({ day: '2026-12-01', summary: base(), refreshDay: refresh } as never);
  vi.restoreAllMocks();
});

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
};

describe('escrituras optimistas', () => {
  it('la comida sale en el día antes de que conteste el servidor y luego se cambia por la real', async () => {
    const d = deferred<MealEntry>();
    vi.spyOn(brioApi, 'logMeal').mockReturnValue(d.promise as never);
    const p = logMealsOptimistic([item], 'LUNCH');
    // Antes de la respuesta, ya está.
    expect(useBrioStore.getState().summary!.meals).toHaveLength(2);
    expect(useBrioStore.getState().summary!.totals.kcalIn).toBe(800);
    d.resolve(entry('real', 310));
    await p;
    const s = useBrioStore.getState().summary!;
    expect(s.meals.map((m) => m.id)).toEqual(['a', 'real']);
    expect(s.totals.kcalIn).toBe(810);
    // El día se vuelve a pedir en segundo plano para que mande el servidor.
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('si el servidor falla, la comida desaparece y el error llega a quien llamó', async () => {
    vi.spyOn(brioApi, 'logMeal').mockRejectedValue(new Error('x'));
    vi.spyOn(brioApi, 'deleteMeal').mockResolvedValue(undefined as never);
    await expect(logMealsOptimistic([item], 'LUNCH')).rejects.toThrow('x');
    expect(useBrioStore.getState().summary!.meals.map((m) => m.id)).toEqual(['a']);
    expect(useBrioStore.getState().summary!.totals.kcalIn).toBe(500);
  });

  it('un día que no es el que se ve no toca la pantalla', async () => {
    vi.spyOn(brioApi, 'logMeal').mockResolvedValue(entry('real', 300) as never);
    await logMealsOptimistic([item], 'LUNCH', '2026-11-20');
    expect(useBrioStore.getState().summary!.meals).toHaveLength(1);
  });

  it('borrar una comida: desaparece al momento y vuelve si falla', async () => {
    const d = deferred<void>();
    vi.spyOn(brioApi, 'deleteMeal').mockReturnValue(d.promise as never);
    const p = deleteMealOptimistic('a', '2026-12-01');
    expect(useBrioStore.getState().summary!.meals).toHaveLength(0);
    d.reject(new Error('no'));
    await expect(p).rejects.toThrow('no');
    expect(useBrioStore.getState().summary!.meals.map((m) => m.id)).toEqual(['a']);
  });

  it('borrar un entreno: desaparece al momento y se confirma con una petición del día', async () => {
    vi.spyOn(brioApi, 'deleteActivity').mockResolvedValue(undefined as never);
    const p = deleteWorkoutOptimistic('s1', '2026-12-01');
    expect(useBrioStore.getState().summary!.sessions).toHaveLength(0);
    await p;
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('si mientras tanto llegó otra cosa al resumen, deshacer pide el día en vez de pisarlo', async () => {
    const d = deferred<void>();
    vi.spyOn(brioApi, 'deleteMeal').mockReturnValue(d.promise as never);
    const p = deleteMealOptimistic('a', '2026-12-01');
    // Otra actualización del resumen (p. ej. un refresco) entra antes del fallo.
    useBrioStore.setState({ summary: { ...base(), meals: [] } } as never);
    d.reject(new Error('no'));
    await expect(p).rejects.toThrow();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
