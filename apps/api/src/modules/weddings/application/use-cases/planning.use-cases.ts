import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  canAddVenueTasks,
  canAssignTask,
  canEditTask,
  canEditTimeline,
  canManageTasks,
  canSeeTask,
  canSeeTimelineItem,
  canUpdateTaskStatus,
  DEFAULT_PLAN,
  planSchedule,
  type PartyRole,
  type TaskStatus,
  type WeddingRef,
} from '../../domain/services/planning';
import { localDate } from '../../domain/services/reminders';
import { canSeeSuppliers } from '../../domain/services/finance';
import { canEditGuests } from '../../domain/services/guests';
import {
  canSeeWedding,
  weddingScopeOf,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_PLANNING_REPOSITORY,
  type CalendarHold,
  type CalendarTask,
  type CalendarWedding,
  type Task,
  type TaskData,
  type TaskPhase,
  type TimelineItem,
  type TimelineItemData,
  type VenueTask,
  type WeddingPlanningRepositoryPort,
} from '../ports/wedding-planning-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_VENUE_REPOSITORY,
  type WeddingVenueRepositoryPort,
} from '../ports/wedding-venue-repository.port';
import { NoticesUseCases } from './notices.use-cases';

export interface TaskInput {
  title: string;
  description?: string | null;
  phaseId?: string | null;
  responsible: PartyRole;
  assigneeId?: string | null;
  status?: TaskStatus;
  /** YYYY-MM-DD */
  dueDate?: string | null;
  visibleToCouple?: boolean;
  sortOrder?: number;
}

export interface PhaseInput {
  name: string;
  monthsBefore?: number | null;
  sortOrder?: number;
}

export interface TimelineInput {
  title: string;
  description?: string | null;
  startsAt: string;
  endsAt?: string | null;
  spaceId?: string | null;
  /** Quién lo hace. Solo lo elige quien ve el catálogo de proveedores. */
  supplierId?: string | null;
  location?: string | null;
  responsible?: PartyRole | null;
  visibleToCouple?: boolean;
  visibleToGuests?: boolean;
}

export interface TaskView extends Task {
  canUpdateStatus: boolean;
  canEdit: boolean;
  /** Puede decir quién la hace. */
  canAssign: boolean;
}

export interface TasksView {
  canManage: boolean;
  /** Puede añadir tareas; el gerente de la finca, solo para la finca. */
  canAdd: boolean;
  phases: TaskPhase[];
  tasks: TaskView[];
  progress: { total: number; done: number };
}

export interface TimelineView {
  canEdit: boolean;
  items: TimelineItem[];
  spaces: { id: string; name: string }[];
}

export interface CalendarView {
  weddings: CalendarWedding[];
  tasks: CalendarTask[];
  holds: CalendarHold[];
}

const clean = (s: string | null | undefined) => {
  const t = s?.trim();
  return t ? t : null;
};

function parseDay(s: string | null | undefined): Date | null {
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s))
    throw new WeddingInvalidError('Fecha no válida.');
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()))
    throw new WeddingInvalidError('Fecha no válida.');
  return d;
}

function parseInstant(s: string): Date {
  const d = new Date(s);
  if (Number.isNaN(d.getTime()))
    throw new WeddingInvalidError('Hora no válida.');
  return d;
}

const taskView = (actor: WeddingActor, ref: WeddingRef, t: Task): TaskView => ({
  ...t,
  canUpdateStatus: canUpdateTaskStatus(actor, ref, t),
  canEdit: canEditTask(actor, ref, t),
  canAssign: canAssignTask(actor, ref, t),
});

@Injectable()
export class PlanningUseCases {
  constructor(
    @Inject(WEDDING_PLANNING_REPOSITORY)
    private readonly planning: WeddingPlanningRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_VENUE_REPOSITORY)
    private readonly venues: WeddingVenueRepositoryPort,
    private readonly notices: NoticesUseCases,
  ) {}

  // ── Tareas ─────────────────────────────────────────────────────────────

  async tasks(actor: WeddingActor, weddingId: string): Promise<TasksView> {
    const { ref } = await this.visible(actor, weddingId);
    const [phases, tasks] = await Promise.all([
      this.planning.listPhases(weddingId),
      this.planning.listTasks(weddingId),
    ]);
    const mine = tasks
      .filter((t) => canSeeTask(actor, ref, t))
      .map((t) => taskView(actor, ref, t));
    return {
      canManage: canManageTasks(actor, ref),
      canAdd: canAddVenueTasks(actor, ref),
      phases,
      tasks: mine,
      progress: {
        total: mine.length,
        done: mine.filter((t) => t.status === 'DONE').length,
      },
    };
  }

  /** Crea el plan por defecto (fases y tareas) con fechas según la boda. */
  async applyDefaultPlan(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<TasksView> {
    const { wedding, ref } = await this.visible(actor, weddingId);
    this.assertManage(actor, ref);
    const plan = planSchedule(wedding.date, new Date(localDate(now)));
    if ((await this.planning.listPhases(weddingId)).length) {
      throw new WeddingInvalidError(
        'Esta boda ya tiene plan. Añade las tareas a mano.',
      );
    }
    await this.planning.createPlan(
      weddingId,
      DEFAULT_PLAN.map((p, i) => ({
        name: p.name,
        // Con los plazos apretados, «9 meses antes» ya no sería verdad.
        monthsBefore: plan.squeezed ? null : Math.round(p.monthsBefore),
        sortOrder: i,
        tasks: p.tasks.map((t, j) => ({
          title: t.title,
          description: null,
          responsible: t.responsible,
          assigneeId:
            t.responsible === 'PLANNER'
              ? (wedding.coordinator?.id ?? null)
              : null,
          status: 'TODO' as const,
          dueDate: plan.dueDate(t.monthsBefore),
          completedAt: null,
          visibleToCouple: t.visibleToCouple ?? true,
          byVenue: false,
          sortOrder: j,
        })),
      })),
    );
    return this.tasks(actor, weddingId);
  }

  async createPhase(actor: WeddingActor, weddingId: string, input: PhaseInput) {
    const { ref } = await this.visible(actor, weddingId);
    this.assertManage(actor, ref);
    const name = input.name.trim();
    if (!name) throw new WeddingInvalidError('Ponle nombre a la fase.');
    const count = (await this.planning.listPhases(weddingId)).length;
    return this.planning.createPhase(weddingId, {
      name,
      monthsBefore: input.monthsBefore ?? null,
      sortOrder: input.sortOrder ?? count,
    });
  }

  async updatePhase(
    actor: WeddingActor,
    phaseId: string,
    input: Partial<PhaseInput>,
  ) {
    const phase = await this.planning.findPhase(phaseId);
    if (!phase) throw new WeddingInvalidError('No existe esa fase.');
    const { ref } = await this.visible(actor, phase.weddingId);
    this.assertManage(actor, ref);
    const data: Partial<{
      name: string;
      monthsBefore: number | null;
      sortOrder: number;
    }> = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new WeddingInvalidError('Ponle nombre a la fase.');
      data.name = name;
    }
    if (input.monthsBefore !== undefined)
      data.monthsBefore = input.monthsBefore;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    return this.planning.updatePhase(phaseId, data);
  }

  async deletePhase(actor: WeddingActor, phaseId: string) {
    const phase = await this.planning.findPhase(phaseId);
    if (!phase) throw new WeddingInvalidError('No existe esa fase.');
    const { ref } = await this.visible(actor, phase.weddingId);
    this.assertManage(actor, ref);
    await this.planning.deletePhase(phaseId);
  }

  async createTask(
    actor: WeddingActor,
    weddingId: string,
    input: TaskInput,
  ): Promise<TaskView> {
    const { wedding, ref } = await this.visible(actor, weddingId);
    if (!canAddVenueTasks(actor, ref))
      throw new WeddingForbiddenError('tasks.write');
    // El gerente de la finca solo se pone tareas a sí misma.
    const byVenue = !canManageTasks(actor, ref);
    if (byVenue && (input.responsible !== 'VENUE' || input.assigneeId))
      throw new WeddingForbiddenError('tasks.write');
    const title = input.title.trim();
    if (!title) throw new WeddingInvalidError('Escribe la tarea.');
    if (input.phaseId) await this.assertPhase(input.phaseId, weddingId);
    if (input.assigneeId)
      await this.assertAssignee(wedding, input.responsible, input.assigneeId);
    const status = input.status ?? 'TODO';
    const data: TaskData = {
      title,
      description: clean(input.description),
      phaseId: input.phaseId ?? null,
      responsible: input.responsible,
      assigneeId: input.assigneeId ?? null,
      status,
      dueDate: parseDay(input.dueDate),
      completedAt: status === 'DONE' ? new Date() : null,
      visibleToCouple: input.visibleToCouple ?? true,
      byVenue,
      sortOrder: input.sortOrder ?? 0,
    };
    const t = await this.planning.createTask(weddingId, data);
    await this.tellAssignee(actor, null, t);
    return taskView(actor, ref, t);
  }

  async updateTask(
    actor: WeddingActor,
    taskId: string,
    input: Partial<TaskInput>,
  ): Promise<TaskView> {
    const task = await this.planning.findTask(taskId);
    if (!task) throw new WeddingInvalidError('No existe esa tarea.');
    const { wedding, ref } = await this.visible(actor, task.weddingId);
    if (!canSeeTask(actor, ref, task))
      throw new WeddingInvalidError('No existe esa tarea.');

    const only = (key: keyof TaskInput) =>
      Object.keys(input).every((k) => k === key);
    const allowed = only('status')
      ? canUpdateTaskStatus(actor, ref, task)
      : only('assigneeId')
        ? canAssignTask(actor, ref, task)
        : canEditTask(actor, ref, task) &&
          // La finca no pasa sus tareas a otros.
          (canManageTasks(actor, ref) ||
            ((input.responsible ?? 'VENUE') === 'VENUE' && !input.assigneeId));
    if (!allowed) throw new WeddingForbiddenError('tasks.write');

    const data: Partial<TaskData> = {};
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) throw new WeddingInvalidError('Escribe la tarea.');
      data.title = title;
    }
    if (input.description !== undefined)
      data.description = clean(input.description);
    if (input.phaseId !== undefined) {
      if (input.phaseId) await this.assertPhase(input.phaseId, task.weddingId);
      data.phaseId = input.phaseId;
    }
    if (input.responsible !== undefined) data.responsible = input.responsible;
    const responsible = input.responsible ?? task.responsible;
    if (input.assigneeId !== undefined) {
      if (input.assigneeId)
        await this.assertAssignee(wedding, responsible, input.assigneeId);
      data.assigneeId = input.assigneeId;
    } else if (responsible !== task.responsible) {
      // Pasa a otra parte: quien la tenía ya no la lleva.
      data.assigneeId = null;
    }
    if (input.dueDate !== undefined) data.dueDate = parseDay(input.dueDate);
    if (input.visibleToCouple !== undefined)
      data.visibleToCouple = input.visibleToCouple;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
    if (input.status !== undefined && input.status !== task.status) {
      data.status = input.status;
      data.completedAt = input.status === 'DONE' ? new Date() : null;
    }
    const t = await this.planning.updateTask(taskId, data);
    await this.tellAssignee(actor, task, t);
    return taskView(actor, ref, t);
  }

  async deleteTask(actor: WeddingActor, taskId: string) {
    const task = await this.planning.findTask(taskId);
    if (!task) throw new WeddingInvalidError('No existe esa tarea.');
    const { ref } = await this.visible(actor, task.weddingId);
    if (!canEditTask(actor, ref, task))
      throw new WeddingForbiddenError('tasks.write');
    await this.planning.deleteTask(taskId);
  }

  /** Lo que le queda por hacer a la finca, en todas sus bodas. */
  async venueTasks(
    actor: WeddingActor,
    now = new Date(),
  ): Promise<VenueTask[]> {
    if (!actor.venues.length) return [];
    return this.planning.venueTasks(
      actor.venues.map((v) => v.venueId),
      new Date(localDate(now)),
    );
  }

  // ── Cronograma ─────────────────────────────────────────────────────────

  async timeline(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<TimelineView> {
    const { wedding, ref } = await this.visible(actor, weddingId);
    const [items, spaces] = await Promise.all([
      this.planning.listTimeline(weddingId),
      wedding.venue
        ? this.venues.listSpaces(wedding.venue.id)
        : Promise.resolve([]),
    ]);
    return {
      canEdit: canEditTimeline(actor, ref),
      items: items.filter((i) => canSeeTimelineItem(actor, ref, i)),
      spaces: spaces
        .filter((s) => s.isActive)
        .map((s) => ({ id: s.id, name: s.name })),
    };
  }

  async createTimelineItem(
    actor: WeddingActor,
    weddingId: string,
    input: TimelineInput,
  ) {
    const { wedding, ref } = await this.visible(actor, weddingId);
    if (!canEditTimeline(actor, ref))
      throw new WeddingForbiddenError('timeline.write');
    const data = this.timelineData({
      ...input,
      // Lo que ven los invitados no lo decide la finca.
      visibleToGuests: input.visibleToGuests && canEditGuests(actor, weddingId),
    });
    if (data.spaceId) await this.assertSpace(wedding, data.spaceId);
    if (data.supplierId) await this.assertSupplier(actor, data.supplierId);
    return this.planning.createTimelineItem(weddingId, data);
  }

  async updateTimelineItem(
    actor: WeddingActor,
    itemId: string,
    input: Partial<TimelineInput>,
  ) {
    const item = await this.planning.findTimelineItem(itemId);
    if (!item)
      throw new WeddingInvalidError('No existe ese momento del cronograma.');
    const { wedding, ref } = await this.visible(actor, item.weddingId);
    if (!canEditTimeline(actor, ref))
      throw new WeddingForbiddenError('timeline.write');
    const merged = this.timelineData({
      title: input.title ?? item.title,
      description:
        input.description !== undefined ? input.description : item.description,
      startsAt: input.startsAt ?? item.startsAt.toISOString(),
      endsAt:
        input.endsAt !== undefined
          ? input.endsAt
          : (item.endsAt?.toISOString() ?? null),
      spaceId:
        input.spaceId !== undefined ? input.spaceId : (item.space?.id ?? null),
      supplierId:
        input.supplierId !== undefined
          ? input.supplierId
          : (item.supplier?.id ?? null),
      location: input.location !== undefined ? input.location : item.location,
      responsible:
        input.responsible !== undefined ? input.responsible : item.responsible,
      visibleToCouple: input.visibleToCouple ?? item.visibleToCouple,
      visibleToGuests: canEditGuests(actor, item.weddingId)
        ? (input.visibleToGuests ?? item.visibleToGuests)
        : item.visibleToGuests,
    });
    if (merged.spaceId && merged.spaceId !== item.space?.id) {
      await this.assertSpace(wedding, merged.spaceId);
    }
    if (merged.supplierId !== (item.supplier?.id ?? null))
      await this.assertSupplier(actor, merged.supplierId);
    // Quien cambia la hora a mano dice la definitiva: el retraso que llevara no
    // se le suma encima. Al minuto, que es lo que manda el formulario.
    const minute = (d: Date) => Math.floor(d.getTime() / 60_000);
    return this.planning.updateTimelineItem(
      itemId,
      merged,
      minute(merged.startsAt) !== minute(item.startsAt),
    );
  }

  async deleteTimelineItem(actor: WeddingActor, itemId: string) {
    const item = await this.planning.findTimelineItem(itemId);
    if (!item)
      throw new WeddingInvalidError('No existe ese momento del cronograma.');
    const { ref } = await this.visible(actor, item.weddingId);
    if (!canEditTimeline(actor, ref))
      throw new WeddingForbiddenError('timeline.write');
    await this.planning.deleteTimelineItem(itemId);
  }

  // ── Calendario ─────────────────────────────────────────────────────────

  async calendar(
    actor: WeddingActor,
    fromStr: string,
    toStr: string,
  ): Promise<CalendarView> {
    const from = parseDay(fromStr)!;
    const to = parseDay(toStr)!;
    if (to < from)
      throw new WeddingInvalidError('El final va antes del inicio.');
    if (to.getTime() - from.getTime() > 400 * 86_400_000) {
      throw new WeddingInvalidError('Pide como mucho un año de calendario.');
    }
    const res = await this.planning.calendar(weddingScopeOf(actor), from, to);
    return {
      weddings: res.weddings,
      tasks: res.tasks.filter((t) =>
        canSeeTask(actor, { id: t.wedding.id, venueId: t.wedding.venueId }, t),
      ),
      holds: res.holds,
    };
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private timelineData(input: TimelineInput): TimelineItemData {
    const title = input.title.trim();
    if (!title) throw new WeddingInvalidError('Ponle nombre a este momento.');
    const visibleToCouple = input.visibleToCouple ?? true;
    const startsAt = parseInstant(input.startsAt);
    const endsAt = input.endsAt ? parseInstant(input.endsAt) : null;
    if (endsAt && endsAt <= startsAt) {
      throw new WeddingInvalidError(
        'La hora de fin tiene que ir después de la de inicio.',
      );
    }
    return {
      title,
      description: clean(input.description),
      startsAt,
      endsAt,
      spaceId: input.spaceId ?? null,
      supplierId: input.supplierId ?? null,
      location: clean(input.location),
      responsible: input.responsible ?? null,
      visibleToCouple,
      // Una sorpresa para los novios tampoco sale en la web, ni ahora ni si
      // más tarde se les enseña.
      visibleToGuests: visibleToCouple && (input.visibleToGuests ?? false),
    };
  }

  private async visible(actor: WeddingActor, weddingId: string) {
    const wedding = await this.weddings.findById(weddingId);
    const ref: WeddingRef = {
      id: weddingId,
      venueId: wedding?.venue?.id ?? null,
    };
    if (!wedding || !canSeeWedding(actor, ref))
      throw new WeddingNotFoundError(weddingId);
    return { wedding: wedding, ref };
  }

  private assertManage(actor: WeddingActor, ref: WeddingRef) {
    if (!canManageTasks(actor, ref))
      throw new WeddingForbiddenError('tasks.write');
  }

  private async assertPhase(phaseId: string, weddingId: string) {
    const phase = await this.planning.findPhase(phaseId);
    if (!phase || phase.weddingId !== weddingId) {
      throw new WeddingInvalidError('Esa fase no es de esta boda.');
    }
  }

  /** Avisa a quien se la han pasado y retira el aviso de quien ya no la tiene. */
  private async tellAssignee(
    actor: WeddingActor,
    before: Task | null,
    after: Task,
  ) {
    const was = before?.assignee?.id;
    const now = after.assignee?.id;
    const done = after.status === 'DONE';
    if (was && (was !== now || done))
      await this.notices.taskSettled(after.id, was);
    if (
      now &&
      now !== was &&
      !done &&
      after.responsible === 'COUPLE' &&
      after.visibleToCouple
    )
      await this.notices.taskAssigned(
        actor.userId,
        after.weddingId,
        after,
        now,
      );
  }

  private async assertAssignee(
    wedding: WeddingDetail,
    responsible: PartyRole,
    userId: string,
  ) {
    if (responsible === 'COUPLE') {
      if (!wedding.couple.some((c) => c.id === userId))
        throw new WeddingInvalidError(
          'Esa tarea es de los novios: elige a uno de los dos.',
        );
      return;
    }
    if (!(await this.weddings.isPlanner(userId))) {
      throw new WeddingInvalidError(
        'Solo se pueden asignar tareas al equipo organizador.',
      );
    }
  }

  private async assertSupplier(actor: WeddingActor, supplierId: string | null) {
    if (!canSeeSuppliers(actor))
      throw new WeddingForbiddenError('timeline.supplier');
    if (supplierId && !(await this.planning.supplierExists(supplierId)))
      throw new WeddingInvalidError('No existe ese proveedor.');
  }

  private async assertSpace(wedding: WeddingDetail, spaceId: string) {
    const space = await this.venues.findSpace(spaceId);
    if (!space || space.venueId !== (wedding.venue?.id ?? null)) {
      throw new WeddingInvalidError(
        'Ese espacio no es de la finca de la boda.',
      );
    }
  }
}
