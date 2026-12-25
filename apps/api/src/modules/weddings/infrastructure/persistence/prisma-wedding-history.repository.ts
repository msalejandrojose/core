import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type {
  ChangeAuthor,
  ChangeFilter,
  ChangeRow,
  ChangeTotals,
  WeddingHistoryRepositoryPort,
} from '../../application/ports/wedding-history-repository.port';
import type { ChangeEntry } from '../../domain/services/history';
import { clip } from '../../domain/services/notices';

const MAX = 500;
const text = (v: string | null | undefined) => (v ? clip(v, MAX) : null);

const whereOf = (f: ChangeFilter) => ({
  weddingId: f.weddingId,
  role: { in: f.roles },
  OR: f.sections.map((section) => ({
    section,
    createdAt: { gte: f.since?.[section] },
  })),
});

@Injectable()
export class PrismaWeddingHistoryRepository implements WeddingHistoryRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async add(
    weddingId: string,
    author: ChangeAuthor,
    entries: ChangeEntry[],
    at: Date,
  ): Promise<void> {
    await this.prisma.weddingChange.createMany({
      data: entries.map((e) => ({
        weddingId,
        userId: author.userId,
        actorName: clip(author.name, 200),
        role: author.role,
        section: e.section,
        kind: e.kind ?? 'CHANGE',
        action: clip(e.action, MAX),
        before: text(e.before),
        after: text(e.after),
        createdAt: at,
      })),
    });
  }

  async list(
    filter: ChangeFilter,
    page: { cursor: string | null; limit: number },
  ): Promise<ChangeRow[]> {
    return this.prisma.weddingChange.findMany({
      where: whereOf(filter),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page.limit,
      ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
      omit: { weddingId: true, userId: true },
    });
  }

  async totals(filter: ChangeFilter, since: Date): Promise<ChangeTotals> {
    const where = { ...whereOf(filter), createdAt: { gte: since } };
    const [kinds, people] = await Promise.all([
      this.prisma.weddingChange.groupBy({
        by: ['kind'],
        where,
        _count: { _all: true },
      }),
      this.prisma.weddingChange.groupBy({
        by: ['role', 'userId', 'actorName'],
        where,
      }),
    ]);
    const count = (kind: string) =>
      kinds.find((k) => k.kind === kind)?._count._all ?? 0;
    return {
      changes: count('CHANGE'),
      deliveries: count('DELIVERY'),
      downloads: count('DOWNLOAD'),
      people: new Set(people.map((p) => p.userId ?? p.actorName)).size,
    };
  }
}
