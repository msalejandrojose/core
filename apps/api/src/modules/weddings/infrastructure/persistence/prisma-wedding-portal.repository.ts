import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import type {
  Portal,
  PortalMoment,
  PortalPlace,
  WeddingPortalRepositoryPort,
} from '../../application/ports/wedding-portal-repository.port';

@Injectable()
export class PrismaWeddingPortalRepository implements WeddingPortalRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  find(weddingId: string): Promise<Portal | null> {
    return this.prisma.weddingGuestPortal.findUnique({
      where: { weddingId },
      select: {
        showMenu: true,
        showTables: true,
        dressCode: true,
        transport: true,
        lodging: true,
        gifts: true,
        other: true,
        contactName: true,
        contactPhone: true,
      },
    });
  }

  async previewToken(weddingId: string, token: string): Promise<string> {
    // Dos personas a la vez: se queda el primero.
    await this.prisma.weddingGuestPortal.createMany({
      data: { weddingId, previewToken: token },
      skipDuplicates: true,
    });
    const row = await this.prisma.weddingGuestPortal.findUniqueOrThrow({
      where: { weddingId },
      select: { previewToken: true },
    });
    return row.previewToken;
  }

  async weddingIdByPreview(token: string): Promise<string | null> {
    const row = await this.prisma.weddingGuestPortal.findUnique({
      where: { previewToken: token },
      select: { weddingId: true },
    });
    return row?.weddingId ?? null;
  }

  async update(weddingId: string, data: Partial<Portal>): Promise<void> {
    await this.prisma.weddingGuestPortal.update({ where: { weddingId }, data });
  }

  async moments(weddingId: string): Promise<PortalMoment[]> {
    const rows = await this.prisma.weddingTimelineItem.findMany({
      where: { weddingId },
      orderBy: [{ startsAt: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
        startedAt: true,
        finishedAt: true,
        delayMin: true,
        location: true,
        visibleToCouple: true,
        visibleToGuests: true,
        space: { select: { name: true } },
      },
    });
    return rows.map((r) => ({ ...r, space: r.space?.name ?? null }));
  }

  async setMoments(
    weddingId: string,
    moments: { id: string; visible: boolean }[],
  ): Promise<void> {
    await this.prisma.$transaction(
      [true, false].map((visible) =>
        this.prisma.weddingTimelineItem.updateMany({
          where: {
            weddingId,
            visibleToCouple: true,
            id: {
              in: moments.filter((m) => m.visible === visible).map((m) => m.id),
            },
          },
          data: { visibleToGuests: visible },
        }),
      ),
    );
  }

  async publishedSlug(weddingId: string): Promise<string | null> {
    const row = await this.prisma.weddingSite.findFirst({
      where: { weddingId, publishedAt: { not: null } },
      select: { wedding: { select: { publicSlug: true } } },
    });
    return row?.wedding.publicSlug ?? null;
  }

  async place(weddingId: string): Promise<PortalPlace | null> {
    const row = await this.prisma.wedding.findUnique({
      where: { id: weddingId },
      select: {
        venue: {
          select: {
            name: true,
            address: true,
            city: true,
            latitude: true,
            longitude: true,
          },
        },
      },
    });
    const v = row?.venue;
    if (!v) return null;
    return {
      ...v,
      latitude: v.latitude === null ? null : Number(v.latitude),
      longitude: v.longitude === null ? null : Number(v.longitude),
    };
  }
}
