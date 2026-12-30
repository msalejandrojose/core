import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type {
  BudgetVersion,
  WeddingBudgetVersionRepositoryPort,
} from '../../application/ports/wedding-budget-version-repository.port';
import type { VersionTweaks } from '../../domain/services/couple-budget';
import type { OfferContent } from '../../application/ports/wedding-offer-repository.port';
import { savedQuote } from './prisma-wedding-offer.repository';

const include = {
  picks: { select: { budgetItemId: true, quoteId: true } },
} satisfies Prisma.WeddingBudgetVersionInclude;

type Row = Prisma.WeddingBudgetVersionGetPayload<{ include: typeof include }>;

const toVersion = (r: Row): BudgetVersion => ({
  id: r.id,
  weddingId: r.weddingId,
  name: r.name,
  chosenAt: r.chosenAt,
  guests: r.guests,
  leftOut: Array.isArray(r.leftOut)
    ? r.leftOut.filter((x): x is string => typeof x === 'string')
    : [],
  picks: new Map(r.picks.map((p) => [p.budgetItemId, p.quoteId])),
});

const toPicks = (picks: Map<string, string | null>) =>
  [...picks].map(([budgetItemId, quoteId]) => ({ budgetItemId, quoteId }));

@Injectable()
export class PrismaWeddingBudgetVersionRepository implements WeddingBudgetVersionRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async list(weddingId: string): Promise<BudgetVersion[]> {
    const rows = await this.prisma.weddingBudgetVersion.findMany({
      where: { weddingId },
      include,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toVersion);
  }

  async find(id: string): Promise<BudgetVersion | null> {
    const r = await this.prisma.weddingBudgetVersion.findUnique({
      where: { id },
      include,
    });
    return r && toVersion(r);
  }

  async create(
    weddingId: string,
    data: {
      name: string;
      picks: Map<string, string | null>;
      chosenAt: Date | null;
    } & VersionTweaks,
  ): Promise<string> {
    const { id } = await this.prisma.weddingBudgetVersion.create({
      data: {
        weddingId,
        name: data.name,
        chosenAt: data.chosenAt,
        guests: data.guests,
        leftOut: data.leftOut,
        picks: { create: toPicks(data.picks) },
      },
      select: { id: true },
    });
    return id;
  }

  async save(
    id: string,
    data: { name: string; picks: Map<string, string | null> } & VersionTweaks,
  ): Promise<void> {
    await this.prisma.weddingBudgetVersion.update({
      where: { id },
      data: {
        name: data.name,
        guests: data.guests,
        leftOut: data.leftOut,
        picks: { deleteMany: {}, create: toPicks(data.picks) },
      },
    });
  }

  async choose(weddingId: string, id: string, at: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.weddingBudgetVersion.updateMany({
        where: { weddingId, id: { not: id } },
        data: { chosenAt: null },
      }),
      this.prisma.weddingBudgetVersion.update({
        where: { id },
        data: { chosenAt: at },
      }),
    ]);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.weddingBudgetVersion.deleteMany({ where: { id } });
  }

  async setTarget(weddingId: string, cents: number | null): Promise<void> {
    await this.prisma.wedding.update({
      where: { id: weddingId },
      data: { budgetTargetCents: cents },
    });
  }

  saveOffer(
    weddingId: string,
    offer: { id: string; title: string } & OfferContent,
  ): Promise<string | null> {
    return this.prisma.$transaction(
      async (tx) => {
        // La pareja puede abrir el enlace en los dos móviles a la vez.
        await tx.$queryRaw`SELECT id FROM wedding_venue_offer WHERE id = ${offer.id} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM wedding WHERE id = ${weddingId} FOR UPDATE`;
        const saved = await tx.weddingQuote.findUnique({
          where: { offerId: offer.id },
          select: { id: true, budgetItem: { select: { weddingId: true } } },
        });
        if (saved)
          return saved.budgetItem.weddingId === weddingId ? saved.id : null;
        const item =
          (await tx.weddingBudgetItem.findFirst({
            where: { weddingId, isVenue: true },
            orderBy: { sortOrder: 'asc' },
            select: { id: true },
          })) ??
          (await tx.weddingBudgetItem.create({
            data: {
              weddingId,
              name: 'Finca',
              isVenue: true,
              byCouple: true,
              sortOrder: 0,
            },
            select: { id: true },
          }));
        const { id } = await tx.weddingQuote.create({
          data: {
            budgetItemId: item.id,
            offerId: offer.id,
            byCouple: true,
            title: offer.title,
            ...savedQuote(offer),
          },
          select: { id: true },
        });
        return id;
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }
}
