import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import { CursorCodec } from '../../../../shared/pagination/cursor.codec';
import type { CursorPage } from '../../../../shared/pagination/pagination.types';
import type {
  Album,
  AlbumGuest,
  AlbumPatch,
  AlbumPhoto,
  AlbumPhotoFilter,
  AlbumStats,
  NewAlbumPhoto,
  WeddingAlbumRepositoryPort,
} from '../../application/ports/wedding-album-repository.port';
import type { AlbumPhotoStatus } from '../../domain/services/album';

const PHOTO = {
  id: true,
  albumId: true,
  guest: { select: { id: true, name: true } },
  storageKey: true,
  thumbKey: true,
  sizeBytes: true,
  width: true,
  height: true,
  status: true,
  favorite: true,
  reportedById: true,
  createdAt: true,
} satisfies Prisma.WeddingAlbumPhotoSelect;

const GUEST = { id: true, albumId: true, name: true } as const;

const whereOf = (
  albumId: string,
  f: AlbumPhotoFilter,
): Prisma.WeddingAlbumPhotoWhereInput => ({
  albumId,
  ...(f.status ? { status: { in: f.status } } : {}),
  ...(f.favorite === undefined ? {} : { favorite: f.favorite }),
  ...(f.guestId ? { guestId: f.guestId } : {}),
  ...(f.reportedById ? { reportedById: f.reportedById } : {}),
});

@Injectable()
export class PrismaWeddingAlbumRepository implements WeddingAlbumRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  find(weddingId: string): Promise<Album | null> {
    return this.prisma.weddingAlbum.findUnique({ where: { weddingId } });
  }

  findByToken(token: string): Promise<Album | null> {
    return this.prisma.weddingAlbum.findUnique({ where: { token } });
  }

  async ensure(weddingId: string, token: string): Promise<Album> {
    // Los dos novios a la vez: se queda el primero.
    await this.prisma.weddingAlbum.createMany({
      data: { weddingId, token },
      skipDuplicates: true,
    });
    return this.prisma.weddingAlbum.findUniqueOrThrow({ where: { weddingId } });
  }

  update(albumId: string, data: AlbumPatch): Promise<Album> {
    return this.prisma.weddingAlbum.update({ where: { id: albumId }, data });
  }

  findGuest(albumId: string, keyHash: string): Promise<AlbumGuest | null> {
    return this.prisma.weddingAlbumGuest.findFirst({
      where: { keyHash, albumId },
      select: GUEST,
    });
  }

  createGuest(
    albumId: string,
    name: string,
    keyHash: string,
  ): Promise<AlbumGuest> {
    return this.prisma.weddingAlbumGuest.create({
      data: { albumId, name, keyHash },
      select: GUEST,
    });
  }

  async renameGuest(id: string, name: string): Promise<void> {
    await this.prisma.weddingAlbumGuest.update({
      where: { id },
      data: { name },
    });
  }

  countGuests(albumId: string): Promise<number> {
    return this.prisma.weddingAlbumGuest.count({ where: { albumId } });
  }

  async contributors(
    albumId: string,
  ): Promise<{ id: string; name: string; photos: number }[]> {
    const rows = await this.prisma.weddingAlbumGuest.findMany({
      where: { albumId, photos: { some: { status: 'VISIBLE' } } },
      orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        name: true,
        _count: { select: { photos: { where: { status: 'VISIBLE' } } } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      photos: r._count.photos,
    }));
  }

  findPhoto(albumId: string, id: string): Promise<AlbumPhoto | null> {
    return this.prisma.weddingAlbumPhoto.findFirst({
      where: { id, albumId },
      select: PHOTO,
    });
  }

  findUploaded(guestId: string, clientId: string): Promise<AlbumPhoto | null> {
    return this.prisma.weddingAlbumPhoto.findUnique({
      where: { guestId_clientId: { guestId, clientId } },
      select: PHOTO,
    });
  }

  async createPhoto(data: NewAlbumPhoto): Promise<AlbumPhoto | null> {
    try {
      return await this.prisma.weddingAlbumPhoto.create({
        data,
        select: PHOTO,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        return null;
      throw e;
    }
  }

  async updatePhoto(
    id: string,
    data: {
      status?: AlbumPhotoStatus;
      favorite?: boolean;
      reportedById?: string;
    },
  ): Promise<void> {
    // `updateMany`: si la acaban de borrar, no hay nada que cambiar.
    await this.prisma.weddingAlbumPhoto.updateMany({ where: { id }, data });
  }

  async deletePhoto(id: string): Promise<void> {
    await this.prisma.weddingAlbumPhoto.deleteMany({ where: { id } });
  }

  async photos(
    albumId: string,
    filter: AlbumPhotoFilter,
    page: { limit: number; cursor?: string },
  ): Promise<CursorPage<AlbumPhoto>> {
    const from = page.cursor ? CursorCodec.decode(page.cursor) : null;
    const at = from ? new Date(from.createdAt) : null;
    const rows = await this.prisma.weddingAlbumPhoto.findMany({
      where: {
        ...whereOf(albumId, filter),
        ...(from && at
          ? {
              OR: [
                { createdAt: { lt: at } },
                { createdAt: at, id: { gt: from.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: page.limit + 1,
      select: PHOTO,
    });
    const items = rows.slice(0, page.limit);
    const last = items.at(-1);
    return {
      items,
      nextCursor:
        rows.length > page.limit && last
          ? CursorCodec.encode({
              id: last.id,
              createdAt: last.createdAt.toISOString(),
            })
          : null,
    };
  }

  visibleOrder(albumId: string): Promise<{ id: string; sizeBytes: number }[]> {
    return this.prisma.weddingAlbumPhoto.findMany({
      where: { albumId, status: 'VISIBLE' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, sizeBytes: true },
    });
  }

  photosByIds(albumId: string, ids: string[]): Promise<AlbumPhoto[]> {
    return this.prisma.weddingAlbumPhoto.findMany({
      where: { albumId, id: { in: ids } },
      select: PHOTO,
    });
  }

  countPhotos(albumId: string, filter: AlbumPhotoFilter): Promise<number> {
    return this.prisma.weddingAlbumPhoto.count({
      where: whereOf(albumId, filter),
    });
  }

  async stats(albumId: string): Promise<AlbumStats> {
    const [groups, favorites, guests] = await Promise.all([
      this.prisma.weddingAlbumPhoto.groupBy({
        by: ['status'],
        where: { albumId },
        _count: { _all: true },
        _sum: { sizeBytes: true },
      }),
      this.countPhotos(albumId, { status: ['VISIBLE'], favorite: true }),
      this.prisma.weddingAlbumGuest.count({
        where: { albumId, photos: { some: { status: 'VISIBLE' } } },
      }),
    ]);
    const byStatus = { VISIBLE: 0, PENDING: 0, REPORTED: 0, HIDDEN: 0 };
    let bytes = 0;
    for (const g of groups) {
      byStatus[g.status] = g._count._all;
      bytes += Number(g._sum.sizeBytes ?? 0);
    }
    return { byStatus, favorites, guests, bytes };
  }

  async claimReviewNotice(
    albumId: string,
    before: Date,
    at: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.weddingAlbum.updateMany({
      where: {
        id: albumId,
        OR: [{ reviewNoticeAt: null }, { reviewNoticeAt: { lte: before } }],
      },
      data: { reviewNoticeAt: at },
    });
    return count > 0;
  }

  async claimDeletionNotice(
    albumId: string,
    notice: 'monthNoticeAt' | 'weekNoticeAt',
    at: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.weddingAlbum.updateMany({
      where: { id: albumId, [notice]: null },
      data: { [notice]: at },
    });
    return count > 0;
  }

  async expiring(
    weddingBefore: Date,
  ): Promise<(Album & { weddingDate: Date | null })[]> {
    const rows = await this.prisma.weddingAlbum.findMany({
      where: {
        purgedAt: null,
        wedding: { deletedAt: null },
        OR: [
          { wedding: { date: { lte: weddingBefore } } },
          { monthNoticeAt: { not: null } },
          { weekNoticeAt: { not: null } },
        ],
      },
      include: { wedding: { select: { date: true } } },
    });
    return rows.map(({ wedding, ...album }) => ({
      ...album,
      weddingDate: wedding.date,
    }));
  }

  async purge(albumId: string, at: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.weddingAlbumPhoto.deleteMany({ where: { albumId } }),
      this.prisma.weddingAlbumGuest.deleteMany({ where: { albumId } }),
      this.prisma.weddingAlbum.update({
        where: { id: albumId },
        data: { purgedAt: at },
      }),
    ]);
  }
}
