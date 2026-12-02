import { useEffect, useMemo, useState } from 'react';
import { IonModal } from '@ionic/react';
import { brioApi, isApiError, type MealType } from '../api';
import { formatKcal, mealLabel } from '../format';
import { tapSuccess } from '../haptics';
import { useBrioStore } from '../brio.store';
import { useHabitsStore } from '../habits.store';
import { deleteMealOptimistic } from '../optimistic';
import { useRegisterStore } from '../register.store';
import { FloatingSave, Icon, SheetBar } from '../ui/kit';
import { PATHS } from '../ui/paths';
import { toast } from '@/lib/toast';
import { GRAM_STEP, MAX_GRAMS, MIN_GRAMS, changedQuantities, mealTotal, scaledKcal, toNumber, validGrams } from './meal-editor';
import './sheets.css';

/**
 * Editar una comida entera (desayuno, comida…): cambiar la cantidad de cada
 * alimento, quitar los que sobran y añadir otros. Lee el día de la pantalla,
 * así que lo que se añade o se quita aparece aquí al instante.
 */
export function MealEditorSheet({ meal, onClose }: { meal: MealType | null; onClose: () => void }) {
  const day = useBrioStore((s) => s.day);
  const summary = useBrioStore((s) => s.summary);
  const refreshDay = useBrioStore((s) => s.refreshDay);
  const invalidateHabits = useHabitsStore((s) => s.invalidate);
  const openRegister = useRegisterStore((s) => s.open);
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const entries = useMemo(() => (meal ? (summary?.meals ?? []).filter((e) => e.mealType === meal) : []), [summary, meal]);

  useEffect(() => {
    if (meal) setEdited({});
  }, [meal]);

  const changes = changedQuantities(entries, edited);
  const invalid = entries.some((e) => e.foodId && edited[e.id] !== undefined && !validGrams(edited[e.id]));
  const total = mealTotal(entries, edited);

  const step = (id: string, current: number, delta: number) =>
    setEdited((m) => {
      const base = m[id] !== undefined && validGrams(m[id]) ? toNumber(m[id]) : current;
      return { ...m, [id]: String(Math.min(MAX_GRAMS, Math.max(MIN_GRAMS, Math.round(base + delta)))) };
    });

  async function remove(id: string) {
    try {
      await deleteMealOptimistic(id, day);
      invalidateHabits();
    } catch {
      toast.error('No se pudo quitar');
    }
  }

  async function save() {
    if (!meal || invalid) return;
    setSaving(true);
    try {
      for (const c of changes) await brioApi.updateMeal(c.id, { mealType: meal, quantityG: c.quantityG });
      await refreshDay();
      invalidateHabits();
      void tapSuccess();
      if (changes.length) toast.success('Cambios guardados');
      onClose();
    } catch (e) {
      toast.error('No se pudo guardar', isApiError(e) ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <IonModal isOpen={meal !== null} onDidDismiss={onClose} className="brio-sheet-auto" initialBreakpoint={1} breakpoints={[0, 1]} handle>
      <div className="rk-sheet">
        <SheetBar title={meal ? `Editar ${mealLabel(meal).toLowerCase()}` : 'Editar'} onCancel={onClose} />
        {entries.length ? (
          <ul className="rk-list mealeditor__list">
            {entries.map((e) => {
              const raw = edited[e.id];
              const grams = raw !== undefined ? raw : String(Math.round(e.quantityG));
              const ok = raw === undefined || validGrams(raw);
              const kcal = e.foodId && ok ? scaledKcal(e, toNumber(grams)) : e.kcal;
              return (
                <li key={e.id} className="mealeditor__row">
                  <span className="rk-row__main">
                    <span className="rk-row__title">{e.name}</span>
                    <span className="rk-row__sub">{formatKcal(kcal)} kcal</span>
                  </span>
                  {e.foodId ? (
                    <span className="mealeditor__qty">
                      <button
                        type="button"
                        className="weight__step weight__step--small"
                        aria-label={`Menos ${e.name}`}
                        onClick={() => step(e.id, e.quantityG, -GRAM_STEP)}
                      >
                        −
                      </button>
                      <label className={`workout__num${ok ? '' : ' is-invalid'}`}>
                        <span className="rk-visually-hidden">Gramos de {e.name}</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={grams}
                          onChange={(ev) => setEdited((m) => ({ ...m, [e.id]: ev.target.value.replace(/[^\d.,]/g, '') }))}
                        />
                      </label>
                      <span className="workout__unit">g</span>
                      <button
                        type="button"
                        className="weight__step weight__step--small"
                        aria-label={`Más ${e.name}`}
                        onClick={() => step(e.id, e.quantityG, GRAM_STEP)}
                      >
                        +
                      </button>
                    </span>
                  ) : null}
                  <button type="button" className="mealeditor__remove" aria-label={`Quitar ${e.name}`} onClick={() => void remove(e.id)}>
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        ) : meal ? (
          <p className="rk-note">No queda nada en {mealLabel(meal).toLowerCase()}. Añade algo con el botón de abajo.</p>
        ) : null}

        {meal ? (
          <>
            <button type="button" className="weight__fat-add" onClick={() => openRegister('meal', meal)}>
              <Icon d={PATHS.plus} size={16} stroke={2.4} /> Añadir alimento
            </button>
            <div className="mealeditor__total">
              <span>Total</span>
              <strong>{formatKcal(total)} kcal</strong>
            </div>
          </>
        ) : null}
        {meal ? <FloatingSave label={changes.length ? 'Guardar cambios' : 'Listo'} disabled={invalid} busy={saving} onClick={() => void save()} /> : null}
      </div>
    </IonModal>
  );
}
