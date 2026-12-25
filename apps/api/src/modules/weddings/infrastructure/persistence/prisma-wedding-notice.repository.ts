import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type {
  NewNotice,
  NoticeRow,
  OverduePayment,
  PendingEmail,
  VenueNote,
  WeddingNoticeRepositoryPort,
  WeddingParties,
} from '../../application/ports/wedding-notice-repository.port';
import { CATERING_CATEGORY } from '../../domain/services/caterer';
import {
  emailAgain,
  withDefaults,
  type NoticePreferences,
} from '../../domain/services/notices';
import type { PartyRole } from '../../domain/services/operations';

/** Rol que lo ve todo en bodas y el de administración de la plataforma. */
const ADMIN_ROLES = ['organizador', 'admin'];

/** Los avisos de una boda en la papelera no se ven ni se envían. */
const LIVE_NOTICE = {
  OR: [{ weddingId: null }, { wedding: { deletedAt: null } }],
} satisfies Prisma.WeddingNoticeWhereInput;

const activeUser = { select: { id: true, email: true, isActive: true } };

@Injectable()
export class PrismaWeddingNoticeRepository implements WeddingNoticeRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async parties(weddingId: string): Promise<WeddingParties | null> {
    const w = await this.prisma.wedding.findUnique({
      where: { id: weddingId, deletedAt: null },
      select: {
        id: true,
        title: true,
        date: true,
        status: true,
        coordinator: activeUser,
        team: { select: { user: activeUser } },
        couple: { select: { user: activeUser } },
        venue: {
          select: {
            id: true,
            name: true,
            email: true,
            members: { select: { user: activeUser } },
          },
        },
        caterer: {
          select: {
            id: true,
            isActive: true,
            category: { select: { code: true } },
            members: { select: { user: activeUser } },
          },
        },
      },
    });
    if (!w) return null;
    const people = (
      rows: { user: { id: string; email: string; isActive: boolean } }[],
    ) =>
      rows
        .filter((r) => r.user.isActive)
        .map(({ user: { id, email } }) => ({ id, email }));
    const active = (rows: Parameters<typeof people>[0]) =>
      people(rows).map((p) => p.id);
    const caterer =
      w.caterer?.isActive && w.caterer.category.code === CATERING_CATEGORY
        ? w.caterer
        : null;
    const coordinator = w.coordinator?.isActive ? [w.coordinator.id] : [];
    return {
      id: w.id,
      title: w.title,
      date: w.date,
      status: w.status,
      venue: w.venue && {
        id: w.venue.id,
        name: w.venue.name,
        email: w.venue.email,
      },
      planners: [...new Set([...coordinator, ...active(w.team)])],
      couple: active(w.couple),
      venueMembers: people(w.venue?.members ?? []),
      caterer: caterer && { id: caterer.id, members: people(caterer.members) },
    };
  }

  async admins(): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        isActive: true,
        userType: 'BACKOFFICE',
        weddingVenueMemberships: { none: {} },
        userRoles: { some: { userRole: { code: { in: ADMIN_ROLES } } } },
      },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async venueMembers(venueId: string): Promise<string[]> {
    const rows = await this.prisma.weddingVenueMember.findMany({
      where: { venueId, user: { isActive: true } },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }

  async push(notices: NewNotice[], at: Date): Promise<void> {
    const existing = await this.prisma.weddingNotice.findMany({
      where: {
        OR: notices.map(({ userId, key }) => ({ userId, key })),
      },
    });
    const old = new Map(existing.map((n) => [`${n.userId} ${n.key}`, n]));
    const fresh: Prisma.WeddingNoticeCreateManyInput[] = [];
    for (const { email, ...n } of notices) {
      const was = old.get(`${n.userId} ${n.key}`);
      if (!was) {
        fresh.push({
          ...n,
          emailStatus: email ? 'PENDING' : 'NONE',
          happenedAt: at,
        });
        continue;
      }
      if (n.revision !== null && was.revision === n.revision) continue;
      await this.prisma.weddingNotice.update({
        where: { id: was.id },
        data: {
          ...n,
          readAt: null,
          happenedAt: at,
          ...(email && emailAgain(was, at) ? { emailStatus: 'PENDING' } : {}),
        },
      });
    }
    // Si otra petición lo ha creado a la vez, ya está avisado.
    if (fresh.length)
      await this.prisma.weddingNotice.createMany({
        data: fresh,
        skipDuplicates: true,
      });
  }

  async list(
    userId: string,
    page: { unreadOnly: boolean; cursor: string | null; limit: number },
  ): Promise<NoticeRow[]> {
    return this.prisma.weddingNotice.findMany({
      where: {
        userId,
        inApp: true,
        ...LIVE_NOTICE,
        ...(page.unreadOnly ? { readAt: null } : {}),
      },
      orderBy: [{ happenedAt: 'desc' }, { id: 'desc' }],
      take: page.limit,
      ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
      select: {
        id: true,
        topic: true,
        wedding: { select: { id: true, title: true } },
        title: true,
        body: true,
        path: true,
        important: true,
        readAt: true,
        happenedAt: true,
      },
    });
  }

  unread(userId: string): Promise<number> {
    return this.prisma.weddingNotice.count({
      where: { userId, inApp: true, readAt: null, ...LIVE_NOTICE },
    });
  }

  async markRead(userId: string, id: string, at: Date): Promise<void> {
    await this.prisma.weddingNotice.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: at },
    });
  }

  async markAllRead(userId: string, at: Date): Promise<void> {
    await this.prisma.weddingNotice.updateMany({
      where: { userId, readAt: null },
      data: { readAt: at },
    });
  }

  async markKeyRead(
    key: string,
    who: { userId: string } | { audience: PartyRole },
    at: Date,
  ): Promise<void> {
    await this.prisma.weddingNotice.updateMany({
      where: { key, ...who, readAt: null },
      data: { readAt: at },
    });
  }

  async preferences(
    userIds: string[],
  ): Promise<Map<string, NoticePreferences>> {
    const rows = await this.prisma.weddingNoticePreference.findMany({
      where: { userId: { in: userIds } },
    });
    return new Map(rows.map((r) => [r.userId, withDefaults(r)]));
  }

  async savePreferences(userId: string, p: NoticePreferences): Promise<void> {
    const data = {
      topics: p.topics as unknown as Prisma.InputJsonValue,
      deadlineLead: p.deadlineLead,
      emailMode: p.emailMode,
    };
    await this.prisma.weddingNoticePreference.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
  }

  async pendingEmails(
    since: Date,
    userIds?: string[],
  ): Promise<PendingEmail[]> {
    const rows = await this.prisma.weddingNotice.findMany({
      where: {
        emailStatus: 'PENDING',
        readAt: null,
        ...LIVE_NOTICE,
        happenedAt: { gte: since },
        user: { isActive: true },
        ...(userIds ? { userId: { in: userIds } } : {}),
      },
      orderBy: { happenedAt: 'desc' },
      take: 1000,
      select: {
        id: true,
        userId: true,
        user: { select: { email: true } },
        audience: true,
        wedding: { select: { title: true } },
        path: true,
        happenedAt: true,
      },
    });
    return rows.map(({ user, wedding, ...r }) => ({
      ...r,
      email: user.email,
      weddingTitle: wedding?.title ?? null,
    }));
  }

  async lastEmailedAt(userIds: string[]): Promise<Map<string, Date>> {
    const rows = await this.prisma.weddingNotice.groupBy({
      by: ['userId'],
      where: { userId: { in: userIds }, emailedAt: { not: null } },
      _max: { emailedAt: true },
    });
    return new Map(rows.map((r) => [r.userId, r._max.emailedAt!]));
  }

  async claimEmails(ids: string[], at: Date): Promise<number> {
    const { count } = await this.prisma.weddingNotice.updateMany({
      where: { id: { in: ids }, emailStatus: 'PENDING' },
      data: { emailStatus: 'SENT', emailedAt: at },
    });
    return count;
  }

  async releaseEmails(ids: string[]): Promise<void> {
    await this.prisma.weddingNotice.updateMany({
      where: { id: { in: ids } },
      data: { emailStatus: 'PENDING', emailedAt: null },
    });
  }

  async overduePayments(from: Date, before: Date): Promise<OverduePayment[]> {
    const rows = await this.prisma.weddingPayment.findMany({
      where: {
        status: { in: ['PENDING', 'OVERDUE'] },
        dueDate: { gte: from, lt: before },
        wedding: { deletedAt: null, status: { not: 'CANCELLED' } },
      },
      select: {
        id: true,
        weddingId: true,
        concept: true,
        amountCents: true,
        dueDate: true,
      },
    });
    return rows.map((r) => ({ ...r, dueDate: r.dueDate! }));
  }

  venueNote(weddingId: string): Promise<VenueNote | null> {
    return this.prisma.weddingVenueNote.findUnique({
      where: { weddingId },
      select: { body: true, publishedAt: true },
    });
  }

  async saveVenueNote(
    weddingId: string,
    authorId: string,
    body: string,
    at: Date,
  ): Promise<void> {
    const data = { body, authorId, publishedAt: at };
    await this.prisma.weddingVenueNote.upsert({
      where: { weddingId },
      create: { weddingId, ...data },
      update: data,
    });
  }

  async removeVenueNote(weddingId: string): Promise<void> {
    await this.prisma.weddingVenueNote.deleteMany({ where: { weddingId } });
  }
}
