import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma/prisma.service';
import { Prisma } from '../../../../generated/prisma/client';
import type {
  GuestAccount,
  Site,
  SitePatch,
  SitePhoto,
  WeddingSiteRepositoryPort,
} from '../../application/ports/wedding-site-repository.port';

const taken = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

const accountInclude = {
  guest: { select: { groupId: true } },
} satisfies Prisma.WeddingGuestAccountInclude;

type AccountRow = Prisma.WeddingGuestAccountGetPayload<{
  include: typeof accountInclude;
}>;

const toAccount = (r: AccountRow): GuestAccount => ({
  id: r.id,
  weddingId: r.weddingId,
  guestId: r.guestId,
  groupId: r.guest.groupId,
  email: r.email,
  passwordHash: r.passwordHash,
});

@Injectable()
export class PrismaWeddingSiteRepository implements WeddingSiteRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async ensure(weddingId: string, slugBase: string): Promise<Site> {
    // Dos personas a la vez: se queda el primero.
    await this.prisma.weddingSite.createMany({
      data: { weddingId },
      skipDuplicates: true,
    });
    for (let n = 1; ; n++) {
      const row = await this.prisma.weddingSite.findUniqueOrThrow({
        where: { weddingId },
        include: { wedding: { select: { publicSlug: true } } },
      });
      const { wedding, ...site } = row;
      if (wedding.publicSlug) return { ...site, slug: wedding.publicSlug };
      try {
        await this.prisma.wedding.updateMany({
          where: { id: weddingId, publicSlug: null },
          data: { publicSlug: n === 1 ? slugBase : `${slugBase}-${n}` },
        });
      } catch (e) {
        if (!taken(e)) throw e;
      }
    }
  }

  async findBySlug(slug: string): Promise<Site | null> {
    const row = await this.prisma.weddingSite.findFirst({
      where: { wedding: { publicSlug: slug, deletedAt: null } },
      include: { wedding: { select: { publicSlug: true } } },
    });
    if (!row) return null;
    const { wedding, ...site } = row;
    return { ...site, slug: wedding.publicSlug! };
  }

  async publishedCover(weddingId: string): Promise<string | null> {
    const row = await this.prisma.weddingSite.findFirst({
      where: { weddingId, publishedAt: { not: null } },
      select: { coverKey: true },
    });
    return row?.coverKey ?? null;
  }

  async update(weddingId: string, data: SitePatch): Promise<void> {
    await this.prisma.weddingSite.update({ where: { weddingId }, data });
  }

  async setSlug(weddingId: string, slug: string): Promise<boolean> {
    try {
      await this.prisma.wedding.update({
        where: { id: weddingId },
        data: { publicSlug: slug },
      });
      return true;
    } catch (e) {
      if (taken(e)) return false;
      throw e;
    }
  }

  // ── Fotos ──────────────────────────────────────────────────────────────

  async fileKeys(weddingId: string): Promise<string[]> {
    const [site, photos, gifts] = await Promise.all([
      this.prisma.weddingSite.findUnique({
        where: { weddingId },
        select: { coverKey: true },
      }),
      this.photos(weddingId),
      this.prisma.weddingGift.findMany({
        where: { weddingId, photoKey: { not: null } },
        select: { photoKey: true, thumbKey: true },
      }),
    ]);
    return [
      ...(site?.coverKey ? [site.coverKey] : []),
      ...photos.flatMap((p) => [p.storageKey, p.thumbKey]),
      ...gifts
        .flatMap((g) => [g.photoKey, g.thumbKey])
        .filter((k): k is string => k !== null),
    ];
  }

  photos(weddingId: string): Promise<SitePhoto[]> {
    return this.prisma.weddingSitePhoto.findMany({
      where: { weddingId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        storageKey: true,
        thumbKey: true,
        caption: true,
        width: true,
        height: true,
      },
    });
  }

  async addPhoto(weddingId: string, photo: SitePhoto): Promise<void> {
    const { _max } = await this.prisma.weddingSitePhoto.aggregate({
      where: { weddingId },
      _max: { sortOrder: true },
    });
    await this.prisma.weddingSitePhoto.create({
      data: { ...photo, weddingId, sortOrder: (_max.sortOrder ?? 0) + 1 },
    });
  }

  async updatePhoto(
    id: string,
    data: { caption: string | null },
  ): Promise<void> {
    await this.prisma.weddingSitePhoto.update({ where: { id }, data });
  }

  async movePhotoFirst(weddingId: string, id: string): Promise<void> {
    const { _min } = await this.prisma.weddingSitePhoto.aggregate({
      where: { weddingId },
      _min: { sortOrder: true },
    });
    await this.prisma.weddingSitePhoto.update({
      where: { id },
      data: { sortOrder: (_min.sortOrder ?? 0) - 1 },
    });
  }

  async deletePhoto(id: string): Promise<void> {
    await this.prisma.weddingSitePhoto.deleteMany({ where: { id } });
  }

  // ── Cuentas ────────────────────────────────────────────────────────────

  async createAccount(data: {
    weddingId: string;
    guestId: string;
    email: string;
    passwordHash: string;
  }): Promise<GuestAccount | null> {
    try {
      return toAccount(
        await this.prisma.weddingGuestAccount.create({
          data,
          include: accountInclude,
        }),
      );
    } catch (e) {
      if (taken(e)) return null;
      throw e;
    }
  }

  async accountByEmail(
    weddingId: string,
    email: string,
  ): Promise<GuestAccount | null> {
    const row = await this.prisma.weddingGuestAccount.findUnique({
      where: { weddingId_email: { weddingId, email } },
      include: accountInclude,
    });
    return row && toAccount(row);
  }

  async guestIdsWithAccount(weddingId: string): Promise<string[]> {
    const rows = await this.prisma.weddingGuestAccount.findMany({
      where: { weddingId },
      select: { guestId: true },
    });
    return rows.map((r) => r.guestId);
  }

  async deleteAccount(weddingId: string, guestId: string): Promise<boolean> {
    const { count } = await this.prisma.weddingGuestAccount.deleteMany({
      where: { weddingId, guestId },
    });
    return count > 0;
  }

  async setReset(
    accountId: string,
    tokenHash: string,
    until: Date,
  ): Promise<void> {
    await this.prisma.weddingGuestAccount.update({
      where: { id: accountId },
      data: { resetTokenHash: tokenHash, resetExpiresAt: until },
    });
  }

  async useReset(
    weddingId: string,
    tokenHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<GuestAccount | null> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.weddingGuestAccount.findFirst({
        where: {
          weddingId,
          resetTokenHash: tokenHash,
          resetExpiresAt: { gt: now },
        },
        include: accountInclude,
      });
      if (!row) return null;
      // Dos veces a la vez: solo vale la primera.
      const { count } = await tx.weddingGuestAccount.updateMany({
        where: { id: row.id, resetTokenHash: tokenHash },
        data: { passwordHash, resetTokenHash: null, resetExpiresAt: null },
      });
      if (!count) return null;
      await tx.weddingGuestSession.deleteMany({ where: { accountId: row.id } });
      return toAccount(row);
    });
  }

  async createSession(
    accountId: string,
    tokenHash: string,
    expiresAt: Date,
    now: Date,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.weddingGuestSession.deleteMany({
        where: { accountId, expiresAt: { lte: now } },
      }),
      this.prisma.weddingGuestSession.create({
        data: { accountId, tokenHash, expiresAt },
      }),
      this.prisma.weddingGuestAccount.update({
        where: { id: accountId },
        data: { lastLoginAt: now },
      }),
    ]);
  }

  async accountBySession(
    weddingId: string,
    tokenHash: string,
    now: Date,
  ): Promise<GuestAccount | null> {
    const row = await this.prisma.weddingGuestSession.findFirst({
      where: { tokenHash, expiresAt: { gt: now }, account: { weddingId } },
      select: { account: { include: accountInclude } },
    });
    return row && toAccount(row.account);
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.prisma.weddingGuestSession.deleteMany({ where: { tokenHash } });
  }
}
