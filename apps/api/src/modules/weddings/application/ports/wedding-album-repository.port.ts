import type { CursorPage } from '../../../../shared/pagination/pagination.types';
import type { AlbumPhotoStatus } from '../../domain/services/album';

export const WEDDING_ALBUM_REPOSITORY = Symbol('WEDDING_ALBUM_REPOSITORY');

export interface AlbumSettings {
  acceptsPhotos: boolean;
  reviewFirst: boolean;
  guestsSeeAll: boolean;
}

export interface Album extends AlbumSettings {
  id: string;
  weddingId: string;
  token: string;
  plannerAccessAt: Date | null;
  reviewNoticeAt: Date | null;
  monthNoticeAt: Date | null;
  weekNoticeAt: Date | null;
  purgedAt: Date | null;
}

export type AlbumPatch = Partial<
  AlbumSettings &
    Pick<Album, 'token' | 'plannerAccessAt' | 'monthNoticeAt' | 'weekNoticeAt'>
>;

export interface AlbumGuest {
  id: string;
  albumId: string;
  name: string;
}

export interface AlbumPhoto {
  id: string;
  albumId: string;
  guest: { id: string; name: string };
  storageKey: string;
  thumbKey: string;
  sizeBytes: number;
  width: number;
  height: number;
  status: AlbumPhotoStatus;
  favorite: boolean;
  reportedById: string | null;
  createdAt: Date;
}

export interface NewAlbumPhoto {
  id: string;
  albumId: string;
  guestId: string;
  clientId: string;
  storageKey: string;
  thumbKey: string;
  sizeBytes: number;
  width: number;
  height: number;
  status: AlbumPhotoStatus;
}

export interface AlbumPhotoFilter {
  status?: AlbumPhotoStatus[];
  favorite?: boolean;
  guestId?: string;
  reportedById?: string;
}

export interface AlbumStats {
  byStatus: Record<AlbumPhotoStatus, number>;
  /** De las que ven los invitados. */
  favorites: number;
  /** Invitados con alguna foto a la vista. */
  guests: number;
  bytes: number;
}

export interface WeddingAlbumRepositoryPort {
  find(weddingId: string): Promise<Album | null>;
  findByToken(token: string): Promise<Album | null>;
  /** El de la boda; si no tiene, lo crea con ese enlace. */
  ensure(weddingId: string, token: string): Promise<Album>;
  update(albumId: string, data: AlbumPatch): Promise<Album>;

  findGuest(albumId: string, keyHash: string): Promise<AlbumGuest | null>;
  createGuest(
    albumId: string,
    name: string,
    keyHash: string,
  ): Promise<AlbumGuest>;
  renameGuest(id: string, name: string): Promise<void>;
  countGuests(albumId: string): Promise<number>;
  /** Quien tiene alguna foto a la vista, por nombre. */
  contributors(
    albumId: string,
  ): Promise<{ id: string; name: string; photos: number }[]>;

  findPhoto(albumId: string, id: string): Promise<AlbumPhoto | null>;
  /** La que ya subió con ese identificador del móvil. */
  findUploaded(guestId: string, clientId: string): Promise<AlbumPhoto | null>;
  /** `null` si justo antes ha entrado la misma (`guestId` + `clientId`). */
  createPhoto(data: NewAlbumPhoto): Promise<AlbumPhoto | null>;
  updatePhoto(
    id: string,
    data: {
      status?: AlbumPhotoStatus;
      favorite?: boolean;
      reportedById?: string;
    },
  ): Promise<void>;
  deletePhoto(id: string): Promise<void>;
  /** De la más nueva a la más antigua. */
  photos(
    albumId: string,
    filter: AlbumPhotoFilter,
    page: { limit: number; cursor?: string },
  ): Promise<CursorPage<AlbumPhoto>>;
  /** Las que se ven, de la más antigua a la más nueva, para el ZIP. */
  visibleOrder(albumId: string): Promise<{ id: string; sizeBytes: number }[]>;
  photosByIds(albumId: string, ids: string[]): Promise<AlbumPhoto[]>;
  countPhotos(albumId: string, filter: AlbumPhotoFilter): Promise<number>;
  stats(albumId: string): Promise<AlbumStats>;

  /** Se queda con el aviso si nadie lo ha mandado desde `before`. */
  claimReviewNotice(albumId: string, before: Date, at: Date): Promise<boolean>;
  /** Se queda con un aviso de borrado que aún no ha salido. */
  claimDeletionNotice(
    albumId: string,
    notice: 'monthNoticeAt' | 'weekNoticeAt',
    at: Date,
  ): Promise<boolean>;
  /** Sin borrar, con avisos mandados o la boda antes de esa fecha. */
  expiring(
    weddingBefore: Date,
  ): Promise<(Album & { weddingDate: Date | null })[]>;
  /** Borra fotos e invitados; el álbum queda como borrado. */
  purge(albumId: string, at: Date): Promise<void>;
}
