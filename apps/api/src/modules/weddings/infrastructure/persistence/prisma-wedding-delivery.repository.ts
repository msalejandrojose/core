import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type {
  ChangeNotice,
  DeliveryRow,
  DeliveryWedding,
  WeddingDeliveryRepositoryPort,
} from '../../application/ports/wedding-delivery-repository.port';
import type {
  DeliveryData,
  DeliveryFact,
  DeliveryKind,
} from '../../domain/services/deliveries';
import type { WeddingScope } from '../../domain/services/wedding-actor';

const toJson = (facts: DeliveryFact[]) =>
  facts as unknown as Prisma.InputJsonValue;

const nameOf = (u: { firstName: string | null; email: string } | null) =>
  u ? u.firstName || u.email : null;

@Injectable()
export class PrismaWeddingDeliveryRepository implements WeddingDeliveryRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async rows(weddingIds: string[]): Promise<DeliveryRow[]> {
    const rows = await this.prisma.weddingDelivery.findMany({
      where: { weddingId: { in: weddingIds } },
      include: {
        deliveredBy: { select: { firstName: true, email: true } },
        acknowledgedBy: { select: { firstName: true, email: true } },
      },
    });
    return rows.map((r) => ({
      weddingId: r.weddingId,
      kind: r.kind,
      dueDate: r.dueDate,
      deliveredAt: r.deliveredAt,
      firstDeliveredAt: r.firstDeliveredAt,
      deliveredBy: nameOf(r.deliveredBy),
      snapshot: r.snapshot as unknown as DeliveryFact[] | null,
      acknowledgedAt: r.acknowledgedAt,
      acknowledgedBy: nameOf(r.acknowledgedBy),
      changeNotifiedAt: r.changeNotifiedAt,
      notifiedRevision: r.notifiedRevision,
    }));
  }

  async data(weddingIds: string[]): Promise<Map<string, DeliveryData>> {
    const where = { weddingId: { in: weddingIds } };
    const [guests, menus, tables] = await Promise.all([
      this.prisma.weddingGuest.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          weddingId: true,
          firstName: true,
          lastName: true,
          ageGroup: true,
          group: { select: { name: true } },
          rsvpStatus: true,
          dietaryNotes: true,
          diet: true,
          isPregnant: true,
          severeAllergy: true,
          menuId: true,
          tableId: true,
          allergens: { select: { allergen: { select: { name: true } } } },
        },
      }),
      this.prisma.weddingMenu.findMany({
        where,
        select: { id: true, name: true, weddingId: true },
      }),
      this.prisma.weddingTable.findMany({
        where,
        select: { id: true, name: true, weddingId: true },
      }),
    ]);
    const out = new Map<string, DeliveryData>(
      weddingIds.map((id) => [id, { guests: [], menus: [], tables: [] }]),
    );
    for (const { weddingId, allergens, group, ...g } of guests)
      out.get(weddingId)!.guests.push({
        ...g,
        groupName: group.name,
        allergens: allergens.map((a) => a.allergen),
      });
    for (const m of menus) if (m.weddingId) out.get(m.weddingId)!.menus.push(m);
    for (const t of tables) out.get(t.weddingId)!.tables.push(t);
    return out;
  }

  async upcoming(
    scope: WeddingScope,
    from: Date,
    to: Date,
    limit: number,
  ): Promise<DeliveryWedding[]> {
    const rows = await this.prisma.wedding.findMany({
      where: {
        status: 'BOOKED',
        deletedAt: null,
        date: { gte: from, lte: to },
        ...(scope.all
          ? {}
          : {
              OR: [
                { venueId: { in: scope.venueIds } },
                { id: { in: scope.weddingIds } },
              ],
            }),
      },
      orderBy: { date: 'asc' },
      take: limit,
      select: {
        id: true,
        title: true,
        date: true,
        venue: { select: { name: true } },
      },
    });
    return rows.map(({ venue, ...w }) => ({
      ...w,
      venueName: venue?.name ?? null,
    }));
  }

  async setDueDate(
    weddingId: string,
    kind: DeliveryKind,
    dueDate: Date | null,
  ): Promise<void> {
    await this.ensureRow(weddingId, kind);
    await this.prisma.weddingDelivery.updateMany({
      where: { weddingId, kind },
      data: { dueDate },
    });
  }

  async deliver(
    weddingId: string,
    kind: DeliveryKind,
    by: string,
    snapshot: DeliveryFact[],
    at: Date,
  ): Promise<void> {
    await this.ensureRow(weddingId, kind);
    await this.prisma.$transaction([
      this.prisma.weddingDelivery.updateMany({
        where: {
          weddingId,
          kind,
          deliveredAt: null,
          snapshot: { equals: Prisma.DbNull },
        },
        data: { snapshot: toJson(snapshot), firstDeliveredAt: at },
      }),
      this.prisma.weddingDelivery.updateMany({
        where: { weddingId, kind, deliveredAt: null },
        data: { deliveredAt: at, deliveredById: by },
      }),
    ]);
  }

  /** `upsert` falla si dos peticiones crean la fila a la vez; esto no. */
  private async ensureRow(
    weddingId: string,
    kind: DeliveryKind,
  ): Promise<void> {
    await this.prisma.weddingDelivery.createMany({
      data: [{ weddingId, kind }],
      skipDuplicates: true,
    });
  }

  async reopen(weddingId: string, kind: DeliveryKind): Promise<void> {
    await this.prisma.weddingDelivery.updateMany({
      where: { weddingId, kind },
      data: { deliveredAt: null, deliveredById: null },
    });
  }

  async acknowledge(
    weddingId: string,
    kind: DeliveryKind,
    by: string,
    snapshot: DeliveryFact[],
    at: Date,
  ): Promise<void> {
    await this.prisma.weddingDelivery.updateMany({
      where: { weddingId, kind, snapshot: { not: Prisma.DbNull } },
      data: {
        snapshot: toJson(snapshot),
        acknowledgedAt: at,
        acknowledgedById: by,
        changeNotifiedAt: null,
        notifiedRevision: null,
      },
    });
  }

  async claimChangeNotice(
    weddingId: string,
    kind: DeliveryKind,
    last: Date | null,
    notice: ChangeNotice,
  ): Promise<boolean> {
    const { count } = await this.prisma.weddingDelivery.updateMany({
      where: { weddingId, kind, changeNotifiedAt: last },
      data: { changeNotifiedAt: notice.at, notifiedRevision: notice.revision },
    });
    return count > 0;
  }

  async setChangeNotice(
    weddingId: string,
    kind: DeliveryKind,
    notice: ChangeNotice,
  ): Promise<void> {
    await this.prisma.weddingDelivery.updateMany({
      where: { weddingId, kind },
      data: { changeNotifiedAt: notice.at, notifiedRevision: notice.revision },
    });
  }

  async watched(kind: DeliveryKind, from: Date): Promise<string[]> {
    const rows = await this.prisma.weddingDelivery.findMany({
      where: {
        kind,
        snapshot: { not: Prisma.DbNull },
        wedding: { status: 'BOOKED', date: { gte: from } },
      },
      select: { weddingId: true },
    });
    return rows.map((r) => r.weddingId);
  }
}
