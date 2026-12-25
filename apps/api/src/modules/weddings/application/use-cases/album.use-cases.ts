import { randomInt } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import type { CursorPage } from '../../../../shared/pagination/pagination.types';
import {
  WeddingAlbumPhotoNotFoundError,
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  albumChanges,
  albumToken,
  canSeeAlbum,
  canSeeAlbumPhotos,
  canUpload,
  nextStep,
  ownsAlbum,
  plannedDeletion,
  uploadsUntil,
  zipEntryName,
  zipParts,
  type AlbumPhotoStatus,
  type ZipPart,
} from '../../domain/services/album';
import {
  canSeeWedding,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import { zipStream, type ZipFile } from '../../domain/services/zip';
import { AlbumDownloadTokenService } from '../../infrastructure/http/album-download-token.service';
import {
  WEDDING_ALBUM_REPOSITORY,
  type Album,
  type AlbumPatch,
  type AlbumPhoto,
  type AlbumPhotoFilter,
  type AlbumSettings,
  type WeddingAlbumRepositoryPort,
} from '../ports/wedding-album-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { AlbumFiles, type AlbumQr } from './album-files';
import { coupleAppUrl } from './album.links';
import { HistoryUseCases } from './history.use-cases';
import { WeddingActorResolver } from './wedding-actor.resolver';

export const ALBUM_VIEWS = ['ALL', 'FAVORITES', 'HIDDEN', 'REVIEW'] as const;
export type AlbumViewKind = (typeof ALBUM_VIEWS)[number];

const FILTERS: Record<AlbumViewKind, AlbumPhotoFilter> = {
  ALL: { status: ['VISIBLE'] },
  FAVORITES: { status: ['VISIBLE'], favorite: true },
  HIDDEN: { status: ['HIDDEN'] },
  REVIEW: { status: ['PENDING', 'REPORTED'] },
};

/** Fotos que se van leyendo del almacenamiento mientras sale el ZIP. */
const ZIP_AHEAD = 4;

export interface AlbumOverview extends AlbumSettings {
  /** Son los novios: mandan en las fotos y en los ajustes. */
  isOwner: boolean;
  canSeePhotos: boolean;
  plannerAccessAt: Date | null;
  url: string;
  posterUrl: string;
  qr: AlbumQr;
  /** Ahora mismo se pueden subir. */
  isOpen: boolean;
  uploadsUntil: Date | null;
  deletesAt: Date | null;
  purgedAt: Date | null;
  photos: number;
  guests: number;
  favorites: number;
  hidden: number;
  review: number;
  bytes: number;
}

export interface AlbumPhotoView {
  id: string;
  guest: { id: string; name: string };
  at: Date;
  width: number;
  height: number;
  status: AlbumPhotoStatus;
  favorite: boolean;
  url: string;
  thumbUrl: string;
}

export interface AlbumDownloadView {
  title: string;
  photos: number;
  parts: ZipPart[];
}

export type AlbumSettingsInput = Partial<
  AlbumSettings & { plannerAccess: boolean }
>;

/** El álbum para los novios y, con su permiso, para la organización. */
@Injectable()
export class AlbumUseCases {
  private readonly logger = new Logger(AlbumUseCases.name);

  constructor(
    @Inject(WEDDING_ALBUM_REPOSITORY)
    private readonly albums: WeddingAlbumRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly files: AlbumFiles,
    private readonly downloads: AlbumDownloadTokenService,
    private readonly actors: WeddingActorResolver,
    private readonly history: HistoryUseCases,
    private readonly config: ConfigService,
  ) {}

  async view(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<AlbumOverview> {
    const { album, wedding } = await this.load(actor, weddingId);
    return this.build(actor, album, wedding, now);
  }

  async update(
    actor: WeddingActor,
    weddingId: string,
    input: AlbumSettingsInput,
    now = new Date(),
  ): Promise<AlbumOverview> {
    const { album, wedding } = await this.owned(actor, weddingId);
    const { plannerAccess, ...settings } = input;
    const patch: AlbumPatch = { ...settings };
    if (
      plannerAccess !== undefined &&
      plannerAccess !== !!album.plannerAccessAt
    )
      patch.plannerAccessAt = plannerAccess ? now : null;
    const updated = await this.albums.update(album.id, patch);
    await this.history.record(
      { actor },
      weddingId,
      albumChanges(album, updated),
      now,
    );
    return this.build(actor, updated, wedding, now);
  }

  /** Enlace y QR nuevos: los de antes dejan de valer al momento. */
  async changeLink(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<AlbumOverview> {
    const { album, wedding } = await this.owned(actor, weddingId);
    const updated = await this.albums.update(album.id, { token: newToken() });
    await this.history.record(
      { actor },
      weddingId,
      [{ section: 'ACCESS', action: 'cambió el enlace y el QR del álbum' }],
      now,
    );
    return this.build(actor, updated, wedding, now);
  }

  async photos(
    actor: WeddingActor,
    weddingId: string,
    query: {
      view: AlbumViewKind;
      guestId?: string;
      limit: number;
      cursor?: string;
    },
  ): Promise<CursorPage<AlbumPhotoView>> {
    const { album } = await this.withPhotos(actor, weddingId);
    if (query.view !== 'ALL' && !ownsAlbum(actor, weddingId))
      throw new WeddingForbiddenError('album.review');
    const { items, nextCursor } = await this.albums.photos(
      album.id,
      { ...FILTERS[query.view], guestId: query.guestId },
      query,
    );
    return {
      items: await Promise.all(
        items.map(async (p) => ({
          id: p.id,
          guest: p.guest,
          at: p.createdAt,
          width: p.width,
          height: p.height,
          status: p.status,
          favorite: p.favorite,
          ...(await this.files.urls(p)),
        })),
      ),
      nextCursor,
    };
  }

  async contributors(actor: WeddingActor, weddingId: string) {
    const { album } = await this.withPhotos(actor, weddingId);
    return this.albums.contributors(album.id);
  }

  async updatePhoto(
    actor: WeddingActor,
    weddingId: string,
    photoId: string,
    input: { favorite?: boolean; visible?: boolean },
  ): Promise<void> {
    const { album } = await this.owned(actor, weddingId);
    const photo = await this.photo(album, photoId);
    await this.albums.updatePhoto(photo.id, {
      ...(input.favorite === undefined ? {} : { favorite: input.favorite }),
      ...(input.visible === undefined
        ? {}
        : { status: input.visible ? 'VISIBLE' : 'HIDDEN' }),
    });
  }

  async deletePhoto(
    actor: WeddingActor,
    weddingId: string,
    photoId: string,
  ): Promise<void> {
    const { album } = await this.owned(actor, weddingId);
    const photo = await this.photo(album, photoId);
    await this.files.remove(photo);
    await this.albums.deletePhoto(photo.id);
  }

  async downloadPhoto(
    actor: WeddingActor,
    weddingId: string,
    photoId: string,
  ): Promise<{ data: Buffer; name: string }> {
    const { album } = await this.withPhotos(actor, weddingId);
    const photo = await this.photo(album, photoId);
    if (photo.status !== 'VISIBLE' && !ownsAlbum(actor, weddingId))
      throw new WeddingAlbumPhotoNotFoundError();
    return {
      data: await this.files.read(photo),
      name: `${photo.guest.name}.jpg`,
    };
  }

  // ── Descargar todas ───────────────────────────────────────────────────

  /** Manda a quien lo pide un email con el enlace para bajárselas. */
  async requestDownload(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<{ email: string; photos: number; url: string }> {
    const { album, wedding } = await this.withPhotos(actor, weddingId);
    const photos = await this.albums.countPhotos(album.id, FILTERS.ALL);
    if (!photos)
      throw new WeddingInvalidError('Todavía no hay fotos que descargar.');
    const user = await this.actors.findUser(actor.userId);
    if (!user) throw new WeddingForbiddenError('album.download');
    const url = this.files.publicUrl(
      'album-descarga',
      this.downloads.issue({ weddingId, userId: actor.userId }),
    );
    const count = photos === 1 ? 'la foto' : `las ${photos} fotos`;
    const intro = `Aquí tienes el enlace para descargar ${count} del álbum de ${wedding.title}. Vale una semana. No lo reenvíes: quien lo tenga puede bajárselas.`;
    await this.mailer.send({
      to: user.email,
      subject: `Las fotos del álbum: ${wedding.title}`,
      html: renderActionEmail({
        title: 'Vuestras fotos',
        intro,
        cta: 'Descargar las fotos',
        url,
      }),
      text: `${intro}\n${url}`,
    });
    await this.history.record({ actor }, weddingId, [
      {
        section: 'ACCESS',
        kind: 'DOWNLOAD',
        action: 'pidió descargar las fotos del álbum',
      },
    ]);
    return { email: user.email, photos, url };
  }

  async download(token: string): Promise<AlbumDownloadView> {
    const { album, wedding } = await this.fromDownloadToken(token);
    const order = await this.albums.visibleOrder(album.id);
    return {
      title: wedding.title,
      photos: order.length,
      parts: zipParts(order),
    };
  }

  /** Las fotos entre `from` y `to` (incluidas), según salen. */
  async zip(
    token: string,
    from: string,
    to: string,
  ): Promise<{ name: string; body: AsyncIterable<Buffer> }> {
    const { album, wedding } = await this.fromDownloadToken(token);
    const order = await this.albums.visibleOrder(album.id);
    const start = order.findIndex((p) => p.id === from);
    const end = order.findIndex((p) => p.id === to);
    if (start < 0 || end < start)
      throw new WeddingInvalidError(
        'El álbum ha cambiado. Vuelve a abrir el enlace del email.',
      );
    const ids = order.slice(start, end + 1).map((p) => p.id);
    return {
      name: `Álbum de ${wedding.title} ${start + 1}-${end + 1}.zip`,
      body: zipStream(this.zipFiles(album, ids, start + 1)),
    };
  }

  private async *zipFiles(
    album: Album,
    ids: string[],
    first: number,
  ): AsyncGenerator<ZipFile> {
    for (let i = 0; i < ids.length; i += ZIP_AHEAD) {
      const batch = ids.slice(i, i + ZIP_AHEAD);
      const rows = new Map(
        (await this.albums.photosByIds(album.id, batch)).map((p) => [p.id, p]),
      );
      const files = await Promise.all(
        batch.map((id, j) => this.zipFile(album, rows.get(id), first + i + j)),
      );
      for (const f of files) if (f) yield f;
    }
  }

  private async zipFile(
    album: Album,
    photo: AlbumPhoto | undefined,
    index: number,
  ): Promise<ZipFile | null> {
    // La han quitado mientras bajaba.
    if (photo?.status !== 'VISIBLE') return null;
    try {
      return {
        name: zipEntryName(index, photo.guest.name),
        at: photo.createdAt,
        data: await this.files.read(photo),
      };
    } catch (e) {
      if (!(await this.albums.findPhoto(album.id, photo.id))) return null;
      throw e;
    }
  }

  private async fromDownloadToken(token: string) {
    const { weddingId, userId } = this.downloads.verify(token);
    return this.withPhotos(await this.actors.resolve(userId), weddingId);
  }

  // ── Fin del álbum ─────────────────────────────────────────────────────

  /** Avisos de que se borra (un mes y una semana antes) y borrado. */
  async expire(now = new Date()): Promise<void> {
    // Cinco meses justos: el primer aviso sale a los cinco y pico.
    const since = new Date(now);
    since.setUTCDate(since.getUTCDate() - 145);
    for (const { weddingDate, ...album } of await this.albums.expiring(since)) {
      try {
        await this.expireOne(album, weddingDate, now);
      } catch (e) {
        this.logger.error(
          `No se pudo repasar el álbum de ${album.weddingId}: ${String(e)}`,
        );
      }
    }
  }

  private async expireOne(
    album: Album,
    weddingDate: Date | null,
    now: Date,
  ): Promise<void> {
    const step = nextStep(album, weddingDate, now);
    if (!step) return;
    if (step === 'RESET') {
      await this.albums.update(album.id, {
        monthNoticeAt: null,
        weekNoticeAt: null,
      });
      return;
    }
    if (step === 'PURGE') {
      await this.purge(album, now);
      return;
    }
    const notice = step === 'WEEK_NOTICE' ? 'weekNoticeAt' : 'monthNoticeAt';
    if (!(await this.albums.claimDeletionNotice(album.id, notice, now))) return;
    try {
      await this.warn({ ...album, [notice]: now }, weddingDate);
    } catch (e) {
      await this.albums.update(album.id, { [notice]: null });
      throw e;
    }
  }

  private async warn(album: Album, weddingDate: Date | null): Promise<void> {
    const wedding = await this.weddings.findById(album.weddingId);
    const photos = await this.albums.countPhotos(album.id, {});
    // Nada que perder: se borrará sin molestar.
    if (!wedding || !photos) return;
    const day = longDate.format(
      plannedDeletion(weddingDate, album.weekNoticeAt)!,
    );
    const intro = `El ${day} borraremos vuestro álbum con ${photos === 1 ? 'su foto' : `sus ${photos} fotos`}. Si queréis guardarlas, descargadlas antes desde la app: en el álbum, el botón de descargar todas.`;
    const url = coupleAppUrl(this.config, '/tabs/home/album');
    await Promise.all(
      wedding.couple.map((c) =>
        this.mailer.send({
          to: c.email,
          subject: `Vuestro álbum se borra el ${day}`,
          html: renderActionEmail({
            title: 'Descargad vuestras fotos',
            intro,
            cta: 'Ir al álbum',
            url,
          }),
          text: `${intro}\n${url}`,
        }),
      ),
    );
  }

  /** Primero los ficheros: si algo falla, se repite en el siguiente repaso. */
  private async purge(album: Album, now: Date): Promise<void> {
    for (;;) {
      const { items } = await this.albums.photos(album.id, {}, { limit: 50 });
      if (!items.length) break;
      for (const p of items) {
        await this.files.remove(p);
        await this.albums.deletePhoto(p.id);
      }
    }
    await this.albums.purge(album.id, now);
    this.logger.log(`Álbum de ${album.weddingId} borrado al cumplir su plazo.`);
  }

  // ── Helpers ───────────────────────────────────────────────────────────

  private async build(
    actor: WeddingActor,
    album: Album,
    wedding: WeddingDetail,
    now: Date,
  ): Promise<AlbumOverview> {
    const stats = await this.albums.stats(album.id);
    const url = this.files.publicUrl('album', album.token);
    return {
      isOwner: ownsAlbum(actor, wedding.id),
      canSeePhotos: canSeeAlbumPhotos(actor, album),
      plannerAccessAt: album.plannerAccessAt,
      acceptsPhotos: album.acceptsPhotos,
      reviewFirst: album.reviewFirst,
      guestsSeeAll: album.guestsSeeAll,
      url,
      posterUrl: this.files.publicUrl('album-cartel', album.token),
      qr: this.files.qr(url),
      isOpen: canUpload(album, wedding.date, now),
      uploadsUntil: uploadsUntil(wedding.date),
      deletesAt: plannedDeletion(wedding.date, album.weekNoticeAt),
      purgedAt: album.purgedAt,
      photos: stats.byStatus.VISIBLE,
      guests: stats.guests,
      favorites: stats.favorites,
      hidden: stats.byStatus.HIDDEN,
      review: stats.byStatus.PENDING + stats.byStatus.REPORTED,
      bytes: stats.bytes,
    };
  }

  private async photo(album: Album, id: string): Promise<AlbumPhoto> {
    const photo = await this.albums.findPhoto(album.id, id);
    if (!photo) throw new WeddingAlbumPhotoNotFoundError();
    return photo;
  }

  private async withPhotos(actor: WeddingActor, weddingId: string) {
    const loaded = await this.load(actor, weddingId);
    if (!canSeeAlbumPhotos(actor, loaded.album))
      throw new WeddingForbiddenError('album.photos');
    return loaded;
  }

  private async owned(actor: WeddingActor, weddingId: string) {
    const loaded = await this.load(actor, weddingId);
    if (!ownsAlbum(actor, weddingId))
      throw new WeddingForbiddenError('album.edit');
    return loaded;
  }

  private async load(actor: WeddingActor, weddingId: string) {
    const wedding = await this.weddings.findById(weddingId);
    if (
      !wedding ||
      !canSeeWedding(actor, {
        id: wedding.id,
        venueId: wedding.venue?.id ?? null,
      })
    )
      throw new WeddingNotFoundError(weddingId);
    if (!canSeeAlbum(actor, weddingId))
      throw new WeddingForbiddenError('album.read');
    const album =
      (await this.albums.find(weddingId)) ??
      (await this.albums.ensure(weddingId, newToken()));
    return { album, wedding };
  }
}

const newToken = () => albumToken((max) => randomInt(max));

const longDate = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
