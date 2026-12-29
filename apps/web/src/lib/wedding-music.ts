// Las canciones que piden los invitados para la fiesta, en la web de la boda y al
// confirmar.
import type { SiteStyle } from './wedding-site';

/** Canciones que puede pedir cada grupo; sumarse a otras no cuenta. */
export const MAX_SONGS = 3;

export interface OwnSong {
  id: string;
  title: string;
  artist: string | null;
  note: string | null;
}

export interface OthersSong {
  id: string;
  title: string;
  artist: string | null;
  votes: number;
  joined: boolean;
}

/** Lo que cabe en la página de la invitación. */
export interface RsvpMusic {
  until: string | null;
  left: number;
  own: OwnSong[];
}

export interface GuestMusic extends RsvpMusic {
  isPreview: boolean;
  style: SiteStyle;
  partners: string[];
  solo: boolean;
  /** `PARTY`: es el día de la boda y le llegan al DJ al momento. */
  state: 'OFF' | 'OPEN' | 'PARTY' | 'CLOSED';
  isComing: boolean;
  /** `null` si los novios no enseñan las de los demás. */
  songs: OthersSong[] | null;
}

export interface AskSong {
  title: string;
  artist: string | null;
  note: string | null;
  /** La cambian por esta. */
  replaces?: string | null;
}

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Las que ya están pedidas y se parecen a lo que se va escribiendo. */
export function matching(
  songs: OthersSong[],
  title: string,
  max = 2,
): OthersSong[] {
  const q = plain(title);
  if (q.length < 3) return [];
  return songs
    .filter((s) => plain(`${s.title} ${s.artist ?? ''}`).includes(q))
    .slice(0, max);
}

const longDay = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
/** `2026-12-08` → «martes 8 de diciembre». */
export const untilDay = (date: string) =>
  longDay.format(new Date(`${date}T00:00:00Z`)).replace(',', '');

const NUMBERS = ['cero', 'una', 'dos', 'tres'];
/** «Os quedan dos», para pedir. */
export function leftText(left: number, solo: boolean): string {
  const who = solo ? 'Te' : 'Os';
  return left === 1
    ? `${who} queda una`
    : `${who} quedan ${NUMBERS[left] ?? left}`;
}
export const numberText = (n: number) => NUMBERS[n] ?? String(n);
