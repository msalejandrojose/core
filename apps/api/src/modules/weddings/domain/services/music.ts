// La música de la boda: qué piden los invitados, hasta cuándo, qué suena en
// cada momento y qué le llega a cada músico. Reglas puras, sin Nest ni Prisma.

import { expectedEnd, expectedStart, type DayTimes } from './day';
import { joinNames } from './notices';
import { addDays, localDate } from './reminders';
import { plannerCan, type WeddingActor } from './wedding-actor';

/** Canciones que puede pedir cada grupo. Sumarse a las de otros no cuenta. */
export const MAX_SONGS = 3;
export const MAX_BANNED = 40;
export const MAX_MOMENTS = 20;
export const DEADLINE_DAYS = [14, 7, 4, 2, 1] as const;

/** Los novios lo deciden todo. */
export const canManageMusic = (actor: WeddingActor, weddingId: string) =>
  actor.coupleWeddingIds.includes(weddingId);

/** La organización solo lo ve. Con nombres de invitados: ni finca ni catering. */
export const canSeeMusic = (actor: WeddingActor, weddingId: string) =>
  plannerCan(actor, 'guests', 'READ', weddingId);

// ── Cada canción ─────────────────────────────────────────────────────────

/** Sin acentos, mayúsculas ni signos. */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export const songKey = (title: string, artist: string | null) =>
  `${plain(title)}|${plain(artist ?? '')}`.slice(0, 255);

/**
 * La misma canción, si ya la han pedido: con el mismo artista o, si uno de los
 * dos no lo sabía, con el mismo título.
 */
export function sameSong<T extends { title: string; artist: string | null }>(
  songs: T[],
  title: string,
  artist: string | null,
): T | undefined {
  const same = songs.filter((s) => plain(s.title) === plain(title));
  const by = plain(artist ?? '');
  return (
    same.find((s) => plain(s.artist ?? '') === by) ??
    same.find((s) => !by || !plain(s.artist ?? ''))
  );
}

/** ¿Está en «Que no suene»? Por su título, su artista o los dos. */
export function isBanned(
  song: { title: string; artist: string | null },
  banned: string[],
): boolean {
  const title = plain(song.title);
  const artist = plain(song.artist ?? '');
  const names = new Set([
    title,
    artist,
    `${title} ${artist}`,
    `${artist} ${title}`,
  ]);
  names.delete('');
  return banned.some((b) => names.has(plain(b)));
}

/** Cómo se llama a quien la pide: sin el nombre interno del grupo. */
export function groupNames(
  guests: {
    firstName: string;
    lastName: string | null;
    isAdult: boolean;
    isComing: boolean;
  }[],
): string {
  const adults = guests.filter((g) => g.isAdult);
  const base = adults.length ? adults : guests;
  const coming = base.filter((g) => g.isComing);
  const who = coming.length ? coming : base;
  if (who.length === 1)
    return [who[0].firstName, who[0].lastName].filter(Boolean).join(' ');
  const names = who.map((g) => g.firstName);
  return joinNames(
    names.length > 4
      ? [...names.slice(0, 3), `${names.length - 3} más`]
      : names,
  );
}

// ── Hasta cuándo ─────────────────────────────────────────────────────────

export type AskState =
  /** Los novios no quieren que pidan. */
  | 'OFF'
  | 'OPEN'
  /** Es el día de la boda: le llegan al DJ al momento. */
  | 'PARTY'
  | 'CLOSED';

export interface AskRules {
  deadlineDays: number;
  guestsCanAsk: boolean;
  openAtParty: boolean;
}

/** Hasta qué día se puede pedir, ese incluido: `2026-12-08`. */
export const askUntil = (date: Date | null, deadlineDays: number) =>
  date && addDays(date.toISOString().slice(0, 10), -deadlineDays);

export function askState(
  rules: AskRules,
  date: Date | null,
  now = new Date(),
): AskState {
  if (!rules.guestsCanAsk) return 'OFF';
  const until = askUntil(date, rules.deadlineDays);
  if (!date || !until || localDate(now) <= until) return 'OPEN';
  // La madrugada siguiente sigue siendo la fiesta: ocho horas más.
  const day = date.toISOString().slice(0, 10);
  const party =
    localDate(now) === day ||
    localDate(new Date(now.getTime() - 8 * 3_600_000)) === day;
  return rules.openAtParty && party ? 'PARTY' : 'CLOSED';
}

// ── Quién pone la música ─────────────────────────────────────────────────

export const isMusicCategory = (c: { code: string; name: string }) =>
  /^(musica|music|dj)\b/.test(plain(c.code)) ||
  /\b(musica|dj)\b/.test(plain(c.name));

export interface ProgramItem extends DayTimes {
  title: string;
  supplier: { id: string; name: string; isMusic: boolean } | null;
}

export interface Player {
  id: string;
  name: string;
  from: Date;
  to: Date | null;
}

/**
 * Los músicos del programa, por orden de entrada. El último lleva la fiesta:
 * es quien recibe las peticiones.
 */
export function playersOf(items: ProgramItem[]): Player[] {
  const out = new Map<string, Player>();
  for (const i of items) {
    if (!i.supplier?.isMusic) continue;
    const from = expectedStart(i);
    const to = expectedEnd(i);
    const was = out.get(i.supplier.id);
    out.set(i.supplier.id, {
      id: i.supplier.id,
      name: i.supplier.name,
      from: was && was.from < from ? was.from : from,
      to: was && (!was.to || (to && was.to > to) || !to) ? was.to : to,
    });
  }
  return [...out.values()].sort((a, b) => a.from.getTime() - b.from.getTime());
}

export const djOf = (players: Player[]): Player | null =>
  players[players.length - 1] ?? null;

// ── Los momentos ─────────────────────────────────────────────────────────

export const MOMENT_CODES = [
  'CEREMONY',
  'BANQUET',
  'CAKE',
  'FIRST_DANCE',
  'LAST_SONG',
] as const;
export type MomentCode = (typeof MOMENT_CODES)[number];

const USUAL: Record<MomentCode, { name: string; in?: RegExp }> = {
  CEREMONY: {
    name: 'Entrada a la ceremonia',
    in: /\b(ceremonia|enlace|misa)\b/,
  },
  BANQUET: {
    name: 'Entrada al banquete',
    in: /\b(banquete|comida|cena|almuerzo)\b/,
  },
  CAKE: { name: 'Corte de la tarta', in: /\btarta\b/ },
  FIRST_DANCE: { name: 'Primer baile', in: /\b(baile|vals)\b/ },
  LAST_SONG: { name: 'Última canción' },
};

export interface SavedMoment {
  id: string;
  code: MomentCode | null;
  name: string | null;
  timelineItemId: string | null;
  song: string | null;
  tip: string | null;
  hidden: boolean;
}

export interface Moment {
  /** El código de los de siempre o el id de los que añaden ellos. */
  key: string;
  isCustom: boolean;
  name: string;
  /** El momento del programa del que sale la hora. */
  itemId: string | null;
  at: Date | null;
  song: string | null;
  tip: string | null;
}

/**
 * Los momentos de siempre y los que añaden ellos, por hora. La hora sale del
 * programa; lo que no está en él, al final.
 */
export function momentsOf(
  saved: SavedMoment[],
  program: ProgramItem[],
): Moment[] {
  const items = [...program].sort(
    (a, b) => expectedStart(a).getTime() - expectedStart(b).getTime(),
  );
  const usual = MOMENT_CODES.flatMap((code): Moment[] => {
    const own = saved.find((m) => m.code === code);
    if (own?.hidden) return [];
    const { name, in: match } = USUAL[code];
    const item = match && items.find((i) => match.test(plain(i.title)));
    return [
      {
        key: code,
        isCustom: false,
        name,
        itemId: item?.id ?? null,
        at: item
          ? expectedStart(item)
          : code === 'LAST_SONG'
            ? (djOf(playersOf(items))?.to ?? null)
            : null,
        song: own?.song ?? null,
        tip: own?.tip ?? null,
      },
    ];
  });
  const added = saved
    .filter((m) => !m.code)
    .map((m): Moment => {
      const item = items.find((i) => i.id === m.timelineItemId);
      return {
        key: m.id,
        isCustom: true,
        name: m.name ?? '',
        itemId: item?.id ?? null,
        at: item ? expectedStart(item) : null,
        song: m.song,
        tip: m.tip,
      };
    });
  const time = (m: Moment) => m.at?.getTime() ?? Infinity;
  return [...usual, ...added].sort((a, b) =>
    time(a) === time(b) ? 0 : time(a) - time(b),
  );
}

/**
 * Los momentos que le tocan a un músico: los de sus horas. Los que no caen en
 * las de nadie, o no tienen hora, son del DJ.
 */
export function momentsFor(
  moments: Moment[],
  players: Player[],
  playerId: string,
): Moment[] {
  if (players.length < 2) return moments;
  const covers = (p: Player, at: Date) => at >= p.from && (!p.to || at < p.to);
  return moments.filter((m) => {
    const on = m.at ? players.filter((p) => covers(p, m.at!)) : [];
    return on.length
      ? on.some((p) => p.id === playerId)
      : djOf(players)?.id === playerId;
  });
}

// ── El orden del DJ ──────────────────────────────────────────────────────

export interface Ranked {
  votes: number;
  mustPlay: boolean;
  playedAt: Date | null;
  /** Pedida en la fiesta, y cuándo. */
  liveAt: Date | null;
}

/** Recién pedidas, las que no pueden faltar, por votos y, al final, las que ya han sonado. */
export function djOrder(a: Ranked, b: Ranked): number {
  const played = Number(!!a.playedAt) - Number(!!b.playedAt);
  if (played) return played;
  const live = (b.liveAt?.getTime() ?? 0) - (a.liveAt?.getTime() ?? 0);
  if (live) return live;
  return Number(b.mustPlay) - Number(a.mustPlay) || b.votes - a.votes;
}
