import { pendingSessions, type PlanDay, type PlanWeek } from '../plan/plan.api';

export type BlockState = 'done' | 'todo' | 'missed';

/** Una pieza de la gráfica: un entreno, con lo necesario para pintar su icono. */
export interface WeekBlock {
  state: BlockState;
  code: string | null;
  kind: string | null;
  name: string;
}

/** Una columna de la gráfica: los entrenos de un día, hechos y por hacer. */
export interface WeekColumn {
  day: string;
  /** Las piezas, de abajo arriba: hechas, por hacer y sin hacer. */
  blocks: WeekBlock[];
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
  const todo = past ? 0 : pending;
  const missed = past ? pending : 0;
  const doneRefs: Pick<WeekBlock, 'code' | 'kind' | 'name'>[] = d.workouts
    ? d.workouts.map((w) => ({ code: w.code ?? null, kind: w.kind, name: w.title }))
    : (d.sessions ?? []).filter((s) => s.status === 'DONE').map((s) => ({ code: s.templateCode, kind: s.kind, name: s.title }));
  const pendingRefs = pendingSessions(d).map((s) => ({ code: s.templateCode, kind: s.kind, name: s.title }));
  const generic = { code: null, kind: d.actual?.kind ?? null, name: d.actual?.title ?? 'Entreno' };
  const blocks: WeekBlock[] = [
    ...Array.from({ length: done }, (_, i) => ({ state: 'done' as const, ...(doneRefs[i] ?? generic) })),
    ...pendingRefs.map((r) => ({ state: (past ? 'missed' : 'todo') as BlockState, ...r })),
  ];
  return { day: d.day, blocks, done, todo, missed };
}

export function weekChart(week: PlanWeek): WeekChart {
  const columns = week.days.map((d) => column(d, week.today));
  const sum = (k: 'done' | 'todo' | 'missed') => columns.reduce((a, c) => a + c[k], 0);
  return { columns, done: sum('done'), todo: sum('todo'), missed: sum('missed') };
}
