import type { Task } from './data';
import { daysUntil } from './format';

export interface Partner {
  id: string;
  firstName: string | null;
  email: string;
}

/** 'all', o la cuenta de uno de los dos. */
export type TaskFilter = 'all' | (string & {});

/** Las primeras que se enseñan; el resto, detrás de «Ver más». */
export const FIRST = 3;

export const byDue = (a: Task, b: Task) =>
  (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');

/** Cómo se llama a cada uno en los botones: «Tú» o su nombre. */
export function partnerName(p: Partner, me: string | undefined): string {
  if (p.id === me) return 'Tú';
  return p.firstName?.trim() || p.email.split('@')[0];
}

/** Lo que queda por hacer de los dos, por fecha. */
export const pendingOf = (tasks: Task[]): Task[] =>
  tasks
    .filter((t) => t.responsible === 'COUPLE' && t.status !== 'DONE')
    .sort(byDue);

/** Las de una persona, o todas. */
export const filterTasks = (tasks: Task[], who: TaskFilter): Task[] =>
  who === 'all' ? tasks : tasks.filter((t) => t.assignee?.id === who);

/** Con algo a tu nombre, se empieza por lo tuyo. */
export const initialFilter = (
  pending: Task[],
  me: string | undefined,
): TaskFilter =>
  me && pending.some((t) => t.assignee?.id === me) ? me : 'all';

/** Lo que enseña Inicio: lo tuyo y lo que está sin repartir. */
export const forMe = (pending: Task[], me: string | undefined): Task[] =>
  pending.filter((t) => !t.assignee || t.assignee.id === me);

/** «Ver 9 más (2 corren prisa)»: vencidas o de los próximos 7 días. */
export function moreLabel(rest: Task[]): string {
  const soon = rest.filter((t) => t.dueDate && daysUntil(t.dueDate) <= 7);
  const urgent =
    soon.length === 0
      ? ''
      : soon.length === 1
        ? ' (1 corre prisa)'
        : ` (${soon.length} corren prisa)`;
  return `Ver ${rest.length} más${urgent}`;
}
