import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type {
  QuoteReading,
  ReadingResult,
  WeddingQuoteReadingRepositoryPort,
} from '../../application/ports/wedding-quote-reading-repository.port';
import type {
  QuoteDetails,
  ReadingProblem,
  ReadingStatus,
} from '../../domain/services/quote-details';

const include = {
  budgetItem: { select: { id: true, name: true, weddingId: true } },
  file: {
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      storageKey: true,
    },
  },
} satisfies Prisma.WeddingQuoteReadingInclude;

type Row = Prisma.WeddingQuoteReadingGetPayload<{ include: typeof include }>;

const toReading = (r: Row): QuoteReading => ({
  id: r.id,
  item: r.budgetItem,
  file: r.file,
  userId: r.userId,
  status: r.status as ReadingStatus,
  attempts: r.attempts,
  problem: r.problem as ReadingProblem | null,
  details: r.details as unknown as QuoteDetails | null,
});

/** En la cola, o a medias desde hace demasiado. */
const waiting = (stuckBefore: Date) =>
  ({
    OR: [
      { status: 'QUEUED' },
      { status: 'READING', startedAt: { lt: stuckBefore } },
    ],
  }) satisfies Prisma.WeddingQuoteReadingWhereInput;

@Injectable()
export class PrismaWeddingQuoteReadingRepository implements WeddingQuoteReadingRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async list(budgetItemId: string) {
    const rows = await this.prisma.weddingQuoteReading.findMany({
      where: { budgetItemId, status: { not: 'DONE' } },
      include,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toReading);
  }

  async find(id: string) {
    const r = await this.prisma.weddingQuoteReading.findFirst({
      where: { id, status: { not: 'DONE' } },
      include,
    });
    return r && toReading(r);
  }

  async create(budgetItemId: string, userId: string, fileIds: string[]) {
    // Con su hora cada uno, salen en el orden en que los subieron.
    const now = Date.now();
    await this.prisma.weddingQuoteReading.createMany({
      data: fileIds.map((fileId, i) => ({
        budgetItemId,
        userId,
        fileId,
        createdAt: new Date(now + i),
      })),
    });
  }

  countSince(weddingId: string, since: Date) {
    return this.prisma.weddingQuoteReading.count({
      where: { budgetItem: { weddingId }, createdAt: { gte: since } },
    });
  }

  async next(stuckBefore: Date) {
    const r = await this.prisma.weddingQuoteReading.findFirst({
      where: waiting(stuckBefore),
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    return r?.id ?? null;
  }

  async claim(id: string, now: Date, stuckBefore: Date) {
    const { count } = await this.prisma.weddingQuoteReading.updateMany({
      where: { id, ...waiting(stuckBefore) },
      data: { status: 'READING', startedAt: now, attempts: { increment: 1 } },
    });
    return count > 0;
  }

  async finish(id: string, result: ReadingResult) {
    // Si entretanto lo han quitado, no vuelve a salir.
    await this.prisma.weddingQuoteReading.updateMany({
      where: { id, status: 'READING' },
      data: {
        status: result.status,
        problem: result.status === 'FAILED' ? result.problem : null,
        details:
          result.status === 'READ'
            ? (result.details as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
      },
    });
  }

  async reset(id: string) {
    await this.prisma.weddingQuoteReading.updateMany({
      where: { id, status: 'FAILED' },
      data: { status: 'QUEUED', attempts: 0, problem: null },
    });
  }

  async close(id: string) {
    const { count } = await this.prisma.weddingQuoteReading.updateMany({
      where: { id, status: { not: 'DONE' } },
      data: { status: 'DONE', details: Prisma.DbNull },
    });
    return count > 0;
  }

  async purge(before: Date) {
    const where = {
      status: 'DONE',
      createdAt: { lt: before },
    } satisfies Prisma.WeddingQuoteReadingWhereInput;
    const rows = await this.prisma.weddingQuoteReading.findMany({
      where,
      select: { id: true, fileId: true },
      take: 200,
    });
    await this.prisma.weddingQuoteReading.deleteMany({
      where: { id: { in: rows.map((r) => r.id) } },
    });
    return rows.map((r) => r.fileId);
  }
}
