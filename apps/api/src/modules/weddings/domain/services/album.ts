// Álbum de fotos de los invitados: quién puede qué, plazos y límites.

import type { ChangeEntry } from './history';
import { localDate } from './reminders';
import { plannerCan, type WeddingActor } from './wedding-actor';

export type AlbumPhotoStatus = 'VISIBLE' | 'PENDING' | 'REPORTED' | 'HIDDEN';

/** Días después de la boda en los que aún se pueden subir fotos. */
export const UPLOAD_DAYS = 30;
/** Meses que se guarda el álbum después de la boda. */
export const KEEP_MONTHS = 6;
const DAY_MS = 86_400_000;
const MONTH_NOTICE_DAYS = 30;
const WEEK_NOTICE_DAYS = 7;

/** Topes para que un enlace que se escapa no llene el almacenamiento. */
export const MAX_PHOTOS_PER_ALBUM = 6000;
export const MAX_PHOTOS_PER_GUEST = 400;
export const MAX_GUESTS_PER_ALBUM = 2000;
/** Para que nadie vacíe el álbum pidiendo quitar todas. */
export const MAX_REPORTS_PER_GUEST = 20;
/** El móvil la deja en 1 o 2 MB; esto es el tope que se acepta. */
export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
export const MAX_THUMB_BYTES = 400 * 1024;
export const MAX_PHOTO_SIDE = 4096;

/** Sin letras ni números que se confundan al copiarlo del cartel. */
const TOKEN_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

/** Token del enlace: 14 caracteres en tres bloques, casi 70 bits. */
export function albumToken(randomInt: (max: number) => number): string {
  const block = (n: number) =>
    Array.from(
      { length: n },
      () => TOKEN_ALPHABET[randomInt(TOKEN_ALPHABET.length)],
    ).join('');
  return [block(5), block(5), block(4)].join('-');
}

/** Último día para subir fotos (incluido), o `null` si la boda no tiene fecha. */
export function uploadsUntil(weddingDate: Date | null): Date | null {
  return weddingDate
    ? new Date(weddingDate.getTime() + UPLOAD_DAYS * DAY_MS)
    : null;
}

/** Seis meses justos después; si ese día no existe, el último del mes. */
export function deletionDate(weddingDate: Date | null): Date | null {
  if (!weddingDate) return null;
  const y = weddingDate.getUTCFullYear();
  const m = weddingDate.getUTCMonth() + KEEP_MONTHS;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(weddingDate.getUTCDate(), last)));
}

export function canUpload(
  album: { acceptsPhotos: boolean; purgedAt: Date | null },
  weddingDate: Date | null,
  now: Date,
): boolean {
  if (!album.acceptsPhotos || album.purgedAt) return false;
  const until = uploadsUntil(weddingDate);
  return !until || localDate(now) <= until.toISOString().slice(0, 10);
}

export type AlbumStep = 'RESET' | 'MONTH_NOTICE' | 'WEEK_NOTICE' | 'PURGE';

/**
 * Qué toca con un álbum según lo que falte para borrarlo. Nunca se borra sin
 * haber avisado una semana antes, aunque la fecha ya haya pasado.
 */
export function nextStep(
  album: {
    monthNoticeAt: Date | null;
    weekNoticeAt: Date | null;
    purgedAt: Date | null;
  },
  weddingDate: Date | null,
  now: Date,
): AlbumStep | null {
  const deletion = deletionDate(weddingDate);
  if (album.purgedAt) return null;
  const noticed = album.monthNoticeAt ?? album.weekNoticeAt;
  // Han cambiado la fecha de la boda: los avisos que salieron ya no valen.
  if (!deletion) return noticed ? 'RESET' : null;
  const left = (deletion.getTime() - now.getTime()) / DAY_MS;
  if (left > MONTH_NOTICE_DAYS + 1) return noticed ? 'RESET' : null;
  if (left > WEEK_NOTICE_DAYS + 1 && album.weekNoticeAt) return 'RESET';
  if (left > WEEK_NOTICE_DAYS)
    return !album.monthNoticeAt && left <= MONTH_NOTICE_DAYS
      ? 'MONTH_NOTICE'
      : null;
  if (!album.weekNoticeAt) return 'WEEK_NOTICE';
  const warned = (now.getTime() - album.weekNoticeAt.getTime()) / DAY_MS;
  return left <= 0 && warned >= WEEK_NOTICE_DAYS ? 'PURGE' : null;
}

/** Cuándo se borrará de verdad: como pronto, una semana después del aviso. */
export function plannedDeletion(
  weddingDate: Date | null,
  weekNoticeAt: Date | null,
): Date | null {
  const deletion = deletionDate(weddingDate);
  if (!deletion || !weekNoticeAt) return deletion;
  const earliest = new Date(weekNoticeAt.getTime() + WEEK_NOTICE_DAYS * DAY_MS);
  return earliest > deletion ? earliest : deletion;
}

/** Los novios mandan en su álbum. */
export function ownsAlbum(actor: WeddingActor, weddingId: string): boolean {
  return actor.coupleWeddingIds.includes(weddingId);
}

/** QR, enlace y estado: los novios y la organización; ni finca ni catering. */
export function canSeeAlbum(actor: WeddingActor, weddingId: string): boolean {
  return (
    ownsAlbum(actor, weddingId) ||
    plannerCan(actor, 'guests', 'READ', weddingId)
  );
}

/** Las fotos: los novios siempre; la organización, solo con su permiso. */
export function canSeeAlbumPhotos(
  actor: WeddingActor,
  album: { weddingId: string; plannerAccessAt: Date | null },
): boolean {
  return (
    ownsAlbum(actor, album.weddingId) ||
    (album.plannerAccessAt !== null && canSeeAlbum(actor, album.weddingId))
  );
}

/** "Teresa Lozano" → "012 Teresa Lozano.jpg", seguro para un ZIP. */
export function zipEntryName(index: number, guestName: string): string {
  const name = guestName
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '');
  return `${String(index).padStart(4, '0')} ${name || 'Invitado'}.jpg`;
}

/**
 * Lo que cabe en cada ZIP. La API corta las respuestas a los dos minutos: con
 * 100 MB llega una conexión de 7 Mb/s.
 */
export const ZIP_BYTES = 100 * 1024 * 1024;

export interface ZipPart {
  /** Posición de la primera foto, desde 1. */
  start: number;
  count: number;
  /** Primera y última: así, si se borra una foto, las demás no se mueven. */
  from: string;
  to: string;
}

/** Reparte las fotos, en su orden, en ZIPs que quepan en `maxBytes`. */
export function zipParts(
  photos: { id: string; sizeBytes: number }[],
  maxBytes = ZIP_BYTES,
): ZipPart[] {
  const parts: ZipPart[] = [];
  let bytes = 0;
  photos.forEach((p, i) => {
    const last = parts.at(-1);
    if (last && bytes + p.sizeBytes <= maxBytes) {
      last.count++;
      last.to = p.id;
      bytes += p.sizeBytes;
      return;
    }
    parts.push({ start: i + 1, count: 1, from: p.id, to: p.id });
    bytes = p.sizeBytes;
  });
  return parts;
}

interface AlbumRules {
  acceptsPhotos: boolean;
  reviewFirst: boolean;
  guestsSeeAll: boolean;
  plannerAccessAt: Date | null;
}

const yesNo = (v: boolean) => (v ? 'Sí' : 'No');

/** Qué se apunta en el historial de la boda al cambiar los ajustes. */
export function albumChanges(
  before: AlbumRules,
  after: AlbumRules,
): ChangeEntry[] {
  const settings: [keyof AlbumRules, string][] = [
    ['acceptsPhotos', 'si el álbum acepta fotos nuevas'],
    ['reviewFirst', 'si revisan las fotos del álbum antes de publicarlas'],
    ['guestsSeeAll', 'si los invitados ven todas las fotos del álbum'],
  ];
  const changes: ChangeEntry[] = settings
    .filter(([key]) => before[key] !== after[key])
    .map(([key, what]) => ({
      section: 'WEDDING',
      action: `cambió ${what}`,
      before: yesNo(!!before[key]),
      after: yesNo(!!after[key]),
    }));
  if (!before.plannerAccessAt !== !after.plannerAccessAt)
    changes.push({
      section: 'ACCESS',
      action: after.plannerAccessAt
        ? 'dejó que la organización vea las fotos del álbum'
        : 'quitó a la organización el permiso para ver las fotos del álbum',
    });
  return changes;
}
