import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type { Prisma } from '../../../../generated/prisma/client';
import type {
  AccountBlock,
  ErasableVenue,
  PersonRecord,
  WeddingErasureRepositoryPort,
} from '../../application/ports/wedding-erasure-repository.port';
import { eraseOffers } from './prisma-wedding-offer.repository';

type Tx = Prisma.TransactionClient;

/** Cuenta que no lleva a ninguna parte: ni boda, ni finca, ni equipo. */
const LOOSE: Prisma.UserWhereInput = {
  weddingCouples: { none: {} },
  weddingVenueMemberships: { none: {} },
  weddingSupplierMemberships: { none: {} },
  userRoles: { none: {} },
  userApiSectionPermissions: { none: {} },
  weddingsCoordinated: { none: {} },
  weddingTeams: { none: {} },
};

const fullName = (p: { firstName: string | null; lastName: string | null }) =>
  [p.firstName, p.lastName].filter(Boolean).join(' ') || null;

@Injectable()
export class PrismaWeddingErasureRepository implements WeddingErasureRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findPerson(email: string): Promise<PersonRecord> {
    const [leads, visits, offers, user] = await Promise.all([
      this.prisma.lead.findMany({
        where: { emailNormalized: email },
        orderBy: { createdAt: 'asc' },
        select: { id: true, firstName: true, lastName: true, createdAt: true },
      }),
      this.prisma.weddingAppointment.count({ where: { contactEmail: email } }),
      this.prisma.weddingVenueOffer.count({ where: { contactEmail: email } }),
      this.prisma.user.findUnique({
        where: { email },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          createdAt: true,
          weddingCouples: {
            take: 1,
            select: { wedding: { select: { title: true } } },
          },
          weddingVenueMemberships: {
            take: 1,
            select: { venue: { select: { name: true } } },
          },
          weddingSupplierMemberships: {
            take: 1,
            select: { supplier: { select: { name: true } } },
          },
          _count: {
            select: {
              userRoles: true,
              userApiSectionPermissions: true,
              weddingsCoordinated: true,
              weddingTeams: true,
            },
          },
        },
      }),
    ]);
    const block = (u: NonNullable<typeof user>): AccountBlock | null => {
      const [couple] = u.weddingCouples;
      if (couple) return { reason: 'COUPLE', name: couple.wedding.title };
      const [venue] = u.weddingVenueMemberships;
      if (venue) return { reason: 'VENUE', name: venue.venue.name };
      const [supplier] = u.weddingSupplierMemberships;
      if (supplier) return { reason: 'SUPPLIER', name: supplier.supplier.name };
      const n = u._count;
      return n.userRoles ||
        n.userApiSectionPermissions ||
        n.weddingsCoordinated ||
        n.weddingTeams
        ? { reason: 'TEAM' }
        : null;
    };
    return {
      leads: leads.map((l) => ({
        id: l.id,
        name: fullName(l),
        createdAt: l.createdAt,
      })),
      visits,
      offers,
      account: user && {
        id: user.id,
        name: fullName(user),
        createdAt: user.createdAt,
        block: block(user),
      },
    };
  }

  async erasePerson(email: string, leadIds: string[]): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const leads = await tx.lead.findMany({
        where: { id: { in: leadIds }, emailNormalized: email },
        select: { id: true, formResponseId: true },
      });
      const ids = leads.map((l) => l.id);
      // Las automatizaciones guardan una copia de lo que llegó.
      const events = (
        await tx.workflowEvent.findMany({
          where: { correlationId: { in: ids } },
          select: { id: true },
        })
      ).map((e) => e.id);
      if (events.length) {
        await tx.pendingAction.updateMany({
          where: { consumedEventId: { in: events } },
          data: { consumedEventId: null },
        });
        await tx.pendingAction.deleteMany({
          where: { triggerEventId: { in: events } },
        });
        await tx.workflowRun.deleteMany({
          where: { triggerEventId: { in: events } },
        });
        await tx.workflowEvent.deleteMany({ where: { id: { in: events } } });
      }
      await tx.formResponse.deleteMany({
        where: { id: { in: leads.flatMap((l) => l.formResponseId ?? []) } },
      });
      await tx.lead.deleteMany({ where: { id: { in: ids } } });
      await tx.weddingAppointment.updateMany({
        where: { contactEmail: email },
        data: { contactEmail: null },
      });
      await tx.notificationDelivery.deleteMany({ where: { toAddress: email } });
    });
  }

  eraseAccount(userId: string): Promise<boolean> {
    return this.prisma.$transaction(
      async (tx) => (await eraseLoose(tx, [userId])) === 1,
    );
  }

  async venues(): Promise<ErasableVenue[]> {
    const rows = await this.prisma.weddingVenue.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        isActive: true,
        _count: {
          select: {
            weddings: { where: { dataErasedAt: null } },
            members: true,
          },
        },
      },
    });
    return rows.map(({ _count, ...v }) => ({ ...v, ..._count }));
  }

  async eraseVenue(id: string): Promise<boolean> {
    return this.prisma.$transaction(
      async (tx) => {
        const venueId = id;
        // Que no entre una boda nueva mientras se borra.
        await tx.$queryRaw`SELECT id FROM wedding_venue WHERE id = ${id} FOR UPDATE`;
        if (await tx.wedding.count({ where: { venueId, dataErasedAt: null } }))
          return false;
        const venue = await tx.weddingVenue.findUnique({
          where: { id },
          select: {
            coverFileId: true,
            members: { select: { userId: true } },
            agreements: { select: { fileId: true } },
            threads: {
              select: {
                messages: {
                  where: { fileId: { not: null } },
                  select: { fileId: true },
                },
              },
            },
          },
        });
        if (!venue) return false;
        await eraseOffers(tx, { venueId });
        await tx.weddingOnboarding.deleteMany({
          where: { view: 'VENUE', scopeId: id },
        });
        await tx.weddingFilePurge.createMany({
          data: [
            venue.coverFileId,
            ...venue.agreements.map((a) => a.fileId),
            ...venue.threads.flatMap((t) => t.messages.map((m) => m.fileId)),
          ].flatMap((fileId) => (fileId ? [{ fileId }] : [])),
          skipDuplicates: true,
        });
        await tx.weddingVenue.delete({ where: { id } });
        await eraseLoose(
          tx,
          venue.members.map((m) => m.userId),
        );
        return true;
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  }
}

/** Borra, de esas cuentas, las que no llevan a ninguna parte. */
async function eraseLoose(tx: Tx, userIds: string[]): Promise<number> {
  const ids = (
    await tx.user.findMany({
      where: { id: { in: userIds }, ...LOOSE },
      select: { id: true },
    })
  ).map((u) => u.id);
  if (!ids.length) return 0;
  const files = await tx.storedFile.findMany({
    where: { ownerUserId: { in: ids } },
    select: { id: true },
  });
  await tx.weddingFilePurge.createMany({
    data: files.map((f) => ({ fileId: f.id })),
    skipDuplicates: true,
  });
  const { count } = await tx.user.deleteMany({ where: { id: { in: ids } } });
  return count;
}
