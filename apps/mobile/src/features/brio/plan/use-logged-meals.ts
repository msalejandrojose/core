import { useCallback, useEffect, useState } from 'react';
import { brioApi, type DaySummary } from '../api';

/** Lo que ya está apuntado en el diario de un día, para marcarlo en el menú. */
export function useLoggedMeals(day: string | null) {
  const [meals, setMeals] = useState<DaySummary['meals']>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!day) return;
    let alive = true;
    brioApi
      .getDay(day)
      .then((s) => alive && setMeals(s.meals))
      .catch(() => alive && setMeals([]));
    return () => {
      alive = false;
    };
  }, [day, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { meals, reload };
}
