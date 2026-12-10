import { pendingSessions, type PlannedSession, type PlanWeek } from '../plan/plan.api';
import type { Routine } from '../routines/routines.api';

export type TodayPick =
  | { kind: 'planned'; session: PlannedSession; routine: Routine | null }
  | { kind: 'suggested'; routine: Routine }
  | null;

const routineIdOf = (s: PlannedSession) => (typeof s.structure?.routineId === 'string' ? s.structure.routineId : null);

/**
 * Lo que toca hoy, para la tarjeta grande de Entrenos: la sesión planificada
 * de hoy que siga pendiente (con su rutina, si tiene) o, sin plan, la rutina
 * de gimnasio que hace más tiempo que no haces (las nunca hechas, primero).
 */
export function pickToday(week: PlanWeek | null, routines: Routine[] | null): TodayPick {
  const today = week?.days.find((d) => d.day === week.today) ?? null;
  const session = pendingSessions(today)[0];
  if (session) {
    const id = routineIdOf(session);
    return { kind: 'planned', session, routine: (id && routines?.find((r) => r.id === id)) || null };
  }
  const gym = (routines ?? []).filter((r) => r.kind === 'STRENGTH');
  if (!gym.length) return null;
  const oldest = [...gym].sort((a, b) => (a.lastDoneAt ?? '').localeCompare(b.lastDoneAt ?? ''))[0];
  return { kind: 'suggested', routine: oldest };
}

/** «la hiciste hace 6 días» (o, corto, «Hace 6 días»), «hoy», «ayer», «nunca». */
export function lastDoneLabel(iso: string | null, now = new Date(), short = false): string {
  const days = iso ? Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000) : null;
  if (short) {
    if (days === null) return 'Sin estrenar';
    return days <= 0 ? 'Hoy' : days === 1 ? 'Ayer' : `Hace ${days} días`;
  }
  if (days === null) return 'aún no la has hecho';
  if (days <= 0) return 'la hiciste hoy';
  if (days === 1) return 'la hiciste ayer';
  return `la hiciste hace ${days} días`;
}

/** Rutinas para la lista corta: las más usadas últimamente primero. */
export function recentRoutines(routines: Routine[], limit = 4): Routine[] {
  return [...routines].sort((a, b) => (b.lastDoneAt ?? '').localeCompare(a.lastDoneAt ?? '') || b.timesDone - a.timesDone).slice(0, limit);
}
