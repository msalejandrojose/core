import type { Progress } from '../api';
import type { PlanDay, PlanWorkout } from '../plan/plan.api';
import { shiftDay } from '../plan/plan-labels';
import { isoWeek, mondayOf } from '../progress/stats';
import { monthStart, shiftMonth } from '../today/month';

/**
 * Estadísticas de un mes: las semanas con sus días (para los checks), lo que
 * entrenaste, km, calorías y peso. Todo puro; los datos vienen de las semanas
 * del plan (entrenos de cada día) y del progreso (calorías y peso).
 */

export interface WeekRow {
  /** Lunes de la semana. */
  from: string;
  isoWeek: number;
  /** Los siete días; `inMonth` es false en los de los meses vecinos. */
  days: { day: string; inMonth: boolean }[];
}

/** Las semanas (lunes a domingo) que tocan un mes, de la primera a la última. */
export function monthWeeks(first: string): WeekRow[] {
  const next = shiftMonth(first, 1);
  const rows: WeekRow[] = [];
  for (let from = mondayOf(first); from < next; from = shiftDay(from, 7)) {
    rows.push({
      from,
      isoWeek: isoWeek(from),
      days: Array.from({ length: 7 }, (_, i) => {
        const day = shiftDay(from, i);
        return { day, inMonth: day >= first && day < next };
      }),
    });
  }
  return rows;
}

export interface SportTotal {
  /** Nombre del tipo («Fútbol 7», «Gimnasio»). */
  name: string;
  count: number;
  minutes: number;
  km: number;
}

export interface MonthStats {
  workouts: number;
  minutes: number;
  km: number;
  /** Días del mes con al menos un entreno. */
  trainedDays: number;
  kcalBurned: number;
  /** Media de kcal ingeridas en los días con comidas apuntadas; null si no hay. */
  avgKcalIn: number | null;
  daysLogged: number;
  weightStart: number | null;
  weightEnd: number | null;
  weightDelta: number | null;
  /** Lo que más hiciste, de más a menos veces. */
  sports: SportTotal[];
  /** La semana con más entrenos (número ISO), si hubo alguno. */
  bestWeek: { isoWeek: number; workouts: number } | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Entrenos de un día: el listado nuevo o, con una API antigua, el que cumple el plan. */
export function workoutsOf(d: PlanDay): PlanWorkout[] {
  return d.workouts ?? (d.actual ? [d.actual as PlanWorkout] : []);
}

export function monthStats(first: string, plan: Map<string, PlanDay>, progress: Progress | null): MonthStats {
  const next = shiftMonth(first, 1);
  const days = [...plan.values()].filter((d) => d.day >= first && d.day < next);

  const all = days.flatMap((d) => workoutsOf(d).map((w) => ({ w, day: d.day })));
  const bySport = new Map<string, SportTotal>();
  for (const { w } of all) {
    const t = bySport.get(w.title) ?? { name: w.title, count: 0, minutes: 0, km: 0 };
    t.count += 1;
    t.minutes += w.durationSec / 60;
    t.km += (w.distanceM ?? 0) / 1000;
    bySport.set(w.title, t);
  }

  const perWeek = new Map<string, number>();
  for (const { day } of all) perWeek.set(mondayOf(day), (perWeek.get(mondayOf(day)) ?? 0) + 1);
  const best = [...perWeek.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];

  const logs = (progress?.days ?? []).filter((d) => d.day >= first && d.day < next);
  const logged = logs.filter((d) => d.mealsLogged > 0);
  const weights = (progress?.weights ?? []).filter((w) => w.day >= first && w.day < next);

  const weightStart = weights.length ? weights[0].weightKg : null;
  const weightEnd = weights.length ? weights[weights.length - 1].weightKg : null;

  return {
    workouts: all.length,
    minutes: Math.round(all.reduce((s, { w }) => s + w.durationSec / 60, 0)),
    km: round1(all.reduce((s, { w }) => s + (w.distanceM ?? 0) / 1000, 0)),
    trainedDays: new Set(all.map((x) => x.day)).size,
    kcalBurned: Math.round(logs.reduce((s, d) => s + d.kcalBurned, 0)),
    avgKcalIn: logged.length ? Math.round(logged.reduce((s, d) => s + d.kcalIn, 0) / logged.length) : null,
    daysLogged: logged.length,
    weightStart,
    weightEnd,
    weightDelta: weightStart !== null && weightEnd !== null && weights.length > 1 ? round1(weightEnd - weightStart) : null,
    sports: [...bySport.values()]
      .map((s) => ({ ...s, minutes: Math.round(s.minutes), km: round1(s.km) }))
      .sort((a, b) => b.count - a.count || b.minutes - a.minutes),
    bestWeek: best ? { isoWeek: isoWeek(best[0]), workouts: best[1] } : null,
  };
}

/** Lo que se cuenta en la fila de una semana: «3 entrenos · 2 h 5 min». */
export function weekSummary(row: WeekRow, plan: Map<string, PlanDay>): { workouts: number; minutes: number } {
  const w = row.days.filter((d) => d.inMonth).flatMap((d) => (plan.get(d.day) ? workoutsOf(plan.get(d.day)!) : []));
  return { workouts: w.length, minutes: Math.round(w.reduce((s, x) => s + x.durationSec / 60, 0)) };
}

/** Meses que se pueden mirar hacia atrás desde el actual (los chips de arriba). */
export function monthsBack(today: string, n: number): string[] {
  const out: string[] = [];
  let m = monthStart(today);
  for (let i = 0; i < n; i += 1) {
    out.push(m);
    m = shiftMonth(m, -1);
  }
  return out;
}
