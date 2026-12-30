import {
  ACTIVE_TEAM_ROLES,
  RETIRED_TEAM_ROLES,
} from '../../domain/services/active-roles';
import { localDate } from '../../domain/services/reminders';
import { searchWords } from '../../domain/services/search';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import { WeddingOfferChangedError } from '../../domain/errors/wedding.errors';
import type { Prisma } from '../../../../generated/prisma/client';
import {
  WEDDING_STATUSES,
  type WeddingScope,
  type WeddingStatus,
} from '../../domain/services/wedding-actor';
import type {
  WeddingCreateData,
  WeddingDetail,
  WeddingListFilter,
  WeddingListItem,
  WeddingPack,
  WeddingPerson,
  WeddingRepositoryPort,
  WeddingUpdateData,
} from '../../application/ports/wedding-repository.port';

const personSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
} satisfies Prisma.UserSelect;

const listInclude = {
  venue: { select: { id: true, name: true, city: true } },
  coordinator: { select: personSelect },
  _count: { select: { guests: true, tasks: true } },
} satisfies Prisma.WeddingInclude;

type ListRow = Prisma.WeddingGetPayload<{ include: typeof listInclude }>;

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

/** Quien solo tiene un rol retirado no entra, así que tampoco coordina. */
const notRetired = {
  OR: [
    {
      userRoles: {
        none: { userRole: { code: { in: [...RETIRED_TEAM_ROLES] } } },
      },
    },
    {
      userRoles: {
        some: { userRole: { code: { in: [...ACTIVE_TEAM_ROLES, 'admin'] } } },
      },
    },
  ],
} satisfies Prisma.UserWhereInput;

@Injectable()
export class PrismaWeddingRepository implements WeddingRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async list(scope: WeddingScope, filter: WeddingListFilter) {
    // Palabra a palabra, para que valga «Irene y Raúl» igual que «Irene & Raúl».
    const words = searchWords(filter.q);
    const where: Prisma.WeddingWhereInput = {
      AND: [
        scopeWhere(scope),
        filter.status?.length ? { status: { in: filter.status } } : {},
        filter.venueId ? { venueId: filter.venueId } : {},
        filter.from || filter.to
          ? {
              date: {
                ...(filter.from ? { gte: filter.from } : {}),
                ...(filter.to ? { lte: filter.to } : {}),
              },
            }
          : {},
        ...words.map((q) => ({
          OR: [
            { title: { contains: q } },
            { partnerAName: { contains: q } },
            { partnerBName: { contains: q } },
            { contactEmail: { contains: q } },
            { contactPhone: { contains: q } },
            { partnerALastName: { contains: q } },
            { partnerBLastName: { contains: q } },
            { partnerBEmail: { contains: q } },
            { partnerBPhone: { contains: q } },
            { venue: { name: { contains: q } } },
          ],
        })),
      ],
    };
    const [rows, total] = await Promise.all([
      this.prisma.wedding.findMany({
        where,
        include: listInclude,
        // Primero las que tienen fecha (la más próxima arriba), luego las sin fecha.
        orderBy: [
          { date: { sort: 'asc', nulls: 'last' } },
          { createdAt: 'desc' },
        ],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
      }),
      this.prisma.wedding.count({ where }),
    ]);
    const stats = await this.stats(rows.map((r) => r.id));
    return { items: rows.map((r) => this.toListItem(r, stats)), total };
  }

  async countByStatus(
    scope: WeddingScope,
  ): Promise<Record<WeddingStatus, number>> {
    const rows = await this.prisma.wedding.groupBy({
      by: ['status'],
      where: scopeWhere(scope),
      _count: { _all: true },
    });
    const out = Object.fromEntries(
      WEDDING_STATUSES.map((s) => [s, 0]),
    ) as Record<WeddingStatus, number>;
    for (const r of rows) out[r.status] = r._count._all;
    return out;
  }

  async findById(id: string): Promise<WeddingDetail | null> {
    const row = await this.prisma.wedding.findUnique({
      where: { id, deletedAt: null },
      include: {
        ...listInclude,
        pack: { select: { id: true, name: true, priceCents: true } },
        caterer: { select: { id: true, name: true } },
        couple: {
          orderBy: { createdAt: 'asc' },
          include: { user: { select: { ...personSelect, lastLoginAt: true } } },
        },
        spaceBookings: {
          orderBy: { startsAt: 'asc' },
          include: { space: { select: { name: true } } },
        },
        availability: {
          where: { spaceId: null, status: { in: ['HOLD', 'BOOKED'] } },
          select: { status: true, holdUntil: true },
          take: 1,
        },
      },
    });
    if (!row) return null;
    const stats = await this.stats([id]);
    const rsvp = stats.rsvp.get(id) ?? {
      ATTENDING: 0,
      DECLINED: 0,
      PENDING: 0,
    };
    const hold = row.availability[0];
    return {
      ...this.toListItem(row, stats),
      contactEmail: row.contactEmail,
      contactPhone: row.contactPhone,
      partnerALastName: row.partnerALastName,
      partnerBLastName: row.partnerBLastName,
      partnerBEmail: row.partnerBEmail,
      partnerBPhone: row.partnerBPhone,
      leadSource: row.leadSource,
      notes: row.notes,
      rsvpDeadline: row.rsvpDeadline,
      publicSlug: row.publicSlug,
      pack: row.pack,
      caterer: row.caterer,
      couple: row.couple.map((c) => c.user),
      guestsDeclined: rsvp.DECLINED,
      guestsPending: rsvp.PENDING,
      spaceBookings: row.spaceBookings.map((b) => ({
        id: b.id,
        spaceId: b.spaceId,
        spaceName: b.space.name,
        purpose: b.purpose,
        startsAt: b.startsAt,
        endsAt: b.endsAt,
      })),
      venueHold: hold
        ? {
            status: hold.status as 'HOLD' | 'BOOKED',
            holdUntil: hold.holdUntil,
          }
        : null,
      dataErasedAt: row.dataErasedAt,
      updatedAt: row.updatedAt,
    };
  }

  async create(
    data: WeddingCreateData,
    extra: {
      hold: { status: 'HOLD' | 'BOOKED'; holdUntil: Date | null } | null;
      coupleUserIds: string[];
      offerId?: string | null;
      joinWeddingId?: string | null;
    },
  ): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const wedding = extra.joinWeddingId
        ? await tx.wedding.update({
            where: { id: extra.joinWeddingId },
            data: {
              ...data,
              // Lo que ya habían puesto ellos no se borra.
              contactEmail: data.contactEmail ?? undefined,
              contactPhone: data.contactPhone ?? undefined,
              partnerALastName: data.partnerALastName ?? undefined,
              partnerBLastName: data.partnerBLastName ?? undefined,
              partnerBEmail: data.partnerBEmail ?? undefined,
              partnerBPhone: data.partnerBPhone ?? undefined,
              budgetTargetCents: data.budgetTargetCents ?? undefined,
              estimatedGuests: data.estimatedGuests ?? undefined,
              leadSource: data.leadSource ?? undefined,
            },
            select: { id: true },
          })
        : await tx.wedding.create({ data, select: { id: true } });
      if (extra.hold && data.venueId && data.date) {
        await tx.weddingVenueAvailability.create({
          data: {
            venueId: data.venueId,
            date: data.date,
            status: extra.hold.status,
            holdUntil: extra.hold.holdUntil,
            weddingId: wedding.id,
          },
        });
      }
      if (extra.offerId) {
        const offerId = extra.offerId;
        const { count } = await tx.weddingVenueOffer.updateMany({
          where: {
            id: offerId,
            weddingId: null,
            OR: [
              { status: 'SIGNED' },
              {
                status: 'SENT',
                asksSignature: false,
                declinedAt: null,
                AND: [
                  {
                    OR: [
                      { interestedAt: { not: null } },
                      { acceptedAt: { not: null } },
                    ],
                  },
                ],
              },
            ],
          },
          data: { weddingId: wedding.id },
        });
        if (!count) throw new WeddingOfferChangedError();
        // La fecha del presupuesto pasa a la boda, salvo que ya lleve la suya.
        if (extra.hold)
          await tx.weddingVenueAvailability.deleteMany({ where: { offerId } });
        else
          await tx.weddingVenueAvailability.updateMany({
            where: { offerId },
            data: { weddingId: wedding.id },
          });
        await tx.weddingVenueOfferEvent.create({
          data: { offerId, kind: 'WEDDING_CREATED' },
        });
      }
      if (extra.coupleUserIds.length) {
        await tx.weddingCouple.createMany({
          data: extra.coupleUserIds.map((userId) => ({
            weddingId: wedding.id,
            userId,
          })),
          skipDuplicates: true,
        });
      }
      return wedding.id;
    });
  }

  async update(id: string, data: WeddingUpdateData): Promise<void> {
    await this.prisma.wedding.update({
      where: { id },
      // Con otra fecha vuelve a contar el plazo para borrar los datos.
      data: data.date === undefined ? data : { ...data, dataErasedAt: null },
    });
  }

  async setVenueHold(
    weddingId: string,
    hold: {
      venueId: string;
      date: Date;
      status: 'HOLD' | 'BOOKED';
      holdUntil: Date | null;
    } | null,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.weddingVenueAvailability.deleteMany({
        where: { weddingId, spaceId: null },
      });
      if (hold) {
        await tx.weddingVenueAvailability.create({
          data: { ...hold, weddingId },
        });
      }
    });
  }

  async addCouple(weddingId: string, userId: string): Promise<void> {
    await this.prisma.weddingCouple.upsert({
      where: { weddingId_userId: { weddingId, userId } },
      create: { weddingId, userId },
      update: {},
    });
  }

  async removeCouple(weddingId: string, userId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.weddingCouple.deleteMany({ where: { weddingId, userId } }),
      // Las tareas que tenía vuelven a estar sin repartir.
      this.prisma.weddingTask.updateMany({
        where: { weddingId, assigneeId: userId, responsible: 'COUPLE' },
        data: { assigneeId: null },
      }),
    ]);
  }

  async coupleWeddingIdsOf(userId: string): Promise<string[]> {
    const rows = await this.prisma.weddingCouple.findMany({
      where: { userId, wedding: { deletedAt: null } },
      select: { weddingId: true },
    });
    return rows.map((r) => r.weddingId);
  }

  async listPacks(): Promise<WeddingPack[]> {
    return this.prisma.weddingPack.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { priceCents: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        priceCents: true,
      },
    });
  }

  async packExists(id: string): Promise<boolean> {
    return (
      (await this.prisma.weddingPack.count({ where: { id, isActive: true } })) >
      0
    );
  }

  async listPlanners(): Promise<WeddingPerson[]> {
    return this.prisma.user.findMany({
      where: {
        userType: 'BACKOFFICE',
        isActive: true,
        weddingVenueMemberships: { none: {} },
        weddingSupplierMemberships: { none: {} },
        ...notRetired,
      },
      orderBy: [{ firstName: 'asc' }, { email: 'asc' }],
      select: personSelect,
    });
  }

  async isPlanner(userId: string): Promise<boolean> {
    const n = await this.prisma.user.count({
      where: {
        id: userId,
        userType: 'BACKOFFICE',
        isActive: true,
        weddingVenueMemberships: { none: {} },
        weddingSupplierMemberships: { none: {} },
        ...notRetired,
      },
    });
    return n > 0;
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  /** Respuestas de invitados y tareas hechas y vencidas, en tres consultas para toda la página. */
  private async stats(ids: string[]) {
    const rsvp = new Map<
      string,
      Record<'ATTENDING' | 'DECLINED' | 'PENDING', number>
    >();
    const tasksDone = new Map<string, number>();
    const tasksLate = new Map<string, number>();
    if (!ids.length) return { rsvp, tasksDone, tasksLate };
    const [guests, tasks, late] = await Promise.all([
      this.prisma.weddingGuest.groupBy({
        by: ['weddingId', 'rsvpStatus'],
        where: { weddingId: { in: ids } },
        _count: { _all: true },
      }),
      this.prisma.weddingTask.groupBy({
        by: ['weddingId'],
        where: { weddingId: { in: ids }, status: 'DONE' },
        _count: { _all: true },
      }),
      this.prisma.weddingTask.groupBy({
        by: ['weddingId'],
        where: {
          weddingId: { in: ids },
          status: { not: 'DONE' },
          dueDate: { lt: new Date(localDate(new Date())) },
        },
        _count: { _all: true },
      }),
    ]);
    for (const g of guests) {
      const row = rsvp.get(g.weddingId) ?? {
        ATTENDING: 0,
        DECLINED: 0,
        PENDING: 0,
      };
      row[g.rsvpStatus] = g._count._all;
      rsvp.set(g.weddingId, row);
    }
    for (const t of tasks) tasksDone.set(t.weddingId, t._count._all);
    for (const t of late) tasksLate.set(t.weddingId, t._count._all);
    return { rsvp, tasksDone, tasksLate };
  }

  private toListItem(
    r: ListRow,
    stats: Awaited<ReturnType<PrismaWeddingRepository['stats']>>,
  ): WeddingListItem {
    return {
      id: r.id,
      title: r.title,
      partnerAName: r.partnerAName,
      partnerBName: r.partnerBName,
      date: r.date,
      status: r.status,
      venue: r.venue,
      coordinator: r.coordinator,
      estimatedGuests: r.estimatedGuests,
      guestsTotal: r._count.guests,
      guestsAttending: stats.rsvp.get(r.id)?.ATTENDING ?? 0,
      budgetTargetCents: r.budgetTargetCents,
      tasksTotal: r._count.tasks,
      tasksDone: stats.tasksDone.get(r.id) ?? 0,
      tasksLate: stats.tasksLate.get(r.id) ?? 0,
      createdAt: r.createdAt,
    };
  }
}
