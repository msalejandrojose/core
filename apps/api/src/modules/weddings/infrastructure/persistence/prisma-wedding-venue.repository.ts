import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { Prisma } from '../../../../generated/prisma/client';
import type { VenueMemberRole } from '../../domain/services/wedding-actor';
import type {
  DayAvailability,
  VenueDetail,
  VenueListItem,
  VenueMember,
  VenueSpace,
  VenueSpaceWriteData,
  VenueWriteData,
  WeddingVenueRepositoryPort,
} from '../../application/ports/wedding-venue-repository.port';

const OCCUPYING_STATUSES = [
  'INQUIRY',
  'BOOKED',
  'CELEBRATED',
  'CLOSED',
] as const;

function todayUtc(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

function venueInclude() {
  return {
    _count: {
      select: { spaces: { where: { isActive: true } }, members: true },
    },
    members: {
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      take: 1,
      include: {
        user: { select: { firstName: true, lastName: true, email: true } },
      },
    },
    weddings: {
      where: {
        deletedAt: null,
        status: { in: ['INQUIRY', 'BOOKED'] },
        date: { gte: todayUtc() },
      },
      select: { date: true },
      orderBy: { date: 'asc' },
    },
  } satisfies Prisma.WeddingVenueInclude;
}

type VenueRow = Prisma.WeddingVenueGetPayload<{
  include: ReturnType<typeof venueInclude>;
}>;

@Injectable()
export class PrismaWeddingVenueRepository implements WeddingVenueRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async list(filter: {
    venueIds?: string[];
    q?: string;
    isActive?: boolean;
  }): Promise<VenueListItem[]> {
    const q = filter.q?.trim();
    const rows = await this.prisma.weddingVenue.findMany({
      where: {
        ...(filter.venueIds ? { id: { in: filter.venueIds } } : {}),
        ...(filter.isActive !== undefined ? { isActive: filter.isActive } : {}),
        ...(q
          ? { OR: [{ name: { contains: q } }, { city: { contains: q } }] }
          : {}),
      },
      include: venueInclude(),
      orderBy: { name: 'asc' },
    });
    return rows.map((r) => this.toListItem(r));
  }

  async findById(id: string): Promise<VenueDetail | null> {
    const row = await this.prisma.weddingVenue.findUnique({
      where: { id },
      include: venueInclude(),
    });
    if (!row) return null;
    return {
      ...this.toListItem(row),
      legalName: row.legalName,
      taxId: row.taxId,
      description: row.description,
      updatedAt: row.updatedAt,
    };
  }

  async slugExists(slug: string, exceptId?: string): Promise<boolean> {
    const row = await this.prisma.weddingVenue.findUnique({
      where: { slug },
      select: { id: true },
    });
    return !!row && row.id !== exceptId;
  }

  async create(data: VenueWriteData): Promise<string> {
    const row = await this.prisma.weddingVenue.create({
      data,
      select: { id: true },
    });
    return row.id;
  }

  async update(id: string, data: VenueWriteData): Promise<void> {
    await this.prisma.weddingVenue.update({ where: { id }, data });
  }

  // ── Espacios ───────────────────────────────────────────────────────────

  async listSpaces(venueId: string): Promise<VenueSpace[]> {
    return this.prisma.weddingVenueSpace.findMany({
      where: { venueId },
      orderBy: [{ isActive: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }],
      select: spaceSelect,
    });
  }

  async findSpace(spaceId: string): Promise<VenueSpace | null> {
    return this.prisma.weddingVenueSpace.findUnique({
      where: { id: spaceId },
      select: spaceSelect,
    });
  }

  async createSpace(
    venueId: string,
    data: VenueSpaceWriteData,
  ): Promise<string> {
    const row = await this.prisma.weddingVenueSpace.create({
      data: { ...data, venueId },
      select: { id: true },
    });
    return row.id;
  }

  async updateSpace(spaceId: string, data: VenueSpaceWriteData): Promise<void> {
    await this.prisma.weddingVenueSpace.update({
      where: { id: spaceId },
      data,
    });
  }

  async deleteSpace(spaceId: string): Promise<'deleted' | 'deactivated'> {
    const used = await this.prisma.weddingVenueSpace.findUnique({
      where: { id: spaceId },
      select: {
        _count: {
          select: {
            bookings: true,
            tables: true,
            timelineItems: true,
            availability: true,
          },
        },
      },
    });
    const c = used?._count;
    if (c && c.bookings + c.tables + c.timelineItems + c.availability > 0) {
      await this.prisma.weddingVenueSpace.update({
        where: { id: spaceId },
        data: { isActive: false },
      });
      return 'deactivated';
    }
    await this.prisma.weddingVenueSpace.delete({ where: { id: spaceId } });
    return 'deleted';
  }

  // ── Equipo ─────────────────────────────────────────────────────────────

  async listMembers(venueId: string): Promise<VenueMember[]> {
    const rows = await this.prisma.weddingVenueMember.findMany({
      where: { venueId },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      include: {
        user: {
          select: {
            email: true,
            firstName: true,
            lastName: true,
            lastLoginAt: true,
          },
        },
      },
    });
    return rows.map((r) => ({
      userId: r.userId,
      email: r.user.email,
      firstName: r.user.firstName,
      lastName: r.user.lastName,
      role: r.role,
      lastLoginAt: r.user.lastLoginAt,
      createdAt: r.createdAt,
    }));
  }

  async upsertMember(
    venueId: string,
    userId: string,
    role: VenueMemberRole,
  ): Promise<void> {
    await this.prisma.weddingVenueMember.upsert({
      where: { venueId_userId: { venueId, userId } },
      create: { venueId, userId, role },
      update: { role },
    });
  }

  async removeMember(venueId: string, userId: string): Promise<void> {
    await this.prisma.weddingVenueMember.deleteMany({
      where: { venueId, userId },
    });
  }

  async membershipsOf(userId: string) {
    const rows = await this.prisma.weddingVenueMember.findMany({
      where: { userId, venue: { isActive: true } },
      select: { venueId: true, role: true },
    });
    return rows;
  }

  async availabilityOn(
    date: Date,
    exceptWeddingId?: string,
  ): Promise<Map<string, DayAvailability>> {
    const [weddings, blocks] = await Promise.all([
      this.prisma.wedding.findMany({
        where: {
          date,
          deletedAt: null,
          venueId: { not: null },
          status: { in: [...OCCUPYING_STATUSES] },
          ...(exceptWeddingId ? { id: { not: exceptWeddingId } } : {}),
        },
        select: { venueId: true, status: true },
      }),
      this.prisma.weddingVenueAvailability.findMany({
        where: {
          date,
          spaceId: null,
          status: { in: ['HOLD', 'BOOKED', 'BLOCKED'] },
          ...(exceptWeddingId
            ? {
                OR: [
                  { weddingId: null },
                  { weddingId: { not: exceptWeddingId } },
                ],
              }
            : {}),
        },
        select: { venueId: true, status: true, holdUntil: true },
      }),
    ]);
    const out = new Map<string, DayAvailability>();
    const mark = (venueId: string, s: DayAvailability) => {
      if (out.get(venueId) !== 'BOOKED') out.set(venueId, s);
    };
    const now = new Date();
    for (const b of blocks) {
      if (b.status === 'HOLD') {
        // Una pre-reserva caducada ya no ocupa la fecha.
        if (!b.holdUntil || b.holdUntil > now) mark(b.venueId, 'HOLD');
      } else {
        mark(b.venueId, 'BOOKED');
      }
    }
    for (const w of weddings) {
      mark(w.venueId!, w.status === 'INQUIRY' ? 'HOLD' : 'BOOKED');
    }
    return out;
  }

  private toListItem(r: VenueRow): VenueListItem {
    const contact = r.members[0]?.user;
    const contactName = contact
      ? [contact.firstName, contact.lastName].filter(Boolean).join(' ') ||
        contact.email
      : null;
    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      city: r.city,
      address: r.address,
      email: r.email,
      phone: r.phone,
      maxCapacity: r.maxCapacity,
      commissionBps: r.commissionBps,
      isActive: r.isActive,
      spacesCount: r._count.spaces,
      membersCount: r._count.members,
      upcomingWeddings: r.weddings.length,
      nextWeddingDate: r.weddings[0]?.date ?? null,
      contactName,
      createdAt: r.createdAt,
    };
  }
}

const spaceSelect = {
  id: true,
  venueId: true,
  name: true,
  description: true,
  isIndoor: true,
  seatedCapacity: true,
  standingCapacity: true,
  sortOrder: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.WeddingVenueSpaceSelect;
