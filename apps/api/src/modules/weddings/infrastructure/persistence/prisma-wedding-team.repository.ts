import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type {
  TeamMemberRow,
  TeamWedding,
  WeddingTeamRepositoryPort,
} from '../../application/ports/wedding-team-repository.port';

const memberSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  passwordHash: true,
  userRoles: { select: { userRole: { select: { code: true } } } },
} as const;

type MemberRecord = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  passwordHash: string | null;
  userRoles: { userRole: { code: string } }[];
};

const toMember = (u: MemberRecord): TeamMemberRow => ({
  id: u.id,
  email: u.email,
  firstName: u.firstName,
  lastName: u.lastName,
  isActive: u.isActive,
  lastLoginAt: u.lastLoginAt,
  createdAt: u.createdAt,
  hasPassword: u.passwordHash !== null,
  roleCodes: u.userRoles.map((r) => r.userRole.code),
});

const weddingSelect = {
  id: true,
  title: true,
  date: true,
  status: true,
  coordinatorId: true,
  venue: { select: { name: true } },
} as const;

@Injectable()
export class PrismaWeddingTeamRepository implements WeddingTeamRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async assignedWeddingIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.wedding.findMany({
      where: {
        deletedAt: null,
        OR: [{ coordinatorId: userId }, { team: { some: { userId } } }],
      },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async listMembers(roleCodes: string[]): Promise<TeamMemberRow[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        userType: 'BACKOFFICE',
        weddingVenueMemberships: { none: {} },
        weddingSupplierMemberships: { none: {} },
        userRoles: { some: { userRole: { code: { in: roleCodes } } } },
      },
      orderBy: [{ firstName: 'asc' }, { email: 'asc' }],
      select: memberSelect,
    });
    return rows.map(toMember);
  }

  async findMember(userId: string): Promise<TeamMemberRow | null> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: memberSelect,
    });
    return u ? toMember(u) : null;
  }

  async weddingsOf(userIds: string[]): Promise<Map<string, TeamWedding[]>> {
    const out = new Map<string, TeamWedding[]>(userIds.map((id) => [id, []]));
    if (!userIds.length) return out;
    const [coordinated, members] = await Promise.all([
      this.prisma.wedding.findMany({
        where: { coordinatorId: { in: userIds }, deletedAt: null },
        select: weddingSelect,
        orderBy: [{ date: 'asc' }],
      }),
      this.prisma.weddingTeamMember.findMany({
        where: { userId: { in: userIds }, wedding: { deletedAt: null } },
        select: { userId: true, wedding: { select: weddingSelect } },
      }),
    ]);
    const push = (
      userId: string,
      w: (typeof coordinated)[number],
      coordinator: boolean,
    ) => {
      const list = out.get(userId);
      if (!list || list.some((x) => x.id === w.id)) return;
      list.push({
        id: w.id,
        title: w.title,
        date: w.date,
        status: w.status,
        venueName: w.venue?.name ?? null,
        coordinator,
      });
    };
    for (const w of coordinated) push(w.coordinatorId!, w, true);
    for (const m of members) push(m.userId, m.wedding, false);
    for (const list of out.values())
      list.sort(
        (a, b) =>
          (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity),
      );
    return out;
  }

  async setTeamRole(
    userId: string,
    roleCode: string,
    teamCodes: string[],
    assignedById: string,
  ): Promise<void> {
    const roles = await this.prisma.userRole.findMany({
      where: { code: { in: teamCodes } },
      select: { id: true, code: true },
    });
    const target = roles.find((r) => r.code === roleCode);
    if (!target)
      throw new Error(`Falta el rol "${roleCode}": corre el seed de bodas.`);
    await this.prisma.$transaction([
      this.prisma.userUserRole.deleteMany({
        where: {
          userId,
          userRoleId: {
            in: roles.filter((r) => r.id !== target.id).map((r) => r.id),
          },
        },
      }),
      this.prisma.userUserRole.upsert({
        where: { userId_userRoleId: { userId, userRoleId: target.id } },
        create: {
          userId,
          userRoleId: target.id,
          assignedByUserId: assignedById,
        },
        update: {},
      }),
    ]);
  }

  async removeFromTeam(userId: string, teamCodes: string[]): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.userUserRole.deleteMany({
        where: { userId, userRole: { code: { in: teamCodes } } },
      }),
      this.prisma.weddingTeamMember.deleteMany({ where: { userId } }),
    ]);
  }

  async addToWedding(weddingId: string, userId: string): Promise<void> {
    await this.prisma.weddingTeamMember.upsert({
      where: { weddingId_userId: { weddingId, userId } },
      create: { weddingId, userId },
      update: {},
    });
  }

  async removeFromWedding(weddingId: string, userId: string): Promise<void> {
    await this.prisma.weddingTeamMember.deleteMany({
      where: { weddingId, userId },
    });
  }
}
