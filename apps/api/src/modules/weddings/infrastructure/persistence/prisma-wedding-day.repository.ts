import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type {
  DayEvent,
  DayItem,
  DayLink,
  DaySupplier,
  NewDayEvent,
  WeddingDayRepositoryPort,
} from '../../application/ports/wedding-day-repository.port';
import type { DayChange } from '../../domain/services/day';

@Injectable()
export class PrismaWeddingDayRepository implements WeddingDayRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  items(weddingId: string): Promise<DayItem[]> {
    return this.prisma.weddingTimelineItem.findMany({
      where: { weddingId },
      orderBy: [{ startsAt: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        title: true,
        description: true,
        startsAt: true,
        endsAt: true,
        startedAt: true,
        finishedAt: true,
        delayMin: true,
        location: true,
        responsible: true,
        visibleToCouple: true,
        space: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true } },
      },
    });
  }

  async suppliers(weddingId: string): Promise<DaySupplier[]> {
    const rows = await this.prisma.weddingSupplier.findMany({
      where: {
        OR: [
          { timelineItems: { some: { weddingId } } },
          { dayLinks: { some: { weddingId } } },
        ],
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        phone: true,
        dayLinks: {
          where: { weddingId },
          select: { token: true, arrivedAt: true },
        },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      arrivedAt: r.dayLinks[0]?.arrivedAt ?? null,
      token: r.dayLinks[0]?.token ?? null,
    }));
  }

  async events(weddingId: string, limit: number): Promise<DayEvent[]> {
    const rows = await this.prisma.weddingDayEvent.findMany({
      where: { weddingId },
      orderBy: [{ at: 'desc' }, { createdAt: 'desc' }],
      take: limit,
      include: { user: { select: { firstName: true, email: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      label: r.label,
      minutes: r.minutes,
      by: r.user ? r.user.firstName || r.user.email : null,
      at: r.at,
    }));
  }

  async record(
    weddingId: string,
    event: NewDayEvent,
    change: DayChange,
  ): Promise<boolean> {
    const times: Prisma.WeddingTimelineItemUncheckedUpdateManyInput = {};
    if (change.startedAt !== undefined) times.startedAt = change.startedAt;
    if (change.finishedAt !== undefined) times.finishedAt = change.finishedAt;
    return this.once(weddingId, async (tx) => {
      await tx.weddingDayEvent.create({ data: { ...event, weddingId } });
      if (Object.keys(times).length)
        await tx.weddingTimelineItem.updateMany({
          where: { id: change.itemId, weddingId },
          data: times,
        });
      // Suma en la base de datos: dos retrasos a la vez no se pisan.
      if (change.shift)
        await tx.weddingTimelineItem.updateMany({
          where: { id: { in: change.shift.ids }, weddingId, startedAt: null },
          data: { delayMin: { increment: change.shift.minutes } },
        });
    });
  }

  async setLink(
    weddingId: string,
    supplierId: string,
    token: string,
  ): Promise<void> {
    await this.prisma.weddingDayLink.upsert({
      where: { weddingId_supplierId: { weddingId, supplierId } },
      create: { weddingId, supplierId, token },
      update: { token, openedAt: null },
    });
  }

  async findLink(token: string): Promise<DayLink | null> {
    const r = await this.prisma.weddingDayLink.findUnique({
      where: { token },
      select: {
        id: true,
        weddingId: true,
        openedAt: true,
        arrivedAt: true,
        supplier: { select: { id: true, name: true } },
        wedding: {
          select: {
            title: true,
            date: true,
            status: true,
            deletedAt: true,
            venue: { select: { name: true, city: true } },
          },
        },
      },
    });
    if (!r || r.wedding.deletedAt) return null;
    const { title, date, status, venue } = r.wedding;
    return {
      ...r,
      wedding: { title, date, venue, cancelled: status === 'CANCELLED' },
    };
  }

  async markOpened(linkId: string, at: Date): Promise<void> {
    await this.prisma.weddingDayLink.updateMany({
      where: { id: linkId, openedAt: null },
      data: { openedAt: at },
    });
  }

  async markArrived(link: DayLink, eventId: string, at: Date) {
    return this.once(link.weddingId, async (tx) => {
      const { count } = await tx.weddingDayLink.updateMany({
        where: { id: link.id, arrivedAt: null },
        data: { arrivedAt: at },
      });
      if (!count) return;
      await tx.weddingDayEvent.create({
        data: {
          id: eventId,
          weddingId: link.weddingId,
          type: 'SUPPLIER_ARRIVED',
          supplierId: link.supplier.id,
          label: link.supplier.name,
          at,
        },
      });
    });
  }

  /**
   * `false` si el evento ya existía: se deshace todo lo de la transacción.
   * Bloquea antes la boda para que los cambios de varias personas vayan en
   * fila; sin eso, MySQL los corta por interbloqueo.
   */
  private async once(
    weddingId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM wedding WHERE id = ${weddingId} FOR UPDATE`;
        await fn(tx);
      });
      return true;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        return false;
      throw e;
    }
  }
}
