import { useEffect, useState } from 'react';
import { brioApi, type Progress } from '../api';
import { planApi, type PlanDay, type PlanWeek } from '../plan/plan.api';
import { shiftMonth } from '../today/month';
import { monthWeeks } from './month-stats';

export interface MonthData {
  plan: Map<string, PlanDay>;
  progress: Progress | null;
}

/** Lo ya visto en esta sesión: al volver a un mes sale al instante y se refresca detrás. */
const CACHE = new Map<string, MonthData>();

/** Días que tiene un mes. */
const daysIn = (first: string) => Math.round((Date.parse(shiftMonth(first, 1)) - Date.parse(first)) / 86_400_000);

/**
 * Los datos de un mes: los entrenos de cada día (bajando sus semanas del plan)
 * y el progreso (calorías y peso) hasta el último día del mes.
 */
export function useMonthData(first: string) {
  const [data, setData] = useState<MonthData | null>(() => CACHE.get(first) ?? null);
  const [loading, setLoading] = useState(!CACHE.has(first));
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    const cached = CACHE.get(first) ?? null;
    setData(cached);
    setLoading(!cached);
    setError(false);
    const last = new Date(Date.parse(shiftMonth(first, 1)) - 86_400_000).toISOString().slice(0, 10);
    Promise.all([
      Promise.all(monthWeeks(first).map((w) => planApi.week(w.from).catch((): PlanWeek | null => null))),
      brioApi.getProgressUntil(daysIn(first), last).catch(() => null),
    ])
      .then(([weeks, progress]) => {
        if (!alive) return;
        const plan = new Map<string, PlanDay>();
        for (const w of weeks) for (const d of w?.days ?? []) plan.set(d.day, d);
        // Si no llegó ninguna semana, es un error de verdad (no un mes vacío).
        if (!plan.size) {
          setError(true);
          return;
        }
        const next = { plan, progress: progress as Progress | null };
        CACHE.set(first, next);
        setData(next);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [first]);

  return { data, loading, error };
}
