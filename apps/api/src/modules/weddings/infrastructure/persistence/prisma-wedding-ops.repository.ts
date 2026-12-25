import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { Prisma } from '../../../../generated/prisma/client';
import type {
  ManualDayData,
  ManualDayRow,
  Message,
  NewThreadData,
  SpaceBooking,
  SpaceBookingClash,
  SpaceBookingData,
  Staff,
  StaffAssignment,
  StaffAssignmentData,
  StaffData,
  StaffShift,
  ThreadFilter,
  ThreadRow,
  WeddingDayRow,
  WeddingOpsRepositoryPort,
} from '../../application/ports/wedding-ops-repository.port';
import type { PartyRole } from '../../domain/services/operations';

const person = {
  select: { id: true, email: true, firstName: true, lastName: true },
};

const threadInclude = {
  wedding: {
    select: {
      id: true,
      title: true,
      date: true,
      venueId: true,
      catererId: true,
    },
  },
  venue: { select: { id: true, name: true } },
  caterer: { select: { id: true, name: true } },
  messages: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { body: true, authorRole: true, author: person },
  },
} satisfies Prisma.WeddingThreadInclude;

type ThreadRecord = Prisma.WeddingThreadGetPayload<{
  include: typeof threadInclude;
}>;

/** Los hilos de una boda en la papelera no se ven. */
const LIVE_THREAD = {
  OR: [{ weddingId: null }, { wedding: { deletedAt: null } }],
} satisfies Prisma.WeddingThreadWhereInput;

@Injectable()
export class PrismaWeddingOpsRepository implements WeddingOpsRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  // ── Disponibilidad ─────────────────────────────────────────────────────

  async weddingsBetween(
    venueId: string,
    from: Date,
    to: Date,
  ): Promise<WeddingDayRow[]> {
    const rows = await this.prisma.wedding.findMany({
      where: {
        venueId,
        deletedAt: null,
        date: { gte: from, lte: to },
        status: { not: 'CANCELLED' },
      },
      select: { id: true, title: true, status: true, date: true },
      orderBy: { date: 'asc' },
    });
    return rows.map((w) => ({ ...w, date: w.date! }));
  }

  async manualDaysBetween(
    venueId: string,
    from: Date,
    to: Date,
  ): Promise<ManualDayRow[]> {
    return this.prisma.weddingVenueAvailability.findMany({
      where: { venueId, spaceId: null, date: { gte: from, lte: to } },
      select: {
        id: true,
        date: true,
        status: true,
        holdUntil: true,
        weddingId: true,
        offerId: true,
        notes: true,
      },
      orderBy: { date: 'asc' },
    });
  }

  async findManualDay(venueId: string, date: Date) {
    return this.prisma.weddingVenueAvailability.findFirst({
      where: { venueId, spaceId: null, date },
      select: {
        id: true,
        date: true,
        status: true,
        holdUntil: true,
        weddingId: true,
        offerId: true,
        notes: true,
      },
    });
  }

  async saveManualDay(venueId: string, date: Date, data: ManualDayData) {
    // En MySQL el índice único con `spaceId` nulo no evita duplicados, así
    // que se busca a mano.
    const current = await this.findManualDay(venueId, date);
    if (current) {
      await this.prisma.weddingVenueAvailability.update({
        where: { id: current.id },
        data: { ...data, weddingId: null, offerId: null },
      });
    } else {
      await this.prisma.weddingVenueAvailability.create({
        data: { venueId, spaceId: null, date, ...data },
      });
    }
  }

  async clearManualDay(venueId: string, date: Date) {
    await this.prisma.weddingVenueAvailability.deleteMany({
      where: { venueId, spaceId: null, date, weddingId: null },
    });
  }

  // ── Personal ───────────────────────────────────────────────────────────

  async listStaff(venueId: string): Promise<Staff[]> {
    const rows = await this.prisma.weddingVenueStaff.findMany({
      where: { venueId },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: this.staffCount(),
    });
    return rows.map((r) => this.toStaff(r));
  }

  async findStaff(id: string): Promise<Staff | null> {
    const r = await this.prisma.weddingVenueStaff.findUnique({
      where: { id },
      include: this.staffCount(),
    });
    return r ? this.toStaff(r) : null;
  }

  async createStaff(venueId: string, data: StaffData) {
    const r = await this.prisma.weddingVenueStaff.create({
      data: { venueId, ...data },
      select: { id: true },
    });
    return r.id;
  }

  async updateStaff(id: string, data: Partial<StaffData>) {
    await this.prisma.weddingVenueStaff.update({ where: { id }, data });
  }

  async deleteStaff(id: string) {
    await this.prisma.weddingVenueStaff.delete({ where: { id } });
  }

  async assignments(weddingId: string): Promise<StaffAssignment[]> {
    return this.prisma.weddingStaffAssignment.findMany({
      where: { weddingId },
      orderBy: [{ startsAt: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        role: true,
        startsAt: true,
        endsAt: true,
        staff: {
          select: { id: true, name: true, position: true, phone: true },
        },
      },
    });
  }

  async replaceAssignments(weddingId: string, rows: StaffAssignmentData[]) {
    await this.prisma.$transaction([
      this.prisma.weddingStaffAssignment.deleteMany({ where: { weddingId } }),
      this.prisma.weddingStaffAssignment.createMany({
        data: rows.map((r) => ({ weddingId, ...r })),
      }),
    ]);
  }

  async shiftsOn(
    staffIds: string[],
    date: Date,
    exceptWeddingId: string,
  ): Promise<StaffShift[]> {
    if (!staffIds.length) return [];
    const rows = await this.prisma.weddingStaffAssignment.findMany({
      where: {
        staffId: { in: staffIds },
        weddingId: { not: exceptWeddingId },
        wedding: { date, deletedAt: null, status: { not: 'CANCELLED' } },
      },
      select: {
        staffId: true,
        wedding: { select: { id: true, title: true, date: true } },
      },
    });
    return rows.map((r) => ({
      staffId: r.staffId,
      weddingId: r.wedding.id,
      weddingTitle: r.wedding.title,
      date: r.wedding.date,
    }));
  }

  // ── Espacios ───────────────────────────────────────────────────────────

  async spaceBookings(weddingId: string): Promise<SpaceBooking[]> {
    return this.prisma.weddingSpaceBooking.findMany({
      where: { weddingId },
      orderBy: { startsAt: 'asc' },
      select: {
        id: true,
        purpose: true,
        startsAt: true,
        endsAt: true,
        space: { select: { id: true, name: true } },
      },
    });
  }

  async replaceSpaceBookings(weddingId: string, rows: SpaceBookingData[]) {
    await this.prisma.$transaction([
      this.prisma.weddingSpaceBooking.deleteMany({ where: { weddingId } }),
      this.prisma.weddingSpaceBooking.createMany({
        data: rows.map((r) => ({ weddingId, ...r })),
      }),
    ]);
  }

  async spaceClashes(
    rows: SpaceBookingData[],
    exceptWeddingId: string,
  ): Promise<SpaceBookingClash[]> {
    if (!rows.length) return [];
    const found = await this.prisma.weddingSpaceBooking.findMany({
      where: {
        weddingId: { not: exceptWeddingId },
        wedding: { deletedAt: null, status: { not: 'CANCELLED' } },
        OR: rows.map((r) => ({
          spaceId: r.spaceId,
          startsAt: { lt: r.endsAt },
          endsAt: { gt: r.startsAt },
        })),
      },
      select: {
        spaceId: true,
        startsAt: true,
        endsAt: true,
        wedding: { select: { title: true } },
      },
    });
    return found.map((f) => ({
      spaceId: f.spaceId,
      startsAt: f.startsAt,
      endsAt: f.endsAt,
      weddingTitle: f.wedding.title,
    }));
  }

  // ── Mensajes ───────────────────────────────────────────────────────────

  async listThreads(userId: string, filter: ThreadFilter) {
    const rows = await this.prisma.weddingThread.findMany({
      where: this.threadWhere(filter),
      include: threadInclude,
      orderBy: [{ lastMessageAt: 'desc' }, { createdAt: 'desc' }],
      take: 200,
    });
    return this.withUnread(rows, userId);
  }

  async findThread(id: string, userId: string) {
    const r = await this.prisma.weddingThread.findUnique({
      where: { id, ...LIVE_THREAD },
      include: threadInclude,
    });
    if (!r) return null;
    return (await this.withUnread([r], userId))[0];
  }

  async createThread(data: NewThreadData) {
    const r = await this.prisma.weddingThread.create({
      data,
      select: { id: true },
    });
    return r.id;
  }

  async messages(threadId: string): Promise<Message[]> {
    const rows = await this.prisma.weddingMessage.findMany({
      where: { threadId },
      orderBy: { createdAt: 'asc' },
      take: 500,
      select: {
        id: true,
        threadId: true,
        authorRole: true,
        body: true,
        createdAt: true,
        author: person,
        file: { select: { id: true, originalName: true } },
      },
    });
    return rows;
  }

  async addMessage(
    threadId: string,
    data: {
      authorId: string;
      authorRole: PartyRole;
      body: string;
      fileId: string | null;
    },
  ) {
    const now = new Date();
    const [m] = await this.prisma.$transaction([
      this.prisma.weddingMessage.create({
        data: { threadId, ...data, createdAt: now },
        select: { id: true },
      }),
      this.prisma.weddingThread.update({
        where: { id: threadId },
        data: { lastMessageAt: now },
      }),
      this.prisma.weddingThreadRead.upsert({
        where: { threadId_userId: { threadId, userId: data.authorId } },
        create: { threadId, userId: data.authorId, lastReadAt: now },
        update: { lastReadAt: now },
      }),
    ]);
    return m.id;
  }

  async markRead(threadId: string, userId: string, at: Date) {
    await this.prisma.weddingThreadRead.upsert({
      where: { threadId_userId: { threadId, userId } },
      create: { threadId, userId, lastReadAt: at },
      update: { lastReadAt: at },
    });
  }

  async unreadThreads(userId: string, filter: ThreadFilter) {
    const rows = await this.prisma.weddingThread.findMany({
      where: { ...this.threadWhere(filter), lastMessageAt: { not: null } },
      select: {
        lastMessageAt: true,
        reads: { where: { userId }, select: { lastReadAt: true } },
      },
    });
    return rows.filter(
      (t) => !t.reads[0] || t.reads[0].lastReadAt < t.lastMessageAt!,
    ).length;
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

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private staffCount() {
    return {
      _count: {
        select: {
          assignments: { where: { wedding: { date: { gte: today() } } } },
        },
      },
    } satisfies Prisma.WeddingVenueStaffInclude;
  }

  private toStaff(
    r: Prisma.WeddingVenueStaffGetPayload<{
      include: { _count: { select: { assignments: true } } };
    }>,
  ): Staff {
    return {
      id: r.id,
      venueId: r.venueId,
      userId: r.userId,
      name: r.name,
      position: r.position,
      phone: r.phone,
      email: r.email,
      isActive: r.isActive,
      upcomingAssignments: r._count.assignments,
    };
  }

  private threadWhere(filter: ThreadFilter): Prisma.WeddingThreadWhereInput {
    const and: Prisma.WeddingThreadWhereInput[] = [LIVE_THREAD];
    if (!filter.scope.all) {
      and.push({
        OR: [
          {
            includesVenue: true,
            venueId: { in: filter.scope.venueIds },
          },
          {
            includesCouple: true,
            weddingId: { in: filter.scope.coupleWeddingIds },
          },
          { weddingId: { in: filter.scope.plannerWeddingIds ?? [] } },
          // Si la boda cambia de catering, el de antes deja de ver sus hilos.
          ...(filter.scope.catererIds ?? []).map((catererId) => ({
            catererId,
            wedding: { catererId },
          })),
        ],
      });
    }
    if (filter.weddingId) and.push({ weddingId: filter.weddingId });
    if (filter.venueId)
      and.push({
        OR: [
          { venueId: filter.venueId },
          { wedding: { venueId: filter.venueId } },
        ],
      });
    return { AND: and };
  }

  private async withUnread(
    rows: ThreadRecord[],
    userId: string,
  ): Promise<ThreadRow[]> {
    if (!rows.length) return [];
    const reads = await this.prisma.weddingThreadRead.findMany({
      where: { userId, threadId: { in: rows.map((r) => r.id) } },
    });
    const lastRead = new Map(reads.map((r) => [r.threadId, r.lastReadAt]));
    const unread = await Promise.all(
      rows.map((r) => {
        const since = lastRead.get(r.id);
        if (!r.lastMessageAt || (since && since >= r.lastMessageAt))
          return Promise.resolve(0);
        return this.prisma.weddingMessage.count({
          where: {
            threadId: r.id,
            OR: [{ authorId: null }, { authorId: { not: userId } }],
            ...(since ? { createdAt: { gt: since } } : {}),
          },
        });
      }),
    );
    return rows.map((r, i) => ({
      id: r.id,
      weddingId: r.weddingId,
      venueId: r.venueId ?? r.wedding?.venueId ?? null,
      wedding: r.wedding
        ? { id: r.wedding.id, title: r.wedding.title, date: r.wedding.date }
        : null,
      venue: r.venue,
      subject: r.subject,
      includesVenue: r.includesVenue,
      includesCouple: r.includesCouple,
      caterer: r.caterer,
      catererId:
        r.catererId && r.wedding?.catererId === r.catererId
          ? r.catererId
          : null,
      lastMessageAt: r.lastMessageAt,
      createdAt: r.createdAt,
      lastMessage: r.messages[0] ?? null,
      unread: unread[i],
    }));
  }
}

function today() {
  const d = new Date();
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}
