import { Injectable } from '@nestjs/common';
import type { WeekSlot } from '../../domain/services/week-template';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { ActivityKind } from '../../domain/entities/performance.entity';
import type {
  ActualSession,
  Plan,
  PlanLoad,
  PlannedSession,
} from '../../domain/entities/plan.entity';
import type {
  CompletionData,
  PlannedSessionData,
  BrioPlanRepositoryPort,
  SavePlanData,
} from '../../application/ports/brio-plan-repository.port';
import { toDateOnly, toDay } from './brio.mapper';

interface PlanRow {
  id: string;
  name: string;
  raceDate: Date | null;
  raceDistanceM: number | null;
  targetTimeSec: number | null;
  notes: string | null;
  isActive: boolean;
}

function toPlan(row: PlanRow): Plan {
  return {
    id: row.id,
    name: row.name,
    raceDate: row.raceDate ? toDay(row.raceDate) : null,
    raceDistanceM: row.raceDistanceM,
    targetTimeSec: row.targetTimeSec,
    notes: row.notes,
    isActive: row.isActive,
  };
}

interface PlannedRow {
  id: string;
  planId: string | null;
  day: Date;
  kind: string;
  templateCode: string | null;
  title: string;
  load: string;
  startTime: string | null;
  plannedDurationMin: number | null;
  plannedDistanceM: number | null;
  targetPaceSecPerKm: number | null;
  structure: unknown;
  notes: string | null;
  completedAt: Date | null;
  completedSessionId: string | null;
  actualNotes: string | null;
  skipped: boolean;
  position: number;
}

function toPlanned(row: PlannedRow): PlannedSession {
  const structure = row.structure;
  return {
    id: row.id,
    planId: row.planId,
    day: toDay(row.day),
    kind: row.kind as ActivityKind,
    templateCode: row.templateCode,
    title: row.title,
    load: row.load as PlanLoad,
    startTime: row.startTime,
    plannedDurationMin: row.plannedDurationMin,
    plannedDistanceM: row.plannedDistanceM,
    targetPaceSecPerKm: row.targetPaceSecPerKm,
    structure:
      structure && typeof structure === 'object' && !Array.isArray(structure)
        ? (structure as Record<string, unknown>)
        : null,
    notes: row.notes,
    completedAt: row.completedAt,
    completedSessionId: row.completedSessionId,
    actualNotes: row.actualNotes,
    skipped: row.skipped,
    position: row.position,
  };
}

/** En una columna JSON, `null` de JS no es NULL de SQL. */
const json = (value: Record<string, unknown> | null) =>
  value === null ? Prisma.DbNull : (value as Prisma.InputJsonObject);

@Injectable()
export class PrismaBrioPlanRepository implements BrioPlanRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findActivePlan(userId: string): Promise<Plan | null> {
    const row = await this.prisma.brioPlan.findFirst({
      where: { userId, isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    return row ? toPlan(row) : null;
  }

  async saveActivePlan(userId: string, data: SavePlanData): Promise<Plan> {
    const values = {
      ...data,
      raceDate: data.raceDate ? toDateOnly(data.raceDate) : null,
    };
    const active = await this.prisma.brioPlan.findFirst({
      where: { userId, isActive: true },
      select: { id: true },
    });
    const row = active
      ? await this.prisma.brioPlan.update({
          where: { id: active.id },
          data: values,
        })
      : await this.prisma.brioPlan.create({ data: { userId, ...values } });
    return toPlan(row);
  }

  async archiveActivePlan(userId: string): Promise<boolean> {
    const { count } = await this.prisma.brioPlan.updateMany({
      where: { userId, isActive: true },
      data: { isActive: false },
    });
    return count > 0;
  }

  async plannedBetween(
    userId: string,
    from: string,
    to: string,
  ): Promise<PlannedSession[]> {
    const rows = await this.prisma.brioPlannedSession.findMany({
      where: { userId, day: { gte: toDateOnly(from), lte: toDateOnly(to) } },
      orderBy: [{ day: 'asc' }, { position: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toPlanned);
  }

  async findPlanned(
    userId: string,
    day: string,
  ): Promise<PlannedSession | null> {
    const row = await this.prisma.brioPlannedSession.findFirst({
      where: { userId, day: toDateOnly(day) },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
    return row ? toPlanned(row) : null;
  }

  async findPlannedById(
    userId: string,
    id: string,
  ): Promise<PlannedSession | null> {
    const row = await this.prisma.brioPlannedSession.findFirst({
      where: { id, userId },
    });
    return row ? toPlanned(row) : null;
  }

  async upsertPlanned(
    userId: string,
    day: string,
    planId: string | null,
    data: PlannedSessionData,
  ): Promise<PlannedSession> {
    const first = await this.prisma.brioPlannedSession.findFirst({
      where: { userId, day: toDateOnly(day) },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, kind: true },
    });
    if (!first) return this.addPlanned(userId, day, planId, data);
    const row = await this.prisma.brioPlannedSession.update({
      where: { id: first.id },
      data: {
        ...this.values(data, planId),
        ...this.resetIfOtherKind(first.kind, data.kind),
      },
    });
    return toPlanned(row);
  }

  async addPlanned(
    userId: string,
    day: string,
    planId: string | null,
    data: PlannedSessionData,
  ): Promise<PlannedSession> {
    const last = await this.prisma.brioPlannedSession.findFirst({
      where: { userId, day: toDateOnly(day) },
      orderBy: { position: 'desc' },
      select: { position: true },
    });
    const row = await this.prisma.brioPlannedSession.create({
      data: {
        userId,
        day: toDateOnly(day),
        position: last ? last.position + 1 : 0,
        ...this.values(data, planId),
      },
    });
    return toPlanned(row);
  }

  async updatePlannedById(
    userId: string,
    id: string,
    data: PlannedSessionData,
  ): Promise<PlannedSession | null> {
    const current = await this.prisma.brioPlannedSession.findFirst({
      where: { id, userId },
      select: { kind: true, planId: true },
    });
    if (!current) return null;
    const row = await this.prisma.brioPlannedSession.update({
      where: { id },
      data: {
        ...this.values(data, current.planId),
        ...this.resetIfOtherKind(current.kind, data.kind),
      },
    });
    return toPlanned(row);
  }

  async deletePlanned(userId: string, day: string): Promise<boolean> {
    const { count } = await this.prisma.brioPlannedSession.deleteMany({
      where: { userId, day: toDateOnly(day) },
    });
    return count > 0;
  }

  async deletePlannedById(userId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.brioPlannedSession.deleteMany({
      where: { id, userId },
    });
    return count > 0;
  }

  async setCompletion(
    userId: string,
    day: string,
    data: CompletionData,
  ): Promise<PlannedSession | null> {
    const first = await this.findPlanned(userId, day);
    return first ? this.setCompletionById(userId, first.id, data) : null;
  }

  async setCompletionById(
    userId: string,
    id: string,
    data: CompletionData,
  ): Promise<PlannedSession | null> {
    const { count } = await this.prisma.brioPlannedSession.updateMany({
      where: { id, userId },
      data,
    });
    return count ? this.findPlannedById(userId, id) : null;
  }

  private values(data: PlannedSessionData, planId: string | null) {
    return { ...data, planId, structure: json(data.structure) };
  }

  /**
   * Cambiar el tipo de sesión borra su check (ya no es la misma); retocar la
   * hora, la duración o el nombre lo conserva.
   */
  private resetIfOtherKind(before: string, after: string) {
    return before !== after
      ? {
          completedAt: null,
          completedSessionId: null,
          actualNotes: null,
          skipped: false,
        }
      : {};
  }

  async actualsBetween(
    userId: string,
    from: string,
    to: string,
  ): Promise<ActualSession[]> {
    const rows = await this.prisma.brioActivitySession.findMany({
      where: {
        userId,
        loggedOn: { gte: toDateOnly(from), lte: toDateOnly(to) },
      },
      orderBy: { startedAt: 'asc' },
      select: {
        id: true,
        loggedOn: true,
        durationSec: true,
        distanceM: true,
        activityType: { select: { kind: true, name: true, code: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      day: toDay(r.loggedOn),
      kind: r.activityType.kind,
      code: r.activityType.code ?? null,
      title: r.activityType.name,
      durationSec: r.durationSec,
      distanceM: r.distanceM,
    }));
  }

  async getWeekSlots(userId: string): Promise<WeekSlot[]> {
    const row = await this.prisma.brioWeekTemplate.findUnique({
      where: { userId },
      select: { slots: true },
    });
    return Array.isArray(row?.slots)
      ? (row.slots as unknown as WeekSlot[])
      : [];
  }

  async saveWeekSlots(userId: string, slots: WeekSlot[]): Promise<WeekSlot[]> {
    const value = slots as unknown as Prisma.InputJsonArray;
    await this.prisma.brioWeekTemplate.upsert({
      where: { userId },
      create: { userId, slots: value },
      update: { slots: value },
    });
    return slots;
  }
}
