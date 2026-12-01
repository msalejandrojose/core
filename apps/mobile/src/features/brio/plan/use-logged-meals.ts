import { useCallback, useEffect, useState } from 'react';
import { brioApi, type DaySummary } from '../api';

/** Lo que ya está apuntado en el diario de un día, para marcarlo en el menú. */
export function useLoggedMeals(day: string | null) {
  const [meals, setMeals] = useState<DaySummary['meals']>([]);
  /** Lo que quedan por comer según el diario: el mismo número que enseña la home. */
  const [remaining, setRemaining] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!day) return;
    let alive = true;
    brioApi
      .getDay(day)
      .then((s) => {
        if (!alive) return;
        setMeals(s.meals);
        setRemaining(s.totals.kcalRemaining ?? null);
      })
      .catch(() => {
        if (!alive) return;
        setMeals([]);
        setRemaining(null);
      });
    return () => {
      alive = false;
    };
  }, [day, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { meals, remaining, reload };
}
