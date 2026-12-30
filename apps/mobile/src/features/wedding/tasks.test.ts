import { describe, expect, it } from 'vitest';
import type { Task } from './data';
import {
  filterTasks,
  forMe,
  initialFilter,
  moreLabel,
  partnerName,
  pendingOf,
} from './tasks';

const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const two = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
const task = (id: string, over: Partial<Task> = {}): Task =>
  ({
    id,
    responsible: 'COUPLE',
    status: 'TODO',
    assignee: null,
    dueDate: null,
    ...over,
  }) as Task;
const who = (id: string) => ({ id }) as Task['assignee'];

describe('tareas de cada uno', () => {
  const tasks = [
    task('sin-fecha', { assignee: who('lucia') }),
    task('marcos', { assignee: who('marcos'), dueDate: inDays(20) }),
    task('libre', { dueDate: inDays(3) }),
    task('hecha', { status: 'DONE' }),
    task('equipo', { responsible: 'PLANNER' }),
  ];

  it('solo lo pendiente de los dos, y por fecha', () => {
    expect(pendingOf(tasks).map((t) => t.id)).toEqual([
      'libre',
      'marcos',
      'sin-fecha',
    ]);
  });

  it('se empieza por lo tuyo solo si tienes algo', () => {
    const pending = pendingOf(tasks);
    expect(initialFilter(pending, 'lucia')).toBe('lucia');
    expect(initialFilter(pending, 'otra')).toBe('all');
    expect(initialFilter(pending, undefined)).toBe('all');
    expect(filterTasks(pending, 'marcos').map((t) => t.id)).toEqual(['marcos']);
  });

  it('Inicio no enseña lo que lleva la otra persona', () => {
    expect(forMe(pendingOf(tasks), 'lucia').map((t) => t.id)).toEqual([
      'libre',
      'sin-fecha',
    ]);
  });

  it('dice cuántas de las que no se ven corren prisa', () => {
    expect(moreLabel([task('a'), task('b', { dueDate: inDays(30) })])).toBe(
      'Ver 2 más',
    );
    expect(moreLabel([task('a', { dueDate: inDays(-2) })])).toBe(
      'Ver 1 más (1 corre prisa)',
    );
  });

  it('se llama a cada uno por su nombre', () => {
    const p = { id: 'marcos', firstName: null, email: 'marcos@x.dev' };
    expect(partnerName(p, 'marcos')).toBe('Tú');
    expect(partnerName(p, 'lucia')).toBe('marcos');
  });
});
