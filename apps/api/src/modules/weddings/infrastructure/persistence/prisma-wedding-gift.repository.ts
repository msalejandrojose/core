import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import { giftKey } from '../../domain/services/gifts';
import type {
  Contribution,
  Gift,
  GiftData,
  GiftSettings,
  NewContribution,
  NotedGift,
  WeddingGiftRepositoryPort,
} from '../../application/ports/wedding-gift-repository.port';

const settingsSelect = {
  intro: true,
  accountHolder: true,
  iban: true,
  acceptsBizum: true,
  bizumPhone: true,
  showProgress: true,
} satisfies Prisma.WeddingGiftListSelect;

const giftSelect = {
  id: true,
  kind: true,
  name: true,
  note: true,
  priceCents: true,
  shopUrl: true,
  photoKey: true,
  thumbKey: true,
} satisfies Prisma.WeddingGiftSelect;

const ORDER = [
  { sortOrder: 'asc' },
  { createdAt: 'asc' },
  { id: 'asc' },
] satisfies Prisma.WeddingGiftOrderByWithRelationInput[];

const DEFAULTS: GiftSettings = {
  intro: null,
  accountHolder: null,
  iban: null,
  acceptsBizum: false,
  bizumPhone: null,
  showProgress: true,
};

@Injectable()
export class PrismaWeddingGiftRepository implements WeddingGiftRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async settings(weddingId: string): Promise<GiftSettings> {
    const row = await this.prisma.weddingGiftList.findUnique({
      where: { weddingId },
      select: settingsSelect,
    });
    return row ?? { ...DEFAULTS };
  }

  async saveSettings(
    weddingId: string,
    data: Partial<GiftSettings>,
  ): Promise<void> {
    await this.prisma.weddingGiftList.upsert({
      where: { weddingId },
      create: { weddingId, ...data },
      update: data,
    });
  }

  gifts(weddingId: string): Promise<Gift[]> {
    return this.prisma.weddingGift.findMany({
      where: { weddingId },
      orderBy: ORDER,
      select: giftSelect,
    });
  }

  async createGift(weddingId: string, data: GiftData): Promise<string> {
    const last = await this.prisma.weddingGift.aggregate({
      where: { weddingId },
      _max: { sortOrder: true },
    });
    const { id } = await this.prisma.weddingGift.create({
      data: { ...data, weddingId, sortOrder: (last._max.sortOrder ?? -1) + 1 },
      select: { id: true },
    });
    return id;
  }

  async updateGift(
    id: string,
    data: Partial<GiftData & Pick<Gift, 'photoKey' | 'thumbKey'>>,
  ): Promise<void> {
    await this.prisma.weddingGift.update({ where: { id }, data });
  }

  async moveGiftFirst(weddingId: string, id: string): Promise<void> {
    const first = await this.prisma.weddingGift.aggregate({
      where: { weddingId },
      _min: { sortOrder: true },
    });
    await this.prisma.weddingGift.update({
      where: { id },
      data: { sortOrder: (first._min.sortOrder ?? 0) - 1 },
    });
  }

  async deleteGift(id: string): Promise<boolean> {
    const { count } = await this.prisma.weddingGift.deleteMany({
      where: { id, contributions: { none: {} } },
    });
    return count > 0;
  }

  async contributions(weddingId: string): Promise<Contribution[]> {
    const rows = await this.prisma.weddingGiftContribution.findMany({
      where: { weddingId },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      include: {
        group: {
          select: {
            contactPhone: true,
            guests: {
              where: { phone: { not: null } },
              select: { phone: true },
              take: 1,
            },
          },
        },
      },
    });
    return rows.map(({ group, ...r }) => ({
      id: r.id,
      giftId: r.giftId,
      thing: r.thing,
      groupId: r.groupId,
      phone: group?.contactPhone ?? group?.guests[0]?.phone ?? null,
      fromName: r.fromName,
      message: r.message,
      amountCents: r.amountCents,
      method: r.method,
      receivedAt: r.receivedAt,
      askedAt: r.askedAt,
      thankedAt: r.thankedAt,
      createdAt: r.createdAt,
    }));
  }

  give(
    weddingId: string,
    giftId: string,
    data: NewContribution,
    check: (gift: Gift, given: { amountCents: number | null }[]) => void,
  ): Promise<string | null> {
    return this.prisma.$transaction(
      async (tx) => {
        // Dos invitados a la vez: el segundo espera y ve lo del primero.
        await tx.$queryRaw`SELECT id FROM wedding_gift WHERE id = ${giftId} FOR UPDATE`;
        const gift = await tx.weddingGift.findFirst({
          where: { id: giftId, weddingId },
          select: giftSelect,
        });
        if (!gift) return null;
        check(
          gift,
          await tx.weddingGiftContribution.findMany({
            where: { giftId },
            select: { amountCents: true },
          }),
        );
        const { id } = await tx.weddingGiftContribution.create({
          data: { ...data, weddingId, giftId },
          select: { id: true },
        });
        return id;
      },
      // Tras la espera hay que leer lo último, no la foto del principio.
      { isolationLevel: 'ReadCommitted' },
    );
  }

  async note(weddingId: string, data: NotedGift, at: Date): Promise<string> {
    const { id } = await this.prisma.weddingGiftContribution.create({
      data: { ...data, weddingId, receivedAt: at },
      select: { id: true },
    });
    return id;
  }

  async updateNoted(
    weddingId: string,
    id: string,
    data: NotedGift,
  ): Promise<boolean> {
    const { count } = await this.prisma.weddingGiftContribution.updateMany({
      where: { id, weddingId, giftId: null },
      data,
    });
    return count > 0;
  }

  async givers(weddingId: string): Promise<{ id: string; name: string }[]> {
    return this.prisma.weddingGuestGroup.findMany({
      where: {
        weddingId,
        OR: [
          { guests: { none: {} } },
          { guests: { some: { rsvpStatus: { not: 'DECLINED' } } } },
        ],
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async updateContribution(
    id: string,
    data: Partial<Pick<Contribution, 'receivedAt' | 'askedAt' | 'thankedAt'>>,
  ): Promise<void> {
    await this.prisma.weddingGiftContribution.updateMany({
      where: { id },
      data,
    });
  }

  deleteContribution(id: string, pendingOnly: boolean): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.weddingGiftContribution.deleteMany({
        where: { id, ...(pendingOnly && { receivedAt: null }) },
      });
      if (count)
        await tx.weddingNotice.deleteMany({ where: { key: giftKey(id) } });
      return count > 0;
    });
  }
}
