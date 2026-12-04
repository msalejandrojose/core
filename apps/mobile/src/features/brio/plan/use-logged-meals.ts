import { useCallback, useEffect, useState } from 'react';
import { brioApi, type DaySummary } from '../api';
import { useBrioStore } from '../brio.store';

/**
 * Lo que ya está apuntado en el diario de un día (comidas, totales y macros),
 * el mismo `GET /brio/day` que Hoy. Se recarga a la vez que Hoy cuando cambia
 * algo del diario, aunque se haya apuntado desde otra pantalla.
 */
export function useLoggedMeals(day: string | null) {
  const [summary, setSummary] = useState<DaySummary | null>(null);
  const [tick, setTick] = useState(0);
  const version = useBrioStore((s) => s.version);
  useEffect(() => {
    if (!day) return;
    let alive = true;
    brioApi
      .getDay(day)
      .then((s) => alive && setSummary(s))
      .catch(() => alive && setSummary(null));
    return () => {
      alive = false;
    };
  }, [day, tick, version]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  // Solo vale la respuesta del día que se pide (al cambiar de día, la anterior no).
  const current = summary && summary.day === day ? summary : null;
  return {
    summary: current,
    meals: current?.meals ?? [],
    /** Lo que quedan por comer según el diario: el mismo número que enseña la home. */
    remaining: current?.totals.kcalRemaining ?? null,
    reload,
  };
}
