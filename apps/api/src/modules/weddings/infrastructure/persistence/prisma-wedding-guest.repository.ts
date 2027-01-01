import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { Prisma } from '../../../../generated/prisma/client';
import { answersVersion } from '../../domain/services/guests';
import type {
  AllergenRef,
  Guest,
  GuestData,
  GuestGroup,
  GuestGroupData,
  GuestSummary,
  InvitationRecord,
  RsvpAnswer,
  RsvpPlusOne,
  WeddingGuestRepositoryPort,
} from '../../application/ports/wedding-guest-repository.port';

const guestInclude = {
  allergens: {
    include: { allergen: { select: { id: true, code: true, name: true } } },
  },
} satisfies Prisma.WeddingGuestInclude;

const groupInclude = {
  guests: {
    include: guestInclude,
    // Adultos primero: se dan de alta a la vez y la fecha no los ordena.
    orderBy: [
      { isPlusOne: 'asc' },
      { ageGroup: 'asc' },
      { createdAt: 'asc' },
      { id: 'asc' },
    ],
  },
  invitations: {
    where: { status: { not: 'DRAFT' } },
    orderBy: { createdAt: 'desc' },
    take: 1,
  },
  _count: {
    select: { invitations: { where: { status: { not: 'DRAFT' } } } },
  },
} satisfies Prisma.WeddingGuestGroupInclude;

type GuestRow = Prisma.WeddingGuestGetPayload<{ include: typeof guestInclude }>;
type GroupRow = Prisma.WeddingGuestGroupGetPayload<{
  include: typeof groupInclude;
}>;

function toGuest(r: GuestRow): Guest {
  return {
    id: r.id,
    groupId: r.groupId,
    firstName: r.firstName,
    lastName: r.lastName,
    email: r.email,
    phone: r.phone,
    ageGroup: r.ageGroup,
    isPlusOne: r.isPlusOne,
    rsvpStatus: r.rsvpStatus,
    respondedAt: r.respondedAt,
    dietaryNotes: r.dietaryNotes,
    diet: r.diet,
    isPregnant: r.isPregnant,
    severeAllergy: r.severeAllergy,
    healthNotedAt: r.healthNotedAt,
    needsBus: r.needsBus,
    notes: r.notes,
    allergens: r.allergens
      .map((a) => a.allergen)
      .sort((a, b) => a.name.localeCompare(b.name)),
    menuId: r.menuId,
    tableId: r.tableId,
    seatNumber: r.seatNumber,
  };
}

function toGroup(r: GroupRow): GuestGroup {
  const last = r.invitations[0];
  return {
    id: r.id,
    weddingId: r.weddingId,
    name: r.name,
    side: r.side,
    rsvpToken: r.rsvpToken,
    contactName: r.contactName,
    contactEmail: r.contactEmail,
    contactPhone: r.contactPhone,
    allowedPlusOnes: r.allowedPlusOnes,
    respondedAt: r.respondedAt,
    responseNote: r.responseNote,
    healthConsentAt: r.healthConsentAt,
    detailsSentAt: r.detailsSentAt,
    createdAt: r.createdAt,
    guests: r.guests.map(toGuest),
    lastInvitation: last
      ? {
          channel: last.channel,
          status: last.status,
          isReminder: last.isReminder,
          sentAt: last.sentAt,
          openedAt: last.openedAt,
        }
      : null,
    invitationsSent: r._count.invitations,
  };
}

function guestCreate(
  weddingId: string,
  d: GuestData,
): Omit<Prisma.WeddingGuestUncheckedCreateWithoutGroupInput, 'weddingId'> & {
  weddingId: string;
} {
  return {
    weddingId,
    firstName: d.firstName,
    lastName: d.lastName,
    email: d.email,
    phone: d.phone,
    ageGroup: d.ageGroup,
    isPlusOne: d.isPlusOne,
    rsvpStatus: d.rsvpStatus,
    respondedAt: d.rsvpStatus === 'PENDING' ? null : new Date(),
    dietaryNotes: d.dietaryNotes,
    diet: d.diet,
    isPregnant: d.isPregnant,
    severeAllergy: d.severeAllergy,
    healthNotedAt: d.healthNotedAt ?? null,
    needsBus: d.needsBus,
    notes: d.notes,
    menuId: d.menuId,
    allergens: d.allergenIds.length
      ? { create: d.allergenIds.map((allergenId) => ({ allergenId })) }
      : undefined,
  };
}

@Injectable()
export class PrismaWeddingGuestRepository implements WeddingGuestRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async listGroups(weddingId: string): Promise<GuestGroup[]> {
    const rows = await this.prisma.weddingGuestGroup.findMany({
      where: { weddingId },
      include: groupInclude,
      orderBy: { name: 'asc' },
    });
    return rows.map(toGroup);
  }

  async findGroup(id: string): Promise<GuestGroup | null> {
    const row = await this.prisma.weddingGuestGroup.findUnique({
      where: { id },
      include: groupInclude,
    });
    return row ? toGroup(row) : null;
  }

  async findGroupByToken(token: string): Promise<GuestGroup | null> {
    const row = await this.prisma.weddingGuestGroup.findUnique({
      where: { rsvpToken: token },
      include: groupInclude,
    });
    return row ? toGroup(row) : null;
  }

  async createGroup(
    weddingId: string,
    token: string,
    data: GuestGroupData,
    guests: GuestData[],
  ): Promise<GuestGroup> {
    const row = await this.prisma.weddingGuestGroup.create({
      data: {
        weddingId,
        rsvpToken: token,
        ...data,
        guests: { create: guests.map((g) => guestCreate(weddingId, g)) },
      },
      include: groupInclude,
    });
    return toGroup(row);
  }

  async updateGroup(
    id: string,
    data: Partial<GuestGroupData>,
  ): Promise<GuestGroup> {
    const row = await this.prisma.weddingGuestGroup.update({
      where: { id },
      data,
      include: groupInclude,
    });
    return toGroup(row);
  }

  async setGroupToken(id: string, token: string): Promise<void> {
    await this.prisma.weddingGuestGroup.update({
      where: { id },
      data: { rsvpToken: token },
    });
  }

  async deleteGroup(id: string): Promise<void> {
    await this.prisma.weddingGuestGroup.delete({ where: { id } });
  }

  async findGuest(id: string) {
    const row = await this.prisma.weddingGuest.findUnique({
      where: { id },
      include: guestInclude,
    });
    return row ? { ...toGuest(row), weddingId: row.weddingId } : null;
  }

  async addGuest(
    weddingId: string,
    groupId: string,
    data: GuestData,
  ): Promise<Guest> {
    const row = await this.prisma.weddingGuest.create({
      data: { ...guestCreate(weddingId, data), groupId },
      include: guestInclude,
    });
    return toGuest(row);
  }

  async updateGuest(id: string, data: Partial<GuestData>): Promise<Guest> {
    const { allergenIds, rsvpStatus, ...rest } = data;
    const current = rsvpStatus
      ? await this.prisma.weddingGuest.findUnique({
          where: { id },
          select: { rsvpStatus: true },
        })
      : null;
    const row = await this.prisma.weddingGuest.update({
      where: { id },
      data: {
        ...rest,
        ...(rsvpStatus
          ? {
              rsvpStatus,
              ...(current?.rsvpStatus !== rsvpStatus
                ? {
                    respondedAt: rsvpStatus === 'PENDING' ? null : new Date(),
                  }
                : {}),
            }
          : {}),
        ...(allergenIds
          ? {
              allergens: {
                deleteMany: {},
                create: allergenIds.map((allergenId) => ({ allergenId })),
              },
            }
          : {}),
      },
      include: guestInclude,
    });
    return toGuest(row);
  }

  async deleteGuest(id: string): Promise<void> {
    await this.prisma.weddingGuest.delete({ where: { id } });
  }

  async summary(weddingId: string): Promise<GuestSummary> {
    const [byStatus, byAge, needsBus, withDiet, dietToConfirm, groups] =
      await Promise.all([
        this.prisma.weddingGuest.groupBy({
          by: ['rsvpStatus'],
          where: { weddingId },
          _count: { _all: true },
        }),
        this.prisma.weddingGuest.groupBy({
          by: ['ageGroup'],
          where: { weddingId, rsvpStatus: { not: 'DECLINED' } },
          _count: { _all: true },
        }),
        this.prisma.weddingGuest.count({
          where: { weddingId, needsBus: true, rsvpStatus: 'ATTENDING' },
        }),
        this.prisma.weddingGuest.count({
          where: {
            weddingId,
            rsvpStatus: { not: 'DECLINED' },
            OR: [
              { dietaryNotes: { not: null } },
              { diet: { not: null } },
              { isPregnant: true },
              { severeAllergy: true },
              { allergens: { some: {} } },
            ],
          },
        }),
        this.prisma.weddingGuest.count({
          where: {
            weddingId,
            rsvpStatus: { not: 'DECLINED' },
            healthNotedAt: { not: null },
          },
        }),
        this.prisma.weddingGuestGroup.findMany({
          where: { weddingId },
          select: {
            respondedAt: true,
            invitations: {
              where: { status: { not: 'DRAFT' } },
              select: { openedAt: true, status: true },
            },
          },
        }),
      ]);
    const status = (s: string) =>
      byStatus.find((r) => r.rsvpStatus === s)?._count._all ?? 0;
    const age = (a: string) =>
      byAge.find((r) => r.ageGroup === a)?._count._all ?? 0;
    return {
      groups: groups.length,
      guests: byStatus.reduce((n, r) => n + r._count._all, 0),
      attending: status('ATTENDING'),
      declined: status('DECLINED'),
      pending: status('PENDING'),
      adults: age('ADULT'),
      children: age('CHILD'),
      babies: age('BABY'),
      needsBus,
      withDiet,
      dietToConfirm,
      groupsInvited: groups.filter(
        // Quien ha respondido la ha recibido, aunque el enlace se pasara a mano.
        (g) => g.respondedAt || g.invitations.length > 0,
      ).length,
      groupsOpened: groups.filter(
        (g) => g.respondedAt || g.invitations.some((i) => i.openedAt),
      ).length,
      groupsResponded: groups.filter((g) => g.respondedAt).length,
    };
  }

  async menuBelongsTo(menuId: string, weddingId: string): Promise<boolean> {
    const n = await this.prisma.weddingMenu.count({
      where: { id: menuId, weddingId },
    });
    return n > 0;
  }

  async menuNames(weddingId: string): Promise<Map<string, string>> {
    const rows = await this.prisma.weddingMenu.findMany({
      where: { weddingId },
      select: { id: true, name: true },
    });
    return new Map(rows.map((m) => [m.id, m.name]));
  }

  async listAllergens(): Promise<AllergenRef[]> {
    return this.prisma.weddingAllergen.findMany({
      select: { id: true, code: true, name: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async recordInvitation(data: InvitationRecord): Promise<void> {
    await this.prisma.weddingInvitation.create({
      data: {
        ...data,
        sentAt: data.status === 'SENT' ? new Date() : null,
      },
    });
  }

  async recordDetailsSent(groupId: string): Promise<void> {
    await this.prisma.weddingGuestGroup.update({
      where: { id: groupId },
      data: { detailsSentAt: new Date() },
    });
  }

  async markOpened(groupId: string): Promise<void> {
    await this.prisma.weddingInvitation.updateMany({
      where: { groupId, status: { in: ['SENT', 'DELIVERED'] } },
      data: { status: 'OPENED', openedAt: new Date() },
    });
  }

  async confirmHealth(groupId: string, version: string): Promise<boolean> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM wedding_guest_group WHERE id = ${groupId} FOR UPDATE`;
        const current = await tx.weddingGuestGroup.findUnique({
          where: { id: groupId },
          include: groupInclude,
        });
        const g = current && toGroup(current);
        if (!g || answersVersion(g.guests, g.responseNote) !== version)
          return false;
        await tx.weddingGuest.updateMany({
          where: { groupId },
          data: { healthNotedAt: null },
        });
        await tx.weddingGuestGroup.update({
          where: { id: groupId },
          data: { healthConsentAt: new Date() },
        });
        return true;
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  async applyRsvp(
    groupId: string,
    weddingId: string,
    answers: RsvpAnswer[],
    plusOnes: RsvpPlusOne[],
    note: string | null,
    healthConsent: boolean,
    version?: string,
  ): Promise<boolean> {
    const now = new Date();
    const save = async (tx: Prisma.TransactionClient): Promise<boolean> => {
      // De uno en uno: dos personas de la familia pueden enviar a la vez.
      await tx.$queryRaw`SELECT id FROM wedding_guest_group WHERE id = ${groupId} FOR UPDATE`;
      if (version !== undefined) {
        const current = await tx.weddingGuestGroup.findUnique({
          where: { id: groupId },
          include: groupInclude,
        });
        const g = current && toGroup(current);
        if (!g || answersVersion(g.guests, g.responseNote) !== version)
          return false;
      }
      for (const a of answers) {
        await tx.weddingGuest.update({
          where: { id: a.guestId },
          data: {
            rsvpStatus: a.rsvpStatus,
            respondedAt: now,
            dietaryNotes: a.dietaryNotes,
            diet: a.diet,
            isPregnant: a.isPregnant,
            severeAllergy: a.severeAllergy,
            healthNotedAt: null,
            needsBus: a.rsvpStatus === 'ATTENDING' && a.needsBus,
            allergens: {
              deleteMany: {},
              create: a.allergenIds.map((allergenId) => ({ allergenId })),
            },
          },
        });
      }
      await tx.weddingGuest.deleteMany({
        where: {
          groupId,
          isPlusOne: true,
          id: { notIn: plusOnes.flatMap((p) => p.guestId ?? []) },
        },
      });
      const kept = new Set(
        (
          await tx.weddingGuest.findMany({
            where: { groupId, isPlusOne: true },
            select: { id: true },
          })
        ).map((g) => g.id),
      );
      for (const { guestId, data: p } of plusOnes) {
        // Si los novios lo han quitado mientras tanto, se crea de nuevo.
        if (!guestId || !kept.has(guestId)) {
          await tx.weddingGuest.create({
            data: { ...guestCreate(weddingId, p), groupId },
          });
          continue;
        }
        // Ni menú, ni mesa, ni contacto, ni notas: eso no se responde aquí.
        await tx.weddingGuest.update({
          where: { id: guestId },
          data: {
            firstName: p.firstName,
            lastName: p.lastName,
            ageGroup: p.ageGroup,
            rsvpStatus: p.rsvpStatus,
            respondedAt: now,
            dietaryNotes: p.dietaryNotes,
            diet: p.diet,
            isPregnant: p.isPregnant,
            severeAllergy: p.severeAllergy,
            healthNotedAt: null,
            needsBus: p.needsBus,
            allergens: {
              deleteMany: {},
              create: p.allergenIds.map((allergenId) => ({ allergenId })),
            },
          },
        });
      }
      await tx.weddingGuestGroup.update({
        where: { id: groupId },
        data: {
          respondedAt: now,
          responseNote: note,
          healthConsentAt: healthConsent ? now : null,
        },
      });
      await tx.weddingInvitation.updateMany({
        where: { groupId, status: { in: ['SENT', 'DELIVERED', 'OPENED'] } },
        data: { status: 'RESPONDED' },
      });
      return true;
    };
    // Tras esperar el turno hay que leer lo que dejó el anterior.
    return this.prisma.$transaction(save, { isolationLevel: 'ReadCommitted' });
  }
}
