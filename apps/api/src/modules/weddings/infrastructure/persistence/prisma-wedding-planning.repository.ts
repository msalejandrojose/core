import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { Prisma } from '../../../../generated/prisma/client';
import type {
  CalendarHold,
  CalendarTask,
  CalendarWedding,
  DocumentData,
  Task,
  TaskData,
  TaskPhase,
  TaskPhaseData,
  TimelineItem,
  TimelineItemData,
  WeddingDocument,
  WeddingPlanningRepositoryPort,
} from '../../application/ports/wedding-planning-repository.port';
import type { WeddingScope } from '../../domain/services/wedding-actor';

const personSelect = {
  select: { id: true, email: true, firstName: true, lastName: true },
};

const taskInclude = {
  assignee: personSelect,
} satisfies Prisma.WeddingTaskInclude;
const timelineInclude = {
  space: { select: { id: true, name: true } },
  supplier: { select: { id: true, name: true } },
} satisfies Prisma.WeddingTimelineItemInclude;
const documentInclude = {
  file: {
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      storageKey: true,
    },
  },
  uploadedBy: personSelect,
  signatures: {
    include: { user: personSelect },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.WeddingDocumentInclude;

type TaskRow = Prisma.WeddingTaskGetPayload<{ include: typeof taskInclude }>;
type TimelineRow = Prisma.WeddingTimelineItemGetPayload<{
  include: typeof timelineInclude;
}>;
type DocumentRow = Prisma.WeddingDocumentGetPayload<{
  include: typeof documentInclude;
}>;
type PhaseRow = Prisma.WeddingTaskPhaseGetPayload<object>;

const toPhase = (r: PhaseRow): TaskPhase => ({
  id: r.id,
  weddingId: r.weddingId,
  name: r.name,
  monthsBefore: r.monthsBefore,
  sortOrder: r.sortOrder,
});

const toTask = (r: TaskRow): Task => ({
  id: r.id,
  weddingId: r.weddingId,
  phaseId: r.phaseId,
  title: r.title,
  description: r.description,
  responsible: r.responsible,
  assignee: r.assignee,
  status: r.status,
  dueDate: r.dueDate,
  completedAt: r.completedAt,
  visibleToCouple: r.visibleToCouple,
  byVenue: r.byVenue,
  sortOrder: r.sortOrder,
});

const toTimeline = (r: TimelineRow): TimelineItem => ({
  id: r.id,
  weddingId: r.weddingId,
  title: r.title,
  description: r.description,
  startsAt: r.startsAt,
  endsAt: r.endsAt,
  space: r.space,
  supplier: r.supplier,
  location: r.location,
  responsible: r.responsible,
  visibleToCouple: r.visibleToCouple,
  visibleToGuests: r.visibleToGuests,
});

const toDocument = (r: DocumentRow): WeddingDocument => ({
  id: r.id,
  weddingId: r.weddingId,
  kind: r.kind,
  title: r.title,
  file: r.file,
  visibleToCouple: r.visibleToCouple,
  visibleToVenue: r.visibleToVenue,
  requiresSignature: r.requiresSignature,
  uploadedBy: r.uploadedBy,
  signatures: r.signatures.map((s) => ({
    id: s.id,
    user: s.user,
    status: s.status,
    signedAt: s.signedAt,
    documentHash: s.documentHash,
  })),
  createdAt: r.createdAt,
});

function scopeWhere(scope: WeddingScope): Prisma.WeddingWhereInput {
  // Las bodas de la papelera no las ve nadie.
  if (scope.all) return { deletedAt: null };
  return {
    deletedAt: null,
    OR: [
      ...(scope.venueIds.length ? [{ venueId: { in: scope.venueIds } }] : []),
      ...(scope.weddingIds.length ? [{ id: { in: scope.weddingIds } }] : []),
    ],
  };
}

@Injectable()
export class PrismaWeddingPlanningRepository implements WeddingPlanningRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  // ── Tareas ─────────────────────────────────────────────────────────────

  async listPhases(weddingId: string) {
    const rows = await this.prisma.weddingTaskPhase.findMany({
      where: { weddingId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toPhase);
  }

  async findPhase(id: string) {
    const r = await this.prisma.weddingTaskPhase.findUnique({ where: { id } });
    return r ? toPhase(r) : null;
  }

  async createPhase(weddingId: string, data: TaskPhaseData) {
    return toPhase(
      await this.prisma.weddingTaskPhase.create({
        data: { weddingId, ...data },
      }),
    );
  }

  async updatePhase(id: string, data: Partial<TaskPhaseData>) {
    return toPhase(
      await this.prisma.weddingTaskPhase.update({ where: { id }, data }),
    );
  }

  async deletePhase(id: string) {
    await this.prisma.weddingTaskPhase.delete({ where: { id } });
  }

  async listTasks(weddingId: string) {
    const rows = await this.prisma.weddingTask.findMany({
      where: { weddingId },
      include: taskInclude,
      orderBy: [{ sortOrder: 'asc' }, { dueDate: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toTask);
  }

  async findTask(id: string) {
    const r = await this.prisma.weddingTask.findUnique({
      where: { id },
      include: taskInclude,
    });
    return r ? toTask(r) : null;
  }

  async createTask(weddingId: string, data: TaskData) {
    return toTask(
      await this.prisma.weddingTask.create({
        data: { weddingId, ...data },
        include: taskInclude,
      }),
    );
  }

  async updateTask(id: string, data: Partial<TaskData>) {
    return toTask(
      await this.prisma.weddingTask.update({
        where: { id },
        data,
        include: taskInclude,
      }),
    );
  }

  async deleteTask(id: string) {
    await this.prisma.weddingTask.delete({ where: { id } });
  }

  venueTasks(venueIds: string[], today: Date) {
    return this.prisma.weddingTask.findMany({
      where: {
        responsible: 'VENUE',
        status: { not: 'DONE' },
        wedding: {
          deletedAt: null,
          venueId: { in: venueIds },
          status: { in: ['INQUIRY', 'BOOKED'] },
          OR: [{ date: null }, { date: { gte: today } }],
        },
      },
      select: {
        id: true,
        title: true,
        dueDate: true,
        status: true,
        wedding: { select: { id: true, title: true, date: true } },
      },
      orderBy: [
        { dueDate: { sort: 'asc', nulls: 'last' } },
        { createdAt: 'asc' },
      ],
      take: 200,
    });
  }

  async createPlan(
    weddingId: string,
    phases: (TaskPhaseData & { tasks: Omit<TaskData, 'phaseId'>[] })[],
  ) {
    await this.prisma.$transaction(async (tx) => {
      for (const { tasks, ...phase } of phases) {
        const p = await tx.weddingTaskPhase.create({
          data: { weddingId, ...phase },
        });
        await tx.weddingTask.createMany({
          data: tasks.map((t) => ({ weddingId, phaseId: p.id, ...t })),
        });
      }
    });
  }

  // ── Cronograma ─────────────────────────────────────────────────────────

  async listTimeline(weddingId: string) {
    const rows = await this.prisma.weddingTimelineItem.findMany({
      where: { weddingId },
      include: timelineInclude,
      orderBy: { startsAt: 'asc' },
    });
    return rows.map(toTimeline);
  }

  async findTimelineItem(id: string) {
    const r = await this.prisma.weddingTimelineItem.findUnique({
      where: { id },
      include: timelineInclude,
    });
    return r ? toTimeline(r) : null;
  }

  async createTimelineItem(weddingId: string, data: TimelineItemData) {
    return toTimeline(
      await this.prisma.weddingTimelineItem.create({
        data: { weddingId, ...data },
        include: timelineInclude,
      }),
    );
  }

  async updateTimelineItem(
    id: string,
    data: Partial<TimelineItemData>,
    resetDelay = false,
  ) {
    return toTimeline(
      await this.prisma.weddingTimelineItem.update({
        where: { id },
        data: { ...data, ...(resetDelay ? { delayMin: 0 } : {}) },
        include: timelineInclude,
      }),
    );
  }

  async supplierExists(id: string) {
    return (await this.prisma.weddingSupplier.count({ where: { id } })) > 0;
  }

  async deleteTimelineItem(id: string) {
    await this.prisma.weddingTimelineItem.delete({ where: { id } });
  }

  // ── Calendario ─────────────────────────────────────────────────────────

  async calendar(scope: WeddingScope, from: Date, to: Date) {
    const visible = scopeWhere(scope);
    const [weddings, tasks, holds] = await Promise.all([
      this.prisma.wedding.findMany({
        where: {
          AND: [
            visible,
            { date: { gte: from, lte: to } },
            { status: { not: 'CANCELLED' } },
          ],
        },
        select: {
          id: true,
          title: true,
          date: true,
          status: true,
          venue: { select: { id: true, name: true } },
        },
        orderBy: { date: 'asc' },
      }),
      this.prisma.weddingTask.findMany({
        where: {
          dueDate: { gte: from, lte: to },
          status: { not: 'DONE' },
          wedding: { AND: [visible, { status: { not: 'CANCELLED' } }] },
        },
        select: {
          id: true,
          title: true,
          dueDate: true,
          status: true,
          responsible: true,
          visibleToCouple: true,
          wedding: { select: { id: true, title: true, venueId: true } },
        },
        orderBy: { dueDate: 'asc' },
        take: 1000,
      }),
      this.prisma.weddingVenueAvailability.findMany({
        where: {
          date: { gte: from, lte: to },
          spaceId: null,
          status: { in: ['HOLD', 'BLOCKED'] },
          ...(scope.all ? {} : { venueId: { in: scope.venueIds } }),
        },
        select: {
          date: true,
          status: true,
          weddingId: true,
          notes: true,
          venue: { select: { id: true, name: true } },
        },
        orderBy: { date: 'asc' },
      }),
    ]);
    return {
      weddings: weddings as CalendarWedding[],
      tasks: tasks as CalendarTask[],
      holds: holds as CalendarHold[],
    };
  }

  // ── Documentos ─────────────────────────────────────────────────────────

  async listDocuments(weddingId: string) {
    const rows = await this.prisma.weddingDocument.findMany({
      where: { weddingId },
      include: documentInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toDocument);
  }

  async findDocument(id: string) {
    const r = await this.prisma.weddingDocument.findUnique({
      where: { id },
      include: documentInclude,
    });
    return r ? toDocument(r) : null;
  }

  async createDocument(
    weddingId: string,
    data: DocumentData,
    signerIds: string[],
  ) {
    const r = await this.prisma.weddingDocument.create({
      data: {
        weddingId,
        ...data,
        signatures: { create: signerIds.map((userId) => ({ userId })) },
      },
      include: documentInclude,
    });
    return toDocument(r);
  }

  async updateDocument(
    id: string,
    data: Partial<Omit<DocumentData, 'fileId' | 'uploadedById'>>,
  ) {
    return toDocument(
      await this.prisma.weddingDocument.update({
        where: { id },
        data,
        include: documentInclude,
      }),
    );
  }

  async requestSignatures(documentId: string, userIds: string[]) {
    if (!userIds.length) return;
    await this.prisma.weddingDocumentSignature.createMany({
      data: userIds.map((userId) => ({ documentId, userId })),
      skipDuplicates: true,
    });
    await this.prisma.weddingDocument.update({
      where: { id: documentId },
      data: { requiresSignature: true },
    });
  }

  async deleteDocument(id: string) {
    await this.prisma.$transaction(async (tx) => {
      const { fileId } = await tx.weddingDocument.delete({ where: { id } });
      // El fichero se quita del almacenamiento en el siguiente repaso, si no
      // lo usa nada más.
      await tx.weddingFilePurge.createMany({
        data: [{ fileId }],
        skipDuplicates: true,
      });
    });
  }

  async sign(
    documentId: string,
    userId: string,
    data: {
      status: 'SIGNED' | 'DECLINED';
      ipAddress: string | null;
      userAgent: string | null;
      documentHash: string | null;
    },
  ) {
    await this.prisma.weddingDocumentSignature.update({
      where: { documentId_userId: { documentId, userId } },
      data: { ...data, signedAt: new Date() },
    });
  }

  async fileExists(fileId: string, ownerUserId?: string) {
    const n = await this.prisma.storedFile.count({
      where: {
        id: fileId,
        deletedAt: null,
        status: 'READY',
        ...(ownerUserId ? { ownerUserId } : {}),
      },
    });
    return n > 0;
  }
}
