import { useCallback, useEffect, useState } from 'react';
import { call } from '../api';
import { useBrioStore } from '../brio.store';

/** Contrato de `/brio/plan/*`. Tipos a mano, como el resto de la capa de API. */

export type PlanLoad = 'REST' | 'LOW' | 'MEDIUM' | 'HIGH';
export type DayStatus = 'DONE' | 'TODAY' | 'PLANNED' | 'MISSED' | 'SKIPPED' | 'REST' | 'FREE';

export interface PlanTemplate {
  code: string;
  title: string;
  short: string;
  kind: string;
  load: PlanLoad;
  durationMin: number | null;
  distanceM: number | null;
  structure: Record<string, unknown> | null;
}

export interface PlannedSession {
  id: string;
  day: string;
  kind: string;
  templateCode: string | null;
  title: string;
  load: PlanLoad;
  startTime: string | null;
  plannedDurationMin: number | null;
  plannedDistanceM: number | null;
  targetPaceSecPerKm: number | null;
  structure: Record<string, unknown> | null;
  notes: string | null;
  completedAt: string | null;
  completedSessionId: string | null;
  actualNotes: string | null;
  skipped: boolean;
}

/** Una sesión del día con su estado: un día puede tener varias (API nueva). */
export interface PlanSession extends PlannedSession {
  status: DayStatus;
  actual: { id: string; kind: string; title: string; durationSec: number; distanceM: number | null } | null;
  autoCompleted: boolean;
}

export interface PlanDay {
  day: string;
  /** La sesión principal del día: la primera pendiente o, si están todas hechas, la primera. */
  planned: PlannedSession | null;
  /** Todas las sesiones del día, en orden (puede faltar con una API antigua). */
  sessions?: PlanSession[];
  status: DayStatus;
  actual: { id: string; kind: string; title: string; durationSec: number; distanceM: number | null } | null;
  autoCompleted: boolean;
  /** Todos los entrenos registrados ese día, cumplan o no el plan (API nueva; puede faltar). */
  workouts?: PlanWorkout[];
}

export interface PlanWorkout {
  id: string;
  kind: string;
  /** Código del tipo (`football_7`, `padel`…), para su icono. */
  code?: string | null;
  title: string;
  durationSec: number;
  distanceM: number | null;
}

export interface DayDiet {
  day: string;
  load: PlanLoad;
  kcalTarget: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** kcal de entreno ya hechas ese día que suman al objetivo (como en Hoy). */
  exerciseKcal?: number;
}

export interface PlanGoal {
  id: string;
  name: string;
  raceDate: string | null;
  raceDistanceM: number | null;
  targetTimeSec: number | null;
  notes: string | null;
  daysToRace: number | null;
  weeksToRace: number | null;
}

export interface PlanWeek {
  from: string;
  to: string;
  isoWeek: number;
  today: string;
  days: PlanDay[];
  summary: { planned: number; done: number; missed: number; plannedMinutes: number };
  plan: PlanGoal | null;
  diet: DayDiet[] | null;
  baseKcal: number | null;
}

export interface SetDayBody {
  templateCode?: string;
  kind?: string;
  title?: string;
  load?: PlanLoad;
  startTime?: string | null;
  plannedDurationMin?: number | null;
  plannedDistanceM?: number | null;
  targetPaceSecPerKm?: number | null;
  structure?: Record<string, unknown> | null;
  notes?: string | null;
}

/** Actividad fija de la semana tipo (TASK-429). `weekday`: 1 = lunes … 7 = domingo. */
export interface WeekSlot {
  weekday: number;
  templateCode: string;
  title: string | null;
  startTime: string | null;
  durationMin: number | null;
  routineId: string | null;
}

/** «Lo que más repites»: rutina o sesión tipo que más planifica o hace la persona. */
export interface PlanFavorite {
  key: string;
  routineId: string | null;
  templateCode: string | null;
  title: string;
  kind: string;
  load: PlanLoad;
  durationMin: number | null;
  distanceM: number | null;
  times: number;
  lastDay: string | null;
}

export const planApi = {
  favorites: () => call<PlanFavorite[]>('GET', '/brio/plan/favorites'),
  week: (day?: string) =>
    call<PlanWeek>('GET', '/brio/plan/week', { params: { query: day ? { day } : {} } }),
  templates: () => call<PlanTemplate[]>('GET', '/brio/plan/templates'),
  saveGoal: (body: { name: string; raceDate?: string | null; raceDistanceM?: number | null; targetTimeSec?: number | null }) =>
    call<PlanGoal>('PUT', '/brio/plan', { body }),
  archiveGoal: () => call<void>('DELETE', '/brio/plan'),
  setDay: (day: string, body: SetDayBody) => call<PlannedSession>('PUT', `/brio/plan/days/${day}`, { body }),
  clearDay: (day: string) => call<void>('DELETE', `/brio/plan/days/${day}`),
  /** Otra sesión el mismo día (no sustituye a las que ya hay). */
  addSession: (day: string, body: SetDayBody) => call<PlannedSession>('POST', `/brio/plan/days/${day}/sessions`, { body }),
  updateSession: (id: string, body: SetDayBody) => call<PlannedSession>('PUT', `/brio/plan/sessions/${id}`, { body }),
  removeSession: (id: string) => call<void>('DELETE', `/brio/plan/sessions/${id}`),
  completeSession: (id: string, body: { done: boolean; skipped?: boolean; sessionId?: string | null; actualNotes?: string | null }) =>
    call<PlannedSession>('PUT', `/brio/plan/sessions/${id}/completion`, { body }),
  complete: (day: string, body: { done: boolean; skipped?: boolean; sessionId?: string | null; actualNotes?: string | null }) =>
    call<PlannedSession>('PUT', `/brio/plan/days/${day}/completion`, { body }),
  weekTemplate: () => call<WeekSlot[]>('GET', '/brio/plan/week-template'),
  saveWeekTemplate: (slots: WeekSlot[]) => call<WeekSlot[]>('PUT', '/brio/plan/week-template', { body: { slots } }),
  fill: (day: string, mode: 'TEMPLATE' | 'COPY_PREVIOUS', replace = false) =>
    call<{ written: number }>('POST', '/brio/plan/week/fill', { body: { day, mode, replace } }),
};

/** La semana de `day` (o la actual), con recarga manual tras cada cambio. */
export function usePlanWeekData(day?: string) {
  const [data, setData] = useState<PlanWeek | null>(null);
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  // Se recarga también cuando cambia algo del diario en otra pantalla.
  const version = useBrioStore((s) => s.version);
  useEffect(() => {
    let alive = true;
    setError(false);
    planApi
      .week(day)
      .then((w) => alive && setData(w))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [day, tick, version]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, reload };
}

/** Estados en los que una sesión sigue pendiente de hacer. */
const PENDING_STATUS: DayStatus[] = ['TODAY', 'PLANNED', 'MISSED'];

/**
 * Las sesiones pendientes del día (no descanso, ni hechas ni saltadas), en
 * orden. Con una API antigua sin `sessions`, la sesión principal si sigue pendiente.
 */
export function pendingSessions(day: PlanDay | null): PlannedSession[] {
  if (!day) return [];
  if (day.sessions) return day.sessions.filter((s) => s.load !== 'REST' && PENDING_STATUS.includes(s.status));
  return day.planned && day.planned.load !== 'REST' && PENDING_STATUS.includes(day.status) ? [day.planned] : [];
}
