import { useCallback, useEffect, useState } from 'react';
import { menuApi, type MenuMeal } from './menu.api';
import { isPlanned } from './plan-meal';

/**
 * Lo que la persona ha puesto en el menú de un día (solo lo elegido a mano, no
 * los platos que propone Brío), para enseñarlo también en «Tu día».
 */
export function useDayMenu(day: string) {
  const [meals, setMeals] = useState<MenuMeal[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    menuApi
      .week(day)
      .then((w) => alive && setMeals(w.days?.find((d) => d.day === day)?.meals.filter(isPlanned) ?? []))
      .catch(() => alive && setMeals([]));
    return () => {
      alive = false;
    };
  }, [day, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { meals, reload };
}
