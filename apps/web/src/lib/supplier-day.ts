// El día de la boda para un proveedor (`/supplier-day`). Sin login: el token
// del enlace lo identifica y viaja en una cabecera, nunca en la dirección.
import { getApiUrl } from './api';

export type DayState = 'PENDING' | 'LATE' | 'LIVE' | 'DONE';

export interface DjSong {
  id: string;
  title: string;
  artist: string | null;
  /** Cuántos grupos la quieren. */
  votes: number;
  by: string | null;
  mustPlay: boolean;
  notes: { who: string; text: string }[];
  played: boolean;
  /** Pedida en la fiesta, y cuándo. */
  liveAt: string | null;
}

export interface DjMusic {
  isDj: boolean;
  banned: string[];
  note: string | null;
  startsAt: string | null;
  relieves: string | null;
  moments: {
    name: string;
    at: string | null;
    song: string | null;
    tip: string | null;
  }[];
  /** `null` si no lleva la fiesta: las peticiones son del DJ. */
  songs: DjSong[] | null;
}

export interface SupplierDay {
  now: string;
  open: boolean;
  supplierName: string;
  arrivedAt: string | null;
  wedding: {
    title: string;
    date: string | null;
    venueName: string | null;
    venueCity: string | null;
  };
  items: {
    id: string;
    title: string;
    description: string | null;
    place: string | null;
    mine: boolean;
    state: DayState;
    plannedStartsAt: string;
    expectedStartsAt: string;
    expectedEndsAt: string | null;
  }[];
  /** `null` si no pone música. */
  music: DjMusic | null;
}

export interface Arrival {
  id: string;
  at: string;
}

export interface Played {
  songId: string;
  played: boolean;
}

/**
 * `#<token>`, y detrás `&musica` si se abre por la música o `&ver` si solo se
 * mira: no cuenta como que la ha abierto el proveedor.
 */
export function readLink(hash: string) {
  const [token = '', mode] = hash.slice(1).split('&');
  return { token, peek: mode === 'ver', music: !!mode };
}

/** Lo que se ha marcado aquí y aún no se ha enviado, sobre lo último visto. */
export function withPlayed(music: DjMusic, pending: Played[]): DjMusic {
  if (!music.songs || !pending.length) return music;
  const last = new Map(pending.map((p) => [p.songId, p.played]));
  const songs = music.songs.map((s) => ({
    ...s,
    played: last.get(s.id) ?? s.played,
  }));
  return {
    ...music,
    songs: songs.sort((a, b) => Number(a.played) - Number(b.played)),
  };
}

export class SupplierDayError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call(
  token: string,
  path = '',
  body?: Arrival | Played,
  peek = false,
): Promise<SupplierDay> {
  const res = await fetch(`${getApiUrl()}/supplier-day${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'X-Day-Token': token,
      ...(peek && { 'X-Day-Peek': '1' }),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let message = 'No se ha podido cargar. Inténtalo de nuevo.';
    try {
      const b = (await res.json()) as { message?: unknown };
      if (typeof b.message === 'string') message = b.message;
    } catch {
      // cuerpo vacío o no JSON: mensaje genérico
    }
    throw new SupplierDayError(res.status, message);
  }
  return res.json() as Promise<SupplierDay>;
}

export const fetchSupplierDay = (token: string, peek = false) =>
  call(token, '', undefined, peek);
export const sendArrival = (token: string, a: Arrival) =>
  call(token, '/arrived', a);
export const sendPlayed = (token: string, p: Played) =>
  call(token, '/played', p);
