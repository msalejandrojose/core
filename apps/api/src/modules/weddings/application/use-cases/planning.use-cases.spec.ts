/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/unbound-method -- dobles de prueba con jest.fn */
import {
  canEditTimeline,
  canSeeDocument,
  canSeeTask,
  canSeeTimelineItem,
  canUpdateTaskStatus,
  DEFAULT_PLAN,
  dueDateFor,
  planSchedule,
} from '../../domain/services/planning';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  Task,
  WeddingPlanningRepositoryPort,
} from '../ports/wedding-planning-repository.port';
import type {
  WeddingDetail,
  WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import type { WeddingVenueRepositoryPort } from '../ports/wedding-venue-repository.port';
import type { NoticesUseCases } from './notices.use-cases';
import { PlanningUseCases } from './planning.use-cases';

const W = { id: 'w1', venueId: 'v1' };
const planner: WeddingActor = {
  userId: 'admin',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};
const couple: WeddingActor = {
  userId: 'novia',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: ['w1'],
};
const manager: WeddingActor = {
  userId: 'gerente',
  planner: { read: false, write: false },
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
  coupleWeddingIds: [],
};
const staff: WeddingActor = {
  ...manager,
  venues: [{ venueId: 'v1', role: 'STAFF' }],
};

describe('reglas de tareas, cronograma y documentos', () => {
  it('cada parte ve sus tareas', () => {
    const coupleTask = {
      responsible: 'COUPLE' as const,
      visibleToCouple: true,
    };
    const hidden = { responsible: 'PLANNER' as const, visibleToCouple: false };
    const venueTask = { responsible: 'VENUE' as const, visibleToCouple: false };
    expect(canSeeTask(planner, W, hidden)).toBe(true);
    expect(canSeeTask(couple, W, coupleTask)).toBe(true);
    expect(canSeeTask(couple, W, hidden)).toBe(false);
    expect(canSeeTask(staff, W, venueTask)).toBe(true);
    expect(canSeeTask(staff, W, coupleTask)).toBe(false);
  });

  it('solo la parte responsable (o el organizador) cambia el estado', () => {
    const coupleTask = {
      responsible: 'COUPLE' as const,
      visibleToCouple: true,
    };
    const venueTask = { responsible: 'VENUE' as const, visibleToCouple: true };
    expect(canUpdateTaskStatus(couple, W, coupleTask)).toBe(true);
    expect(canUpdateTaskStatus(couple, W, venueTask)).toBe(false);
    expect(canUpdateTaskStatus(staff, W, venueTask)).toBe(true);
    expect(canUpdateTaskStatus(planner, W, venueTask)).toBe(true);
  });

  it('cronograma: lo edita organizador o gerente; los novios ven lo visible', () => {
    expect(canEditTimeline(manager, W)).toBe(true);
    expect(canEditTimeline(staff, W)).toBe(false);
    expect(canEditTimeline(couple, W)).toBe(false);
    expect(canSeeTimelineItem(couple, W, { visibleToCouple: false })).toBe(
      false,
    );
    expect(canSeeTimelineItem(staff, W, { visibleToCouple: false })).toBe(true);
  });

  it('documentos según visibilidad y firmantes', () => {
    const doc = { visibleToCouple: false, visibleToVenue: false };
    expect(canSeeDocument(planner, W, doc)).toBe(true);
    expect(canSeeDocument(couple, W, doc)).toBe(false);
    expect(canSeeDocument(couple, W, doc, ['novia'])).toBe(true);
    expect(canSeeDocument(staff, W, { ...doc, visibleToVenue: true })).toBe(
      true,
    );
  });

  it('calcula la fecha límite en meses antes de la boda', () => {
    const boda = new Date('2027-12-12T00:00:00Z');
    expect(dueDateFor(boda, 12)?.toISOString().slice(0, 10)).toBe('2026-12-12');
    expect(dueDateFor(boda, 0.5)?.toISOString().slice(0, 10)).toBe(
      '2027-11-27',
    );
    expect(dueDateFor(null, 3)).toBeNull();
    expect(
      dueDateFor(new Date('2027-03-31T00:00:00Z'), 1)
        ?.toISOString()
        .slice(0, 10),
    ).toBe('2027-02-28');
  });

  it.each([300, 200, 90, 45, 10, 1])(
    'con la boda a %i días reparte el plan sin retrasos y en orden',
    (days) => {
      const today = new Date('2027-01-01T00:00:00Z');
      const boda = new Date(today.getTime() + days * 86_400_000);
      const plan = planSchedule(boda, today);
      expect(plan.squeezed).toBe(true);
      const months = DEFAULT_PLAN.flatMap((p) =>
        p.tasks.map((t) => t.monthsBefore),
      ).sort((a, b) => b - a);
      const dates = months.map((m) => plan.dueDate(m)!.getTime());
      expect(dates[0]).toBeGreaterThanOrEqual(today.getTime());
      expect(dates.at(-1)).toBe(boda.getTime());
      expect(dates).toEqual([...dates].sort((a, b) => a - b));
    },
  );

  it('con tiempo de sobra, sin fecha o ya pasada no cambia nada', () => {
    const today = new Date('2027-01-01T00:00:00Z');
    const boda = new Date('2028-06-10T00:00:00Z');
    const plan = planSchedule(boda, today);
    expect(plan.squeezed).toBe(false);
    expect(plan.dueDate(12)).toEqual(dueDateFor(boda, 12));
    expect(planSchedule(null, today).dueDate(3)).toBeNull();
    expect(planSchedule(new Date('2026-06-01'), today).squeezed).toBe(false);
  });
});

const task: Task = {
  id: 't1',
  weddingId: 'w1',
  phaseId: null,
  title: 'Elegir fotógrafo',
  description: null,
  responsible: 'COUPLE',
  assignee: null,
  status: 'TODO',
  dueDate: null,
  completedAt: null,
  visibleToCouple: true,
  byVenue: false,
  sortOrder: 0,
};

function setup(over: Partial<Task> = {}) {
  const planning = {
    findTask: jest.fn(async () => ({ ...task, ...over })),
    createTask: jest.fn(async (_w: string, data: Partial<Task>) => ({
      ...task,
      ...data,
    })),
    deleteTask: jest.fn(async () => undefined),
    updateTask: jest.fn(async (_id: string, data: Partial<Task>) => ({
      ...task,
      ...data,
    })),
  } as unknown as WeddingPlanningRepositoryPort;
  const weddings = {
    findById: jest.fn(
      async () =>
        ({
          id: 'w1',
          venue: { id: 'v1' },
          couple: [{ id: 'novia' }, { id: 'novio' }],
        }) as unknown as WeddingDetail,
    ),
    isPlanner: jest.fn(async (id: string) => id === 'admin'),
  } as unknown as WeddingRepositoryPort;
  const notices = {
    taskAssigned: jest.fn(async () => undefined),
    taskSettled: jest.fn(async () => undefined),
  };
  return {
    uc: new PlanningUseCases(
      planning,
      weddings,
      {} as WeddingVenueRepositoryPort,
      notices as unknown as NoticesUseCases,
    ),
    planning,
    notices,
  };
}

describe('PlanningUseCases.updateTask', () => {
  it('los novios marcan como hecha una tarea suya', async () => {
    const { uc, planning } = setup();
    const res = await uc.updateTask(couple, 't1', { status: 'DONE' });
    expect(res.status).toBe('DONE');
    expect(planning.updateTask).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({
        status: 'DONE',
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- matcher de jest
        completedAt: expect.any(Date),
      }),
    );
  });

  it('los novios no pueden cambiar el título', async () => {
    const { uc } = setup();
    await expect(
      uc.updateTask(couple, 't1', { title: 'Otra' }),
    ).rejects.toThrow('permiso');
  });

  it('la finca no puede tocar tareas de los novios', async () => {
    const { uc } = setup();
    await expect(
      uc.updateTask(staff, 't1', { status: 'DONE' }),
    ).rejects.toThrow();
  });
});

describe('repartirse las tareas', () => {
  const person = (id: string) => ({ id }) as Task['assignee'];

  it('cualquiera de los dos la pasa al otro, y se le avisa', async () => {
    const { uc, planning, notices } = setup();
    (planning.updateTask as jest.Mock).mockResolvedValue({
      ...task,
      assignee: person('novio'),
    });
    const res = await uc.updateTask(couple, 't1', { assigneeId: 'novio' });
    expect(res.canAssign).toBe(true);
    expect(planning.updateTask).toHaveBeenCalledWith('t1', {
      assigneeId: 'novio',
    });
    expect(notices.taskAssigned).toHaveBeenCalledWith(
      'novia',
      'w1',
      expect.objectContaining({ id: 't1' }),
      'novio',
    );
  });

  it('solo a uno de los dos, y sin cambiar nada más', async () => {
    const { uc } = setup();
    await expect(
      uc.updateTask(couple, 't1', { assigneeId: 'admin' }),
    ).rejects.toThrow('uno de los dos');
    await expect(
      uc.updateTask(couple, 't1', { assigneeId: 'novio', title: 'Otra' }),
    ).rejects.toThrow('permiso');
  });

  it('no reparten las de la organización ni las que no ven; la finca, tampoco', async () => {
    const team = setup({ responsible: 'PLANNER' });
    await expect(
      team.uc.updateTask(couple, 't1', { assigneeId: 'novio' }),
    ).rejects.toThrow('permiso');
    const hidden = setup({ visibleToCouple: false });
    await expect(
      hidden.uc.updateTask(couple, 't1', { assigneeId: 'novio' }),
    ).rejects.toThrow();
    await expect(
      setup().uc.updateTask(manager, 't1', { assigneeId: 'novio' }),
    ).rejects.toThrow();
  });

  it('al hacerla se retira el aviso de quien la tenía', async () => {
    const { uc, planning, notices } = setup({ assignee: person('novio') });
    (planning.updateTask as jest.Mock).mockResolvedValue({
      ...task,
      status: 'DONE',
      assignee: person('novio'),
    });
    await uc.updateTask(couple, 't1', { status: 'DONE' });
    expect(notices.taskSettled).toHaveBeenCalledWith('t1', 'novio');
    expect(notices.taskAssigned).not.toHaveBeenCalled();
  });

  it('si pasa a la organización, los novios dejan de tenerla', async () => {
    const { uc, planning } = setup({ assignee: person('novio') });
    await uc.updateTask(planner, 't1', { responsible: 'PLANNER' });
    expect(planning.updateTask).toHaveBeenCalledWith('t1', {
      responsible: 'PLANNER',
      assigneeId: null,
    });
  });
});

describe('tareas de la finca', () => {
  const own = { responsible: 'VENUE' as const, byVenue: true };

  it('el gerente se pone tareas, pero no a los demás', async () => {
    const { uc, planning } = setup();
    const body = { title: 'Revisar la carpa', responsible: 'VENUE' as const };
    expect(await uc.createTask(manager, 'w1', body)).toMatchObject({
      byVenue: true,
      canEdit: true,
    });
    for (const [a, b] of [
      [manager, { ...body, responsible: 'COUPLE' as const }],
      [manager, { ...body, assigneeId: 'admin' }],
      [staff, body],
      [couple, body],
    ] as const)
      await expect(uc.createTask(a, 'w1', b)).rejects.toThrow('permiso');
    expect(planning.createTask).toHaveBeenCalledTimes(1);
    await uc.createTask(planner, 'w1', body);
    expect(planning.createTask).toHaveBeenLastCalledWith(
      'w1',
      expect.objectContaining({ byVenue: false }),
    );
  });

  it('cambia y borra las suyas; las que le pone la organización, no', async () => {
    const mine = setup(own);
    await mine.uc.updateTask(manager, 't1', { title: 'Otra' });
    await expect(
      mine.uc.updateTask(manager, 't1', { responsible: 'COUPLE' }),
    ).rejects.toThrow('permiso');
    await expect(
      mine.uc.updateTask(staff, 't1', { title: 'Otra' }),
    ).rejects.toThrow('permiso');
    await mine.uc.deleteTask(manager, 't1');
    const theirs = setup({ ...own, byVenue: false });
    await theirs.uc.updateTask(manager, 't1', { status: 'DONE' });
    await expect(
      theirs.uc.updateTask(manager, 't1', { title: 'Otra' }),
    ).rejects.toThrow('permiso');
    await expect(theirs.uc.deleteTask(manager, 't1')).rejects.toThrow(
      'permiso',
    );
  });
});

describe('PlanningUseCases.updateTimelineItem', () => {
  const item = {
    id: 'i1',
    weddingId: 'w1',
    title: 'Cóctel',
    description: null,
    startsAt: new Date('2027-06-12T17:00:00Z'),
    endsAt: null,
    space: null,
    supplier: { id: 's1', name: 'Foto Luz' },
    location: null,
    responsible: null,
    visibleToCouple: true,
    visibleToGuests: false,
  };
  function setup() {
    const planning = {
      findTimelineItem: jest.fn(async () => item),
      updateTimelineItem: jest.fn(async () => item),
      supplierExists: jest.fn(async (id: string) => id === 's2'),
    } as unknown as WeddingPlanningRepositoryPort;
    const weddings = {
      findById: jest.fn(async () => ({ id: 'w1', venue: { id: 'v1' } })),
    } as unknown as WeddingRepositoryPort;
    const uc = new PlanningUseCases(
      planning,
      weddings,
      {} as WeddingVenueRepositoryPort,
      {} as NoticesUseCases,
    );
    return { uc, planning };
  }

  it('cambiar la hora quita el retraso acumulado; cambiar otra cosa, no', async () => {
    const { uc, planning } = setup();
    await uc.updateTimelineItem(planner, 'i1', { title: 'Aperitivo' });
    await uc.updateTimelineItem(planner, 'i1', {
      startsAt: '2027-06-12T17:30:00Z',
    });
    const reset = (planning.updateTimelineItem as jest.Mock).mock.calls.map(
      (c: unknown[]) => c[2],
    );
    expect(reset).toEqual([false, true]);
  });

  it('la gerencia de la finca edita sin perder el proveedor, pero no lo elige', async () => {
    const { uc, planning } = setup();
    await uc.updateTimelineItem(manager, 'i1', { title: 'Aperitivo' });
    expect(planning.updateTimelineItem).toHaveBeenCalledWith(
      'i1',
      expect.objectContaining({ supplierId: 's1' }),
      false,
    );
    await expect(
      uc.updateTimelineItem(manager, 'i1', { supplierId: 's2' }),
    ).rejects.toMatchObject({ code: 'WEDDING_FORBIDDEN' });
    await expect(
      uc.updateTimelineItem(planner, 'i1', { supplierId: 'nadie' }),
    ).rejects.toMatchObject({ code: 'WEDDING_INVALID' });
  });

  it('la finca no decide lo que ven los invitados', async () => {
    const { uc, planning } = setup();
    const last = () =>
      (planning.updateTimelineItem as jest.Mock).mock.lastCall as unknown[];
    await uc.updateTimelineItem(manager, 'i1', { visibleToGuests: true });
    expect(last()[1]).toMatchObject({ visibleToGuests: false });
    await uc.updateTimelineItem(planner, 'i1', { visibleToGuests: true });
    expect(last()[1]).toMatchObject({ visibleToGuests: true });
  });

  it('una sorpresa para los novios no queda publicada para los invitados', async () => {
    const { uc, planning } = setup();
    await uc.updateTimelineItem(planner, 'i1', {
      visibleToCouple: false,
      visibleToGuests: true,
    });
    expect(planning.updateTimelineItem).toHaveBeenCalledWith(
      'i1',
      expect.objectContaining({ visibleToGuests: false }),
      false,
    );
  });
});
