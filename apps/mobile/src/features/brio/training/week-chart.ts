import { pendingSessions, type PlanDay, type PlanWeek } from '../plan/plan.api';

/** Una columna de la gráfica: los entrenos de un día, hechos y por hacer. */
export interface WeekColumn {
  day: string;
  done: number;
  /** Planificados que aún se pueden hacer (hoy o más adelante). */
  todo: number;
  /** Planificados de días pasados que no se hicieron. */
  missed: number;
}

export interface WeekChart {
  columns: WeekColumn[];
  done: number;
  todo: number;
  missed: number;
}

function column(d: PlanDay, today: string): WeekColumn {
  // Hechos: todo lo registrado ese día (cumpla el plan o no); si la API no lo manda, lo cumplido.
  const sessionsDone = (d.sessions ?? []).filter((s) => s.status === 'DONE').length;
  const done = d.workouts ? d.workouts.length : Math.max(sessionsDone, d.status === 'DONE' ? 1 : 0);
  const pending = pendingSessions(d).length;
  const past = d.day < today;
  // Un entreno hecho que no era del plan no «quita» una sesión pendiente.
  return { day: d.day, done, todo: past ? 0 : pending, missed: past ? pending : 0 };
}

export function weekChart(week: PlanWeek): WeekChart {
  const columns = week.days.map((d) => column(d, week.today));
  const sum = (k: 'done' | 'todo' | 'missed') => columns.reduce((a, c) => a + c[k], 0);
  return { columns, done: sum('done'), todo: sum('todo'), missed: sum('missed') };
}
