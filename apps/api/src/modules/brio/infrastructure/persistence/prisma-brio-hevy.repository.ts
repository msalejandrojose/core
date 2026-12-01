import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { MuscleWeight } from '../../domain/entities/performance.entity';
import type {
  HevyConnection,
  ImportedWorkoutItem,
  ImportedWorkoutOutcome,
  PlannedForHevy,
  BrioHevyRepositoryPort,
  StrengthSessionWithSets,
} from '../../application/ports/hevy.port';
import { toDateOnly, toDay } from './brio.mapper';

/** Entrenos por tanda al importar (una transacción corta por tanda). */
const IMPORT_CHUNK = 50;

/** Margen para dar por «el mismo entreno» a dos sesiones casi a la misma hora. */
const SAME_WORKOUT_SLACK_MS = 15 * 60_000;

@Injectable()
export class PrismaBrioHevyRepository implements BrioHevyRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async getConnection(userId: string): Promise<HevyConnection | null> {
    return this.prisma.brioHevyConnection.findUnique({
      where: { userId },
      select: {
        apiKeyEnc: true,
        username: true,
        lastSyncAt: true,
        lastSyncCount: true,
        lastError: true,
      },
    });
  }

  async saveConnection(
    userId: string,
    data: { apiKeyEnc: string; username: string | null },
  ): Promise<void> {
    await this.prisma.brioHevyConnection.upsert({
      where: { userId },
      // Una clave nueva puede ser de otra cuenta: se vuelve a importar entero.
      update: {
        ...data,
        lastSyncAt: null,
        lastSyncCount: null,
        lastError: null,
      },
      create: { userId, ...data },
    });
  }

  async deleteConnection(userId: string): Promise<void> {
    await this.prisma.brioHevyConnection.deleteMany({ where: { userId } });
  }

  async markSync(
    userId: string,
    data: {
      lastSyncAt?: Date;
      lastSyncCount?: number;
      lastError: string | null;
    },
  ): Promise<void> {
    await this.prisma.brioHevyConnection.updateMany({
      where: { userId },
      data,
    });
  }

  countImported(userId: string): Promise<number> {
    return this.prisma.brioActivitySession.count({
      where: { userId, source: 'HEVY' },
    });
  }

  links(userId: string): Promise<{ templateId: string; exerciseId: string }[]> {
    return this.prisma.brioHevyExerciseLink.findMany({
      where: { userId },
      select: { templateId: true, exerciseId: true },
    });
  }

  async saveLink(
    userId: string,
    templateId: string,
    exerciseId: string,
  ): Promise<void> {
    await this.prisma.brioHevyExerciseLink.upsert({
      where: { userId_templateId: { userId, templateId } },
      update: { exerciseId },
      create: { userId, templateId, exerciseId },
    });
  }

  async catalog(): Promise<{ id: string; code: string }[]> {
    const rows = await this.prisma.brioExercise.findMany({
      where: { ownerUserId: null, isArchived: false, code: { not: null } },
      select: { id: true, code: true },
    });
    return rows.map((r) => ({ id: r.id, code: r.code! }));
  }

  async ensureOwnExercise(
    userId: string,
    data: { name: string; isBodyweight: boolean; muscles: MuscleWeight[] },
  ): Promise<string> {
    const name = data.name.slice(0, 120);
    const found = await this.prisma.brioExercise.findFirst({
      where: { ownerUserId: userId, name },
      select: { id: true },
    });
    if (found) return found.id;
    const row = await this.prisma.brioExercise.create({
      data: {
        name,
        isCompound: data.muscles.length > 1,
        isBodyweight: data.isBodyweight,
        ownerUserId: userId,
        muscles: { create: data.muscles },
      },
      select: { id: true },
    });
    return row.id;
  }

  async strengthType(
    userId: string,
  ): Promise<{ id: string; met: number } | null> {
    const row = await this.prisma.brioActivityType.findFirst({
      where: {
        kind: 'STRENGTH',
        isArchived: false,
        OR: [{ ownerUserId: null }, { ownerUserId: userId }],
      },
      // El del catálogo antes que uno propio, y siempre el mismo.
      orderBy: [{ ownerUserId: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, met: true },
    });
    return row ? { id: row.id, met: Number(row.met) } : null;
  }

  async upsertImportedMany(
    userId: string,
    items: ImportedWorkoutItem[],
  ): Promise<ImportedWorkoutOutcome[]> {
    const out: ImportedWorkoutOutcome[] = [];
    // Por tandas: pocas consultas por tanda, y ninguna transacción enorme.
    for (let i = 0; i < items.length; i += IMPORT_CHUNK)
      out.push(
        ...(await this.upsertChunk(userId, items.slice(i, i + IMPORT_CHUNK))),
      );
    return out;
  }

  /**
   * Importar nunca pisa ni duplica: un entreno que ya está (por su id de Hevy,
   * o porque hay otra sesión —manual, de otro archivo o de la API— que coincide
   * en el tiempo) se deja tal cual. Solo se crean los que faltan.
   */
  private async upsertChunk(
    userId: string,
    items: ImportedWorkoutItem[],
  ): Promise<ImportedWorkoutOutcome[]> {
    const ids = items.map((it) => it.externalId);
    const times = items.map((it) => it.data.startedAt.getTime());
    const from = new Date(Math.min(...times) - SAME_WORKOUT_SLACK_MS);
    const to = new Date(
      Math.max(
        ...items.map(
          (it) => it.data.startedAt.getTime() + it.data.durationSec * 1000,
        ),
      ) + SAME_WORKOUT_SLACK_MS,
    );
    const [byId, nearby] = await Promise.all([
      this.prisma.brioActivitySession.findMany({
        where: { source: 'HEVY', externalId: { in: ids } },
        select: { externalId: true },
      }),
      this.prisma.brioActivitySession.findMany({
        where: { userId, startedAt: { gte: from, lte: to } },
        select: { startedAt: true, durationSec: true },
      }),
    ]);
    const known = new Set(byId.map((e) => e.externalId!));
    // Franjas ocupadas: las que ya había y las que vamos creando en esta tanda.
    const busy = nearby.map((n) => ({
      start: n.startedAt.getTime() - SAME_WORKOUT_SLACK_MS,
      end: n.startedAt.getTime() + n.durationSec * 1000 + SAME_WORKOUT_SLACK_MS,
    }));

    const newSessions: Prisma.BrioActivitySessionCreateManyInput[] = [];
    const newSets: Prisma.BrioStrengthSetCreateManyInput[] = [];
    const out: ImportedWorkoutOutcome[] = [];
    const skipped = { created: false, changed: false, previousDay: null };

    for (const { externalId, data, routineId } of items) {
      const { sets, loggedOn, ...session } = data;
      const start = session.startedAt.getTime();
      const end = start + session.durationSec * 1000;
      if (
        known.has(externalId) ||
        busy.some((b) => start < b.end && b.start < end)
      ) {
        out.push(skipped);
        continue;
      }
      const id = randomUUID();
      newSessions.push({
        id,
        userId,
        source: 'HEVY',
        externalId,
        routineId,
        ...session,
        loggedOn: toDateOnly(loggedOn),
      });
      newSets.push(...sets.map((s) => ({ ...s, sessionId: id, userId })));
      known.add(externalId);
      busy.push({
        start: start - SAME_WORKOUT_SLACK_MS,
        end: end + SAME_WORKOUT_SLACK_MS,
      });
      out.push({ created: true, changed: false, previousDay: null });
    }

    const writes: Prisma.PrismaPromise<unknown>[] = [];
    if (newSessions.length)
      writes.push(
        this.prisma.brioActivitySession.createMany({ data: newSessions }),
      );
    if (newSets.length)
      writes.push(this.prisma.brioStrengthSet.createMany({ data: newSets }));
    if (writes.length) await this.prisma.$transaction(writes);
    return out;
  }

  async deleteImported(
    userId: string,
    externalId: string,
  ): Promise<string | null> {
    const row = await this.prisma.brioActivitySession.findFirst({
      where: { userId, source: 'HEVY', externalId },
      select: { id: true, loggedOn: true },
    });
    if (!row) return null;
    await this.prisma.brioActivitySession.delete({ where: { id: row.id } });
    return toDay(row.loggedOn);
  }

  async recentStrengthSessions(
    userId: string,
    limit: number,
  ): Promise<StrengthSessionWithSets[]> {
    const rows = await this.prisma.brioActivitySession.findMany({
      where: { userId, strengthSets: { some: {} } },
      orderBy: { startedAt: 'desc' },
      take: limit,
      select: {
        id: true,
        loggedOn: true,
        strengthSets: {
          orderBy: [{ exerciseOrder: 'asc' }, { setOrder: 'asc' }],
          include: {
            exercise: {
              select: {
                name: true,
                code: true,
                muscles: { orderBy: { weight: 'desc' }, take: 1 },
              },
            },
          },
        },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      day: toDay(r.loggedOn),
      sets: r.strengthSets.map((s) => ({
        exerciseId: s.exerciseId,
        exerciseOrder: s.exerciseOrder,
        setOrder: s.setOrder,
        weightKg: Number(s.weightKg),
        reps: s.reps,
        rir: s.rir,
        restSec: s.restSec,
        isWarmup: s.isWarmup,
        exerciseName: s.exercise.name,
        exerciseCode: s.exercise.code,
        primaryMuscle: s.exercise.muscles[0]?.muscle ?? null,
      })),
    }));
  }

  async getPlanned(
    userId: string,
    day: string,
  ): Promise<PlannedForHevy | null> {
    // Con varias sesiones el mismo día, la primera (la principal).
    const row = await this.prisma.brioPlannedSession.findFirst({
      where: { userId, day: toDateOnly(day) },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: { kind: true, title: true, templateCode: true, structure: true },
    });
    if (!row) return null;
    return {
      kind: row.kind,
      title: row.title,
      templateCode: row.templateCode,
      structure:
        row.structure && typeof row.structure === 'object'
          ? (row.structure as Record<string, unknown>)
          : null,
    };
  }

  async savePlannedStructure(
    userId: string,
    day: string,
    structure: Record<string, unknown>,
  ): Promise<void> {
    const first = await this.prisma.brioPlannedSession.findFirst({
      where: { userId, day: toDateOnly(day) },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: { id: true },
    });
    if (!first) return;
    await this.prisma.brioPlannedSession.update({
      where: { id: first.id },
      data: { structure: structure as Prisma.InputJsonValue },
    });
  }
}
