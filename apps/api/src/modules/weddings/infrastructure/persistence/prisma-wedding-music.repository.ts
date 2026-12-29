import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import {
  groupNames,
  isMusicCategory,
  sameSong,
  songKey,
  type MomentCode,
  type SavedMoment,
} from '../../domain/services/music';
import type {
  MomentData,
  MusicProgramItem,
  MusicSettings,
  NewRequest,
  PlayerLink,
  Song,
  WeddingMusicRepositoryPort,
} from '../../application/ports/wedding-music-repository.port';

type Tx = Prisma.TransactionClient;

const DEFAULTS: MusicSettings = {
  djNote: null,
  banned: [],
  deadlineDays: 4,
  guestsCanAsk: true,
  showRequests: true,
  openAtParty: false,
  remindedAt: null,
};

const songInclude = {
  votes: {
    orderBy: [{ createdAt: 'asc' }, { groupId: 'asc' }],
    include: {
      group: {
        select: {
          guests: {
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: {
              firstName: true,
              lastName: true,
              ageGroup: true,
              rsvpStatus: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.WeddingSongInclude;

@Injectable()
export class PrismaWeddingMusicRepository implements WeddingMusicRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async settings(weddingId: string): Promise<MusicSettings> {
    const row = await this.prisma.weddingMusic.findUnique({
      where: { weddingId },
    });
    if (!row) return { ...DEFAULTS };
    return {
      djNote: row.djNote,
      banned: Array.isArray(row.banned)
        ? row.banned.filter((b): b is string => typeof b === 'string')
        : [],
      deadlineDays: row.deadlineDays,
      guestsCanAsk: row.guestsCanAsk,
      showRequests: row.showRequests,
      openAtParty: row.openAtParty,
      remindedAt: row.remindedAt,
    };
  }

  async saveSettings(
    weddingId: string,
    data: Partial<MusicSettings>,
  ): Promise<void> {
    await this.prisma.weddingMusic.upsert({
      where: { weddingId },
      create: { weddingId, ...data },
      update: data,
    });
  }

  async songs(weddingId: string): Promise<Song[]> {
    const rows = await this.prisma.weddingSong.findMany({
      where: { weddingId, OR: [{ votes: { some: {} } }, { mustPlay: true }] },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: songInclude,
    });
    return rows
      .map(
        (r): Song => ({
          id: r.id,
          title: r.title,
          artist: r.artist,
          mustPlay: r.mustPlay,
          acceptedAt: r.acceptedAt,
          removedAt: r.removedAt,
          playedAt: r.playedAt,
          createdAt: r.createdAt,
          votes: r.votes.map((v) => ({
            groupId: v.groupId,
            who: groupNames(
              v.group.guests.map((g) => ({
                firstName: g.firstName,
                lastName: g.lastName,
                isAdult: g.ageGroup === 'ADULT',
                isComing: g.rsvpStatus === 'ATTENDING',
              })),
            ),
            asked: v.asked,
            note: v.note,
            live: v.live,
            createdAt: v.createdAt,
          })),
        }),
      )
      .sort((a, b) => b.votes.length - a.votes.length);
  }

  async ask(
    weddingId: string,
    data: NewRequest,
    max: number,
  ): Promise<boolean> {
    const { groupId, guestId, title, artist, note, live, replaces } = data;
    const run = () =>
      this.prisma.$transaction(
        async (tx) => {
          // Dos móviles del mismo grupo a la vez: el segundo espera.
          await tx.$queryRaw`SELECT id FROM wedding_guest_group WHERE id = ${groupId} FOR UPDATE`;
          const songs = await tx.weddingSong.findMany({
            where: { weddingId },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { id: true, title: true, artist: true },
          });
          const same = sameSong(songs, title, artist);
          const others = await tx.weddingSongVote.count({
            where: {
              groupId,
              asked: true,
              songId: {
                notIn: [same?.id, replaces].filter((x): x is string => !!x),
              },
            },
          });
          if (others >= max) return false;
          const song =
            same ??
            (await tx.weddingSong.create({
              data: {
                weddingId,
                title,
                artist,
                songKey: songKey(title, artist),
              },
              select: { id: true, artist: true },
            }));
          if (same && !same.artist && artist)
            await tx.weddingSong.update({
              where: { id: same.id },
              data: { artist, songKey: songKey(same.title, artist) },
            });
          await tx.weddingSongVote.upsert({
            where: { songId_groupId: { songId: song.id, groupId } },
            create: {
              songId: song.id,
              groupId,
              guestId,
              asked: true,
              note,
              live,
            },
            update: { guestId, asked: true, note },
          });
          if (replaces && replaces !== song.id)
            await this.remove(tx, replaces, groupId);
          return true;
        },
        // Tras la espera hay que leer lo último, no la foto del principio.
        { isolationLevel: 'ReadCommitted' },
      );
    try {
      return await run();
    } catch (e) {
      // Otro grupo la acaba de crear: ahora ya se encuentra.
      if (isUnique(e)) return run();
      throw e;
    }
  }

  async vote(
    songId: string,
    {
      groupId,
      guestId,
      live,
    }: Parameters<WeddingMusicRepositoryPort['vote']>[1],
    on: boolean,
  ): Promise<void> {
    if (on) {
      await this.prisma.weddingSongVote.createMany({
        data: [{ songId, groupId, guestId, live }],
        skipDuplicates: true,
      });
      return;
    }
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.weddingSongVote.deleteMany({
        where: { songId, groupId, asked: false },
      });
      if (count) await forgetIfUnwanted(tx, [songId]);
    });
  }

  async withdraw(songId: string, groupId: string): Promise<void> {
    await this.prisma.$transaction((tx) => this.remove(tx, songId, groupId));
  }

  async updateSong(
    weddingId: string,
    songId: string,
    data: Partial<
      Pick<Song, 'mustPlay' | 'acceptedAt' | 'removedAt' | 'playedAt'>
    >,
  ): Promise<boolean> {
    const { count } = await this.prisma.weddingSong.updateMany({
      where: { id: songId, weddingId },
      data,
    });
    return count > 0;
  }

  async acceptSongs(
    weddingId: string,
    songIds: string[],
    at: Date,
  ): Promise<number> {
    const { count } = await this.prisma.weddingSong.updateMany({
      where: {
        id: { in: songIds },
        weddingId,
        acceptedAt: null,
        removedAt: null,
      },
      data: { acceptedAt: at },
    });
    return count;
  }

  moments(weddingId: string): Promise<SavedMoment[]> {
    return this.prisma.weddingMusicMoment.findMany({
      where: { weddingId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        timelineItemId: true,
        song: true,
        tip: true,
        hidden: true,
      },
    });
  }

  async saveUsualMoment(
    weddingId: string,
    code: MomentCode,
    data: Partial<MomentData>,
  ): Promise<void> {
    await this.prisma.weddingMusicMoment.upsert({
      where: { weddingId_code: { weddingId, code } },
      create: { weddingId, code, ...data },
      update: data,
    });
  }

  async createMoment(weddingId: string, data: MomentData): Promise<void> {
    await this.prisma.weddingMusicMoment.create({
      data: { ...data, weddingId },
    });
  }

  async updateMoment(id: string, data: Partial<MomentData>): Promise<void> {
    await this.prisma.weddingMusicMoment.updateMany({ where: { id }, data });
  }

  async deleteMoment(id: string): Promise<void> {
    await this.prisma.weddingMusicMoment.deleteMany({ where: { id } });
  }

  async program(weddingId: string): Promise<MusicProgramItem[]> {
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
        visibleToCouple: true,
        supplier: {
          select: {
            id: true,
            name: true,
            category: { select: { code: true, name: true } },
          },
        },
      },
    });
    return rows.map(({ supplier, ...r }) => ({
      ...r,
      supplier: supplier && {
        id: supplier.id,
        name: supplier.name,
        isMusic: isMusicCategory(supplier.category),
      },
    }));
  }

  async playerLink(weddingId: string, supplierId: string): Promise<PlayerLink> {
    const [supplier, link] = await Promise.all([
      this.prisma.weddingSupplier.findUnique({
        where: { id: supplierId },
        select: { phone: true },
      }),
      this.prisma.weddingDayLink.findUnique({
        where: { weddingId_supplierId: { weddingId, supplierId } },
        select: { token: true, openedAt: true },
      }),
    ]);
    return {
      phone: supplier?.phone ?? null,
      token: link?.token ?? null,
      openedAt: link?.openedAt ?? null,
    };
  }

  private async remove(tx: Tx, songId: string, groupId: string): Promise<void> {
    await tx.weddingSongVote.deleteMany({ where: { songId, groupId } });
    await forgetIfUnwanted(tx, [songId]);
  }
}

/**
 * Borra las que ya no quiere nadie. Se quedan las que los novios han marcado o
 * quitado, para que no vuelvan a salir si alguien las pide otra vez.
 */
export async function forgetIfUnwanted(tx: Tx, ids: string[]): Promise<void> {
  await tx.weddingSong.deleteMany({
    where: {
      id: { in: ids },
      votes: { none: {} },
      mustPlay: false,
      removedAt: null,
      playedAt: null,
    },
  });
}

const isUnique = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
