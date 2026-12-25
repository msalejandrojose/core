import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import type { CursorPage } from '../../../../shared/pagination/pagination.types';
import {
  WeddingAlbumClosedError,
  WeddingAlbumFullError,
  WeddingAlbumGuestNotFoundError,
  WeddingAlbumNotFoundError,
  WeddingAlbumPhotoNotFoundError,
  WeddingInvalidError,
} from '../../domain/errors/wedding.errors';
import {
  canUpload,
  MAX_GUESTS_PER_ALBUM,
  MAX_PHOTO_BYTES,
  MAX_PHOTO_SIDE,
  MAX_PHOTOS_PER_ALBUM,
  MAX_PHOTOS_PER_GUEST,
  MAX_REPORTS_PER_GUEST,
  MAX_THUMB_BYTES,
  plannedDeletion,
  uploadsUntil,
} from '../../domain/services/album';
import { cleanJpeg } from '../../domain/services/jpeg';
import {
  WEDDING_ALBUM_REPOSITORY,
  type Album,
  type AlbumGuest,
  type AlbumPhoto,
  type WeddingAlbumRepositoryPort,
} from '../ports/wedding-album-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { AlbumFiles, albumKeyHash, type AlbumQr } from './album-files';
import { coupleAppUrl } from './album.links';

/** Entre dos emails a los novios por fotos que alguien pide quitar. */
const REVIEW_NOTICE_GAP_MS = 3600_000;
const COVER_PHOTOS = 6;

export interface GuestAlbumView {
  id: string;
  coupleNames: string;
  date: Date | null;
  canUpload: boolean;
  uploadsUntil: Date | null;
  deletesAt: Date | null;
  reviewFirst: boolean;
  guestsSeeAll: boolean;
  /** Fotos a la vista; si cada uno ve solo las suyas, 0. */
  photos: number;
  guests: number;
  /** Quién es, si su móvil ya entró. */
  me: { name: string; photos: number } | null;
  /** Miniaturas para la portada, mientras no se ha entrado. */
  cover: string[];
}

export interface GuestPhotoView {
  id: string;
  by: string;
  at: Date;
  width: number;
  height: number;
  url: string;
  thumbUrl: string;
  mine: boolean;
  /** Solo en las propias: esperando a los novios, u oculta. */
  state: 'PUBLISHED' | 'WAITING' | 'HIDDEN';
}

export interface AlbumPosterView {
  coupleNames: string;
  date: Date | null;
  /** El cartel no invita a mirar las de los demás si no se pueden ver. */
  guestsSeeAll: boolean;
  url: string;
  qr: AlbumQr;
}

export interface GuestUpload {
  clientId: string;
  photo: Buffer;
  thumb: Buffer;
}

/**
 * El álbum desde el QR, sin cuenta. El token del enlace dice de qué boda es y
 * la clave que guarda el móvil, quién es (solo ha dado su nombre).
 */
@Injectable()
export class GuestAlbumUseCases {
  private readonly logger = new Logger(GuestAlbumUseCases.name);

  constructor(
    @Inject(WEDDING_ALBUM_REPOSITORY)
    private readonly albums: WeddingAlbumRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly files: AlbumFiles,
    private readonly config: ConfigService,
  ) {}

  async view(
    token: string,
    key: string,
    now = new Date(),
  ): Promise<GuestAlbumView> {
    const { album, wedding } = await this.load(token);
    const guest = await this.guestOf(album, key);
    const [stats, mine, cover] = await Promise.all([
      album.guestsSeeAll ? this.albums.stats(album.id) : null,
      guest ? this.albums.countPhotos(album.id, { guestId: guest.id }) : 0,
      album.guestsSeeAll && !guest ? this.cover(album) : [],
    ]);
    return {
      id: album.id,
      coupleNames: namesOf(wedding),
      date: wedding.date,
      canUpload: canUpload(album, wedding.date, now),
      uploadsUntil: uploadsUntil(wedding.date),
      deletesAt: plannedDeletion(wedding.date, album.weekNoticeAt),
      reviewFirst: album.reviewFirst,
      guestsSeeAll: album.guestsSeeAll,
      photos: stats?.byStatus.VISIBLE ?? 0,
      guests: stats?.guests ?? 0,
      me: guest ? { name: guest.name, photos: mine } : null,
      cover,
    };
  }

  async poster(token: string): Promise<AlbumPosterView> {
    const { album, wedding } = await this.load(token);
    const url = this.files.publicUrl('album', album.token);
    return {
      coupleNames: namesOf(wedding),
      date: wedding.date,
      guestsSeeAll: album.guestsSeeAll,
      url,
      qr: this.files.qr(url),
    };
  }

  /** Entrar con un nombre; si el móvil ya entró, lo cambia. */
  async enter(
    token: string,
    key: string,
    rawName: string,
  ): Promise<{ key: string; name: string }> {
    const { album } = await this.load(token);
    const name = rawName.replace(/\s+/g, ' ').trim();
    if (!name) throw new WeddingInvalidError('Escribe tu nombre para entrar.');
    const known = await this.guestOf(album, key);
    if (known) {
      if (known.name !== name) await this.albums.renameGuest(known.id, name);
      return { key, name };
    }
    if ((await this.albums.countGuests(album.id)) >= MAX_GUESTS_PER_ALBUM)
      throw new WeddingAlbumFullError(
        'No cabe más gente en este álbum. Avisa a los novios.',
      );
    const created = randomBytes(24).toString('base64url');
    await this.albums.createGuest(album.id, name, albumKeyHash(created));
    return { key: created, name };
  }

  async photos(
    token: string,
    key: string,
    view: 'ALL' | 'MINE',
    page: { limit: number; cursor?: string },
  ): Promise<CursorPage<GuestPhotoView>> {
    const { album, guest } = await this.inside(token, key);
    const { items, nextCursor } = await this.albums.photos(
      album.id,
      view === 'MINE' || !album.guestsSeeAll
        ? { guestId: guest.id }
        : { status: ['VISIBLE'] },
      page,
    );
    return {
      items: await Promise.all(items.map((p) => this.present(p, guest))),
      nextCursor,
    };
  }

  async upload(
    token: string,
    key: string,
    input: GuestUpload,
    now = new Date(),
  ): Promise<GuestPhotoView> {
    const { album, wedding, guest } = await this.inside(token, key);
    // Antes que nada: puede ser la misma foto, si no llegó la respuesta.
    const before = await this.albums.findUploaded(guest.id, input.clientId);
    if (before) return this.present(before, guest);
    if (!canUpload(album, wedding.date, now))
      throw new WeddingAlbumClosedError();

    if (
      input.photo.length > MAX_PHOTO_BYTES ||
      input.thumb.length > MAX_THUMB_BYTES
    )
      throw new WeddingInvalidError('Esa foto pesa demasiado.');
    const photo = cleanJpeg(input.photo);
    const thumb = cleanJpeg(input.thumb);
    if (!photo || !thumb)
      throw new WeddingInvalidError('Ese archivo no es una foto.');
    if (
      Math.max(photo.width, photo.height) > MAX_PHOTO_SIDE ||
      Math.max(thumb.width, thumb.height) > MAX_PHOTO_SIDE / 4
    )
      throw new WeddingInvalidError('Esa foto es demasiado grande.');

    const [total, own] = await Promise.all([
      this.albums.countPhotos(album.id, {}),
      this.albums.countPhotos(album.id, { guestId: guest.id }),
    ]);
    if (own >= MAX_PHOTOS_PER_GUEST)
      throw new WeddingAlbumFullError(
        `Ya has subido ${MAX_PHOTOS_PER_GUEST} fotos, el máximo por persona.`,
      );
    if (total >= MAX_PHOTOS_PER_ALBUM)
      throw new WeddingAlbumFullError('El álbum está lleno. ¡Gracias!');

    const saved = await this.files.save(album.id, photo.data, thumb.data);
    let created: AlbumPhoto | null;
    try {
      created = await this.albums.createPhoto({
        ...saved,
        albumId: album.id,
        guestId: guest.id,
        clientId: input.clientId,
        sizeBytes: photo.data.length + thumb.data.length,
        width: photo.width,
        height: photo.height,
        status: album.reviewFirst ? 'PENDING' : 'VISIBLE',
      });
    } catch (e) {
      await this.files.remove(saved).catch(() => undefined);
      throw e;
    }
    if (created) return this.present(created, guest);
    // El mismo envío, dos veces a la vez: se queda el primero.
    await this.files.remove(saved);
    const first = await this.albums.findUploaded(guest.id, input.clientId);
    if (!first) throw new WeddingAlbumPhotoNotFoundError();
    return this.present(first, guest);
  }

  async download(
    token: string,
    key: string,
    photoId: string,
  ): Promise<{ data: Buffer; name: string }> {
    const { album, guest } = await this.inside(token, key);
    const photo = await this.visiblePhoto(album, guest, photoId);
    return {
      data: await this.files.read(photo),
      name: `${photo.guest.name}.jpg`,
    };
  }

  /** Solo las suyas, y de verdad: también el fichero. */
  async remove(token: string, key: string, photoId: string): Promise<void> {
    const { album, guest } = await this.inside(token, key);
    const photo = await this.albums.findPhoto(album.id, photoId);
    if (!photo || photo.guest.id !== guest.id)
      throw new WeddingAlbumPhotoNotFoundError();
    await this.files.remove(photo);
    await this.albums.deletePhoto(photo.id);
  }

  /** Se oculta ya para todos. Quién lo ha pedido no se dice nunca. */
  async requestRemoval(
    token: string,
    key: string,
    photoId: string,
    now = new Date(),
  ): Promise<void> {
    const { album, wedding, guest } = await this.inside(token, key);
    const photo = await this.visiblePhoto(album, guest, photoId);
    if (photo.guest.id === guest.id)
      throw new WeddingInvalidError('Es tuya: puedes borrarla.');
    if (photo.reportedById === guest.id)
      throw new WeddingInvalidError(
        'Los novios ya han visto lo que pediste y han dejado la foto. Habla con ellos.',
      );
    const asked = await this.albums.countPhotos(album.id, {
      reportedById: guest.id,
    });
    if (asked >= MAX_REPORTS_PER_GUEST)
      throw new WeddingInvalidError(
        'Ya has pedido quitar muchas fotos. Habla con los novios para las demás.',
      );
    await this.albums.updatePhoto(photo.id, {
      status: 'REPORTED',
      reportedById: guest.id,
    });
    await this.notifyCouple(album, wedding, now);
  }

  // ── Helpers ───────────────────────────────────────────────────────────

  private async cover(album: Album): Promise<string[]> {
    const { items } = await this.albums.photos(
      album.id,
      { status: ['VISIBLE'] },
      { limit: COVER_PHOTOS },
    );
    return Promise.all(
      items.map(async (p) => (await this.files.urls(p)).thumbUrl),
    );
  }

  /** Un fallo del correo no deshace nada: la foto ya está oculta. */
  private async notifyCouple(
    album: Album,
    wedding: WeddingDetail,
    now: Date,
  ): Promise<void> {
    try {
      const claimed = await this.albums.claimReviewNotice(
        album.id,
        new Date(now.getTime() - REVIEW_NOTICE_GAP_MS),
        now,
      );
      if (!claimed) return;
      const intro =
        'Un invitado ha pedido quitar una foto de vuestro álbum. Ya está oculta para todos: entrad para borrarla o volver a mostrarla.';
      const url = coupleAppUrl(this.config, '/tabs/home/album');
      await Promise.all(
        wedding.couple.map((c) =>
          this.mailer.send({
            to: c.email,
            subject: 'Tenéis una foto del álbum por revisar',
            html: renderActionEmail({
              title: 'Una foto por revisar',
              intro,
              cta: 'Ver la foto',
              url,
            }),
            text: `${intro}\n${url}`,
          }),
        ),
      );
    } catch (e) {
      this.logger.error(
        `No se pudo avisar de una foto por revisar (${album.weddingId}): ${String(e)}`,
      );
    }
  }

  private async present(
    p: AlbumPhoto,
    guest: AlbumGuest,
  ): Promise<GuestPhotoView> {
    return {
      id: p.id,
      by: p.guest.name,
      at: p.createdAt,
      width: p.width,
      height: p.height,
      ...(await this.files.urls(p)),
      mine: p.guest.id === guest.id,
      state:
        p.status === 'VISIBLE'
          ? 'PUBLISHED'
          : p.status === 'PENDING'
            ? 'WAITING'
            : 'HIDDEN',
    };
  }

  /** La que tiene delante: las suyas, y las demás si están a la vista. */
  private async visiblePhoto(
    album: Album,
    guest: AlbumGuest,
    photoId: string,
  ): Promise<AlbumPhoto> {
    const p = await this.albums.findPhoto(album.id, photoId);
    const ok =
      p &&
      (p.guest.id === guest.id ||
        (album.guestsSeeAll && p.status === 'VISIBLE'));
    if (!ok) throw new WeddingAlbumPhotoNotFoundError();
    return p;
  }

  private async guestOf(album: Album, key: string): Promise<AlbumGuest | null> {
    return key ? this.albums.findGuest(album.id, albumKeyHash(key)) : null;
  }

  private async inside(token: string, key: string) {
    const loaded = await this.load(token);
    const guest = await this.guestOf(loaded.album, key);
    if (!guest) throw new WeddingAlbumGuestNotFoundError();
    return { ...loaded, guest };
  }

  private async load(raw: string) {
    // Del cartel se puede copiar a mano: mayúsculas y espacios dan igual.
    const token = raw.trim().toLowerCase();
    const album = token ? await this.albums.findByToken(token) : null;
    if (!album || album.purgedAt) throw new WeddingAlbumNotFoundError();
    const wedding = await this.weddings.findById(album.weddingId);
    if (!wedding || wedding.status === 'CANCELLED')
      throw new WeddingAlbumNotFoundError();
    return { album, wedding };
  }
}

const namesOf = (w: { partnerAName: string; partnerBName: string }) =>
  `${w.partnerAName} y ${w.partnerBName}`;
