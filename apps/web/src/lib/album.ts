// Álbum de fotos de una boda (`/guest-album`). Sin cuenta: el token del enlace
// dice qué álbum es y la clave de este móvil, quién sube. Los dos viajan en
// cabeceras, nunca en la dirección.
import { getApiUrl } from './api';

export interface AlbumInfo {
  id: string;
  coupleNames: string;
  date: string | null;
  canUpload: boolean;
  uploadsUntil: string | null;
  deletesAt: string | null;
  reviewFirst: boolean;
  guestsSeeAll: boolean;
  photos: number;
  guests: number;
  me: { name: string; photos: number } | null;
  cover: string[];
}

export interface AlbumPhoto {
  id: string;
  by: string;
  at: string;
  width: number;
  height: number;
  url: string;
  thumbUrl: string;
  mine: boolean;
  state: 'PUBLISHED' | 'WAITING' | 'HIDDEN';
}

export interface AlbumPage {
  data: AlbumPhoto[];
  meta: { nextCursor: string | null };
}

export interface AlbumQr {
  size: number;
  path: string;
}

export interface AlbumPoster {
  coupleNames: string;
  date: string | null;
  guestsSeeAll: boolean;
  url: string;
  qr: AlbumQr;
}

export interface AlbumDownload {
  title: string;
  photos: number;
  parts: { start: number; count: number; from: string; to: string }[];
}

export type AlbumTab = 'ALL' | 'MINE';

export class AlbumError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }

  /** No es culpa de lo que se manda: se puede volver a intentar. */
  get retry(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

export const NO_NETWORK = 'No hay conexión. Inténtalo otra vez.';

/** En local la API da rutas suyas; en producción, direcciones completas. */
export const fileUrl = (url: string) =>
  url.startsWith('/') ? `${getApiUrl()}${url}` : url;

async function request(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${getApiUrl()}${path}`, init);
  } catch {
    throw new AlbumError(0, NO_NETWORK);
  }
  if (res.ok) return res;
  let message = 'Algo ha fallado. Inténtalo otra vez.';
  try {
    const b = (await res.json()) as { message?: unknown };
    if (typeof b.message === 'string') message = b.message;
  } catch {
    // cuerpo vacío o no JSON: mensaje genérico
  }
  throw new AlbumError(res.status, message);
}

export function albumApi(token: string, key: string) {
  const headers = {
    'X-Album-Token': token,
    ...(key ? { 'X-Album-Key': key } : {}),
  };
  const call = (path = '', init: RequestInit = {}) =>
    request(`/guest-album${path}`, {
      ...init,
      headers: { ...headers, ...init.headers },
    });
  const json = async <T>(res: Promise<Response>) =>
    (await (await res).json()) as T;
  return {
    info: () => json<AlbumInfo>(call()),
    poster: () => json<AlbumPoster>(call('/poster')),
    enter: (name: string) =>
      json<{ key: string; name: string }>(
        call('/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        }),
      ),
    photos: (view: AlbumTab, cursor?: string) => {
      const q = new URLSearchParams({ view, limit: '60' });
      if (cursor) q.set('cursor', cursor);
      return json<AlbumPage>(call(`/photos?${q}`));
    },
    upload: (p: { id: string; photo: Blob; thumb: Blob }) => {
      const body = new FormData();
      body.set('clientId', p.id);
      body.set('photo', p.photo, 'foto.jpg');
      body.set('thumb', p.thumb, 'mini.jpg');
      return json<AlbumPhoto>(call('/photos', { method: 'POST', body }));
    },
    file: async (id: string) => (await call(`/photos/${id}/file`)).blob(),
    remove: (id: string) => call(`/photos/${id}`, { method: 'DELETE' }),
    requestRemoval: (id: string) =>
      call(`/photos/${id}/removal-request`, { method: 'POST' }),
  };
}

export type AlbumApi = ReturnType<typeof albumApi>;

export async function fetchDownload(token: string): Promise<AlbumDownload> {
  const q = new URLSearchParams({ token });
  return (await (
    await request(`/album-download?${q}`)
  ).json()) as AlbumDownload;
}

export function zipUrl(token: string, part: { from: string; to: string }) {
  const q = new URLSearchParams({ token, from: part.from, to: part.to });
  return `${getApiUrl()}/album-download/zip?${q}`;
}

// ── Lo que recuerda este móvil ───────────────────────────────────────────

/**
 * La clave se guarda por álbum y no por enlace: si los novios cambian el QR,
 * las fotos de cada uno siguen siendo suyas.
 */
const keyName = (albumId: string) => `unaly:album:${albumId}`;
const idName = (token: string) => `unaly:album-enlace:${token}`;

const read = (name: string) => {
  try {
    return localStorage.getItem(name) ?? '';
  } catch {
    return '';
  }
};

export function savedKey(token: string, albumId?: string): string {
  const id = albumId ?? read(idName(token));
  return id ? read(keyName(id)) : '';
}

export function saveKey(token: string, albumId: string, key: string) {
  try {
    localStorage.setItem(idName(token), albumId);
    localStorage.setItem(keyName(albumId), key);
  } catch {
    // Modo privado: vale mientras la página esté abierta.
  }
}

// ── Textos ───────────────────────────────────────────────────────────────

export const word = (n: number) => `${n} ${n === 1 ? 'foto' : 'fotos'}`;

const longDay = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
export const dayText = (iso: string) => longDay.format(new Date(iso));

/** "Hoy, 20:41" o "12 de diciembre, 20:41". */
export function whenText(iso: string, now = new Date()): string {
  const at = new Date(iso);
  const hour = at.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const day =
    at.toDateString() === now.toDateString()
      ? 'Hoy'
      : at.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
  return `${day}, ${hour}`;
}
