import type { SiteAccess, SiteStyle } from '../../domain/services/site';

export const WEDDING_SITE_REPOSITORY = Symbol('WEDDING_SITE_REPOSITORY');

export interface SiteSettings {
  access: SiteAccess;
  style: SiteStyle;
  venueText: string | null;
  showSchedule: boolean;
  showVenue: boolean;
  showDishes: boolean;
  showPhotos: boolean;
  showInfo: boolean;
  guestsPickMenu: boolean;
  menuDeadline: Date | null;
}

export interface Site extends SiteSettings {
  weddingId: string;
  slug: string;
  publishedAt: Date | null;
  coverKey: string | null;
}

export type SitePatch = Partial<
  SiteSettings & Pick<Site, 'publishedAt' | 'coverKey'>
>;

export interface SitePhoto {
  id: string;
  storageKey: string;
  thumbKey: string;
  caption: string | null;
  width: number;
  height: number;
}

export interface GuestAccount {
  id: string;
  weddingId: string;
  guestId: string;
  groupId: string;
  email: string;
  passwordHash: string;
}

export interface WeddingSiteRepositoryPort {
  /** La web de la boda; la crea si no existe, con la primera dirección libre. */
  ensure(weddingId: string, slugBase: string): Promise<Site>;
  findBySlug(slug: string): Promise<Site | null>;
  update(weddingId: string, data: SitePatch): Promise<void>;
  /** `false` si ya la usa otra boda. */
  setSlug(weddingId: string, slug: string): Promise<boolean>;

  /** Todo lo que la web tiene en el almacenamiento: portada, fotos y regalos. */
  fileKeys(weddingId: string): Promise<string[]>;
  photos(weddingId: string): Promise<SitePhoto[]>;
  /** Al final de la galería. */
  addPhoto(weddingId: string, photo: SitePhoto): Promise<void>;
  updatePhoto(id: string, data: { caption: string | null }): Promise<void>;
  /** Foto de portada, si la web está publicada. */
  publishedCover(weddingId: string): Promise<string | null>;
  /** La primera es la que sale en grande. */
  movePhotoFirst(weddingId: string, id: string): Promise<void>;
  deletePhoto(id: string): Promise<void>;

  /** `null` si esa persona o ese email ya tienen cuenta en la boda. */
  createAccount(data: {
    weddingId: string;
    guestId: string;
    email: string;
    passwordHash: string;
  }): Promise<GuestAccount | null>;
  accountByEmail(
    weddingId: string,
    email: string,
  ): Promise<GuestAccount | null>;
  /** Quién tiene ya cuenta en la boda. */
  guestIdsWithAccount(weddingId: string): Promise<string[]>;
  /** `false` si no tenía. */
  deleteAccount(weddingId: string, guestId: string): Promise<boolean>;
  setReset(accountId: string, tokenHash: string, until: Date): Promise<void>;
  /**
   * Cambia la contraseña con el enlace del email, que deja de valer, y cierra
   * las sesiones abiertas. `null` si el enlace no vale.
   */
  useReset(
    weddingId: string,
    tokenHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<GuestAccount | null>;

  createSession(
    accountId: string,
    tokenHash: string,
    expiresAt: Date,
    now: Date,
  ): Promise<void>;
  accountBySession(
    weddingId: string,
    tokenHash: string,
    now: Date,
  ): Promise<GuestAccount | null>;
  deleteSession(tokenHash: string): Promise<void>;
}
