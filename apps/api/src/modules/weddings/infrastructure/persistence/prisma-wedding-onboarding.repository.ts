import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { Prisma } from '../../../../generated/prisma/client';
import type {
  OnboardingKey,
  OnboardingRow,
  WeddingOnboardingRepositoryPort,
} from '../../application/ports/wedding-onboarding-repository.port';
import { CATERER_WEDDING_STATUSES } from '../../domain/services/caterer';
import { ACCEPTED_KINDS } from '../../domain/services/legal';
import type { OnboardingView } from '../../domain/services/onboarding';
import type { WeddingScope } from '../../domain/services/wedding-actor';

const strings = (v: Prisma.JsonValue): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

@Injectable()
export class PrismaWeddingOnboardingRepository implements WeddingOnboardingRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async find(key: OnboardingKey): Promise<OnboardingRow | null> {
    const row = await this.prisma.weddingOnboarding.findUnique({
      where: { userId_view_scopeId: key },
    });
    return row
      ? { ...row, seen: strings(row.seen), skipped: strings(row.skipped) }
      : null;
  }

  async skippedIn(view: OnboardingView, scopeId: string): Promise<string[]> {
    const rows = await this.prisma.weddingOnboarding.findMany({
      where: { view, scopeId },
      select: { skipped: true },
    });
    return [...new Set(rows.flatMap((r) => strings(r.skipped)))];
  }

  async save(
    key: OnboardingKey,
    data: Partial<Omit<OnboardingRow, 'startedAt'>>,
  ): Promise<OnboardingRow> {
    const row = await this.prisma.weddingOnboarding.upsert({
      where: { userId_view_scopeId: key },
      create: { ...key, seen: [], skipped: [], ...data },
      update: data,
    });
    return { ...row, seen: strings(row.seen), skipped: strings(row.skipped) };
  }

  async plannerFacts(teamRoleCodes: string[]) {
    const [venues, weddings, couples, legal, teamMembers] = await Promise.all([
      this.prisma.weddingVenue.count(),
      this.prisma.wedding.count({ where: { deletedAt: null } }),
      this.prisma.weddingCouple.count({
        where: { wedding: { deletedAt: null } },
      }),
      this.prisma.weddingLegalDocument.findMany({
        where: { kind: { in: ACCEPTED_KINDS }, publishedAt: { not: null } },
        distinct: ['kind'],
        select: { kind: true },
      }),
      this.prisma.user.count({
        where: {
          userType: 'BACKOFFICE',
          weddingVenueMemberships: { none: {} },
          weddingSupplierMemberships: { none: {} },
          userRoles: { some: { userRole: { code: { in: teamRoleCodes } } } },
        },
      }),
    ]);
    return {
      venues,
      weddings,
      couples,
      legalPublished: legal.length === ACCEPTED_KINDS.length,
      teamMembers,
    };
  }

  async weddingWithoutCouple(scope: WeddingScope): Promise<string | null> {
    const row = await this.prisma.wedding.findFirst({
      where: {
        deletedAt: null,
        status: { in: ['INQUIRY', 'BOOKED'] },
        couple: { none: {} },
        ...(scope.all ? {} : { id: { in: scope.weddingIds } }),
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    return row?.id ?? null;
  }

  async venueFacts(venueId: string) {
    const [venue, spaces, markedDates, menus, members] = await Promise.all([
      this.prisma.weddingVenue.findUnique({
        where: { id: venueId },
        select: { address: true, phone: true, maxCapacity: true },
      }),
      this.prisma.weddingVenueSpace.count({
        where: { venueId, isActive: true },
      }),
      this.prisma.weddingVenueAvailability.count({
        where: { venueId, weddingId: null, status: { not: 'AVAILABLE' } },
      }),
      this.prisma.weddingMenu.count({ where: { venueId, weddingId: null } }),
      this.prisma.weddingVenueMember.count({ where: { venueId } }),
    ]);
    return {
      hasContact: Boolean(venue?.address && venue.phone && venue.maxCapacity),
      spaces,
      markedDates,
      menus,
      members,
    };
  }

  async catererFacts(supplierId: string, userId: string, since: Date) {
    const where: Prisma.WeddingWhereInput = {
      catererId: supplierId,
      deletedAt: null,
      status: { in: CATERER_WEDDING_STATUSES },
      OR: [{ date: null }, { date: { gte: since } }],
    };
    const [weddings, first, agendaHours, preferences] = await Promise.all([
      this.prisma.wedding.count({ where }),
      this.prisma.wedding.findFirst({
        where,
        orderBy: { date: { sort: 'asc', nulls: 'last' } },
        select: { id: true },
      }),
      this.prisma.weddingAgendaHour.count({ where: { supplierId } }),
      this.prisma.weddingNoticePreference.count({ where: { userId } }),
    ]);
    return {
      weddings,
      firstWeddingId: first?.id ?? null,
      agendaHours,
      hasNoticePreferences: preferences > 0,
    };
  }

  async coupleFacts(weddingId: string) {
    const [couple, guestGroups, site, photos] = await Promise.all([
      this.prisma.weddingCouple.count({ where: { weddingId } }),
      this.prisma.weddingGuestGroup.count({ where: { weddingId } }),
      this.prisma.weddingSite.findUnique({ where: { weddingId } }),
      this.prisma.weddingSitePhoto.count({ where: { weddingId } }),
    ]);
    return {
      couple,
      guestGroups,
      // La web se crea sola al abrirla: cuenta cuando ya han cambiado algo.
      siteChanged:
        photos > 0 ||
        (!!site &&
          (!!site.coverKey ||
            !!site.publishedAt ||
            site.updatedAt.getTime() - site.createdAt.getTime() > 1000)),
    };
  }
}
