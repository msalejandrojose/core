import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import type { ChangeEntry } from '../../domain/services/history';
import {
  askState,
  askUntil,
  canManageMusic,
  canSeeMusic,
  djOf,
  djOrder,
  isBanned,
  MAX_BANNED,
  MAX_MOMENTS,
  MOMENT_CODES,
  momentsFor,
  momentsOf,
  plain,
  playersOf,
  type AskState,
  type Moment,
  type MomentCode,
  type Player,
} from '../../domain/services/music';
import { expectedStart } from '../../domain/services/day';
import { canEditTimeline } from '../../domain/services/planning';
import {
  canSeeWedding,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_MUSIC_REPOSITORY,
  type MomentData,
  type MusicProgramItem,
  type MusicSettings,
  type Song,
  type WeddingMusicRepositoryPort,
} from '../ports/wedding-music-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { supplierDayUrl } from './day.links';
import { HistoryUseCases } from './history.use-cases';
import { NoticesUseCases } from './notices.use-cases';

/** Entre un recordatorio a los novios y el siguiente. */
const REMIND_EVERY_MS = 20 * 3_600_000;

export interface SongView {
  id: string;
  title: string;
  artist: string | null;
  /** Cuántos grupos la quieren. */
  votes: number;
  /** Quien la pidió primero; `null` si ya no la quiere nadie. */
  by: string | null;
  mustPlay: boolean;
}

export interface Dedication {
  who: string;
  text: string;
}

export interface CoupleSong extends SongView {
  notes: Dedication[];
  /** Está en «Que no suene»: para que vuelva hay que quitarla de ahí. */
  isBanned: boolean;
}

/** Lo que le llega a un músico en su enlace. */
export interface SupplierMusic {
  /** Lleva la fiesta: le llegan las peticiones. */
  isDj: boolean;
  banned: string[];
  note: string | null;
  startsAt: Date | null;
  /** A quién da el relevo. */
  relieves: string | null;
  moments: Pick<Moment, 'name' | 'at' | 'song' | 'tip'>[];
  /** `null` si no lleva la fiesta. */
  songs:
    | (SongView & {
        notes: Dedication[];
        played: boolean;
        /** Pedida en la fiesta, y cuándo. */
        liveAt: Date | null;
      })[]
    | null;
}

export type MusicOptions = Omit<MusicSettings, 'remindedAt'>;

export interface CoupleMusicView extends MusicOptions {
  state: AskState;
  until: string | null;
  date: Date | null;
  dj: { name: string; from: Date } | null;
  /** Las que han pedido y ellos aún no han mirado: el DJ no las tiene. */
  waiting: CoupleSong[];
  /** Las que tiene el DJ. */
  songs: CoupleSong[];
  removed: CoupleSong[];
  moments: Moment[];
  /** Para elegir de dónde sale la hora de un momento. */
  program: { id: string; title: string; at: Date }[];
  /** Tal como lo verá el DJ. */
  preview: SupplierMusic;
}

export interface TeamMusicView {
  state: AskState;
  until: string | null;
  /** Las que tiene el DJ. */
  songs: SongView[];
  /** Cuántas les quedan por mirar a los novios. */
  waiting: number;
  dj: {
    supplierId: string;
    name: string;
    phone: string | null;
    from: Date;
    to: Date | null;
    hasLink: boolean;
    /** Solo para quien puede compartirlo. */
    url: string | null;
    openedAt: Date | null;
  } | null;
  moments: Moment[];
  banned: string[];
  canShare: boolean;
  /** Los novios ya entran en su app. */
  canRemind: boolean;
  /** Se lo han recordado hace menos de un día. */
  reminded: boolean;
}

export interface MomentPatch {
  name?: string;
  itemId?: string | null;
  song?: string | null;
  tip?: string | null;
}

interface Loaded {
  settings: MusicSettings;
  songs: Song[];
  /** Los que ven los novios: lo demás son sorpresas. */
  program: MusicProgramItem[];
  players: Player[];
  moments: Moment[];
}

const text = (v: string | null | undefined) => v?.trim() || null;

/** La música: los novios la preparan, la organización la ve y el DJ la recibe. */
@Injectable()
export class MusicUseCases {
  constructor(
    @Inject(WEDDING_MUSIC_REPOSITORY)
    private readonly repo: WeddingMusicRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    private readonly history: HistoryUseCases,
    private readonly notices: NoticesUseCases,
    private readonly config: ConfigService,
  ) {}

  // ── Los novios ─────────────────────────────────────────────────────────

  async view(actor: WeddingActor, weddingId: string): Promise<CoupleMusicView> {
    return this.build(await this.own(actor, weddingId));
  }

  async update(
    actor: WeddingActor,
    weddingId: string,
    input: Partial<MusicOptions>,
  ): Promise<CoupleMusicView> {
    const wedding = await this.own(actor, weddingId);
    const before = await this.repo.settings(weddingId);
    // Lo que no mandan llega como `undefined` y taparía lo guardado.
    const patch: Partial<MusicSettings> = Object.fromEntries(
      Object.entries(input).filter(([, value]) => value !== undefined),
    );
    if (input.djNote !== undefined) patch.djNote = text(input.djNote);
    if (input.banned !== undefined) {
      patch.banned = unique(input.banned);
      if (patch.banned.length > MAX_BANNED)
        throw new WeddingInvalidError(
          `Caben ${MAX_BANNED}. Quitad alguna para poner otra.`,
        );
    }
    const after = { ...before, ...patch };
    if (Object.keys(patch).length)
      await this.repo.saveSettings(weddingId, patch);
    const changes: ChangeEntry[] = [];
    if (before.djNote !== after.djNote)
      changes.push({
        section: 'WEDDING',
        action: 'cambió lo que le pide al DJ',
        before: before.djNote,
        after: after.djNote,
      });
    if (before.banned.join() !== after.banned.join())
      changes.push({
        section: 'WEDDING',
        action: 'cambió lo que no debe sonar',
        before: before.banned.join(', ') || null,
        after: after.banned.join(', ') || null,
      });
    if (before.guestsCanAsk !== after.guestsCanAsk)
      changes.push({
        section: 'WEDDING',
        action: after.guestsCanAsk
          ? 'dejó que los invitados pidan canciones'
          : 'dejó de aceptar canciones de los invitados',
      });
    await this.history.record({ actor }, weddingId, changes);
    return this.build(wedding);
  }

  async markSong(
    actor: WeddingActor,
    weddingId: string,
    songId: string,
    input: { mustPlay?: boolean; accepted?: boolean; removed?: boolean },
    now = new Date(),
  ): Promise<CoupleMusicView> {
    const wedding = await this.own(actor, weddingId);
    const song = (await this.repo.songs(weddingId)).find(
      (s) => s.id === songId,
    );
    if (!song) throw new WeddingInvalidError(GONE);
    await this.repo.updateSong(weddingId, songId, {
      ...(input.accepted !== undefined && {
        acceptedAt: input.accepted ? now : null,
        // Vuelve a quedar por mirar: ya no es imprescindible.
        ...(!input.accepted && { mustPlay: false }),
      }),
      ...(input.mustPlay !== undefined && {
        mustPlay: input.mustPlay,
        // Marcarla es darla por buena.
        ...(input.mustPlay && { acceptedAt: song.acceptedAt ?? now }),
      }),
      ...(input.removed !== undefined && {
        removedAt: input.removed ? now : null,
        // Devolverla también es darla por buena.
        acceptedAt: input.removed ? null : now,
        // Quitada, deja de ser imprescindible.
        ...(input.removed && { mustPlay: false }),
      }),
    });
    if (input.removed !== undefined && input.removed !== !!song.removedAt)
      await this.history.record({ actor }, weddingId, [
        {
          section: 'WEDDING',
          action: input.removed
            ? `quitó «${song.title}» de la música`
            : `devolvió «${song.title}» a la música`,
        },
      ]);
    return this.build(wedding);
  }

  /** Pasa al DJ las que han visto, no las que lleguen mientras tanto. */
  async acceptSongs(
    actor: WeddingActor,
    weddingId: string,
    songIds: string[],
    now = new Date(),
  ): Promise<CoupleMusicView> {
    const wedding = await this.own(actor, weddingId);
    const n = await this.repo.acceptSongs(weddingId, songIds, now);
    if (n)
      await this.history.record({ actor }, weddingId, [
        {
          section: 'WEDDING',
          action: `pasó ${n} ${n === 1 ? 'canción' : 'canciones'} al DJ`,
        },
      ]);
    return this.build(wedding);
  }

  async addMoment(
    actor: WeddingActor,
    weddingId: string,
    input: MomentPatch,
  ): Promise<CoupleMusicView> {
    const wedding = await this.own(actor, weddingId);
    const { moments, program } = await this.load(weddingId);
    if (moments.length >= MAX_MOMENTS)
      throw new WeddingInvalidError(
        `Caben ${MAX_MOMENTS} momentos. Quitad alguno para poner otro.`,
      );
    const data = momentData(input, program);
    if (!data.name) throw new WeddingInvalidError(NO_NAME);
    await this.repo.createMoment(weddingId, {
      name: data.name,
      timelineItemId: data.timelineItemId ?? null,
      song: data.song ?? null,
      tip: data.tip ?? null,
      hidden: false,
    });
    await this.recordSong(actor, weddingId, data.name, null, data.song);
    return this.build(wedding);
  }

  async saveMoment(
    actor: WeddingActor,
    weddingId: string,
    key: string,
    input: MomentPatch,
  ): Promise<CoupleMusicView> {
    const wedding = await this.own(actor, weddingId);
    const { moments, program } = await this.load(weddingId);
    const moment = moments.find((m) => m.key === key);
    if (!moment) throw new WeddingInvalidError('Ese momento ya no está.');
    const data = momentData(input, program);
    if (moment.isCustom) {
      if (data.name === null) throw new WeddingInvalidError(NO_NAME);
      await this.repo.updateMoment(key, data);
    } else {
      // El nombre y la hora de los de siempre no se tocan.
      const { song, tip } = data;
      await this.repo.saveUsualMoment(weddingId, key as MomentCode, {
        ...(song !== undefined && { song }),
        ...(tip !== undefined && { tip }),
      });
    }
    await this.recordSong(
      actor,
      weddingId,
      data.name ?? moment.name,
      moment.song,
      data.song,
    );
    return this.build(wedding);
  }

  /** No va a haberlo. */
  async removeMoment(
    actor: WeddingActor,
    weddingId: string,
    key: string,
  ): Promise<CoupleMusicView> {
    const wedding = await this.own(actor, weddingId);
    if (isUsual(key))
      await this.repo.saveUsualMoment(weddingId, key, {
        hidden: true,
        song: null,
        tip: null,
      });
    else if ((await this.repo.moments(weddingId)).some((m) => m.id === key))
      await this.repo.deleteMoment(key);
    return this.build(wedding);
  }

  // ── La organización ────────────────────────────────────────────────────

  async teamView(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<TeamMusicView> {
    const wedding = await this.visible(actor, weddingId);
    if (!canSeeMusic(actor, weddingId))
      throw new WeddingForbiddenError('music');
    const { settings, songs, players, moments } = await this.load(weddingId);
    const dj = djOf(players);
    const link = dj && (await this.repo.playerLink(weddingId, dj.id));
    const canShare = canEditTimeline(actor, {
      id: weddingId,
      venueId: wedding.venue?.id ?? null,
    });
    return {
      ...this.asking(settings, wedding),
      songs: songs.filter((s) => reaches(s, settings)).map(songView),
      waiting: songs.filter((s) => isWaiting(s, settings)).length,
      dj:
        dj && link
          ? {
              supplierId: dj.id,
              name: dj.name,
              phone: link.phone,
              from: dj.from,
              to: dj.to,
              hasLink: !!link.token,
              url:
                canShare && link.token
                  ? supplierDayUrl(this.config, link.token)
                  : null,
              openedAt: link.openedAt,
            }
          : null,
      moments,
      banned: settings.banned,
      canShare,
      canRemind: canShare && wedding.couple.length > 0,
      reminded:
        !!settings.remindedAt &&
        now.getTime() - settings.remindedAt.getTime() < REMIND_EVERY_MS,
    };
  }

  /**
   * Avisa a los novios de los momentos sin canción y de las peticiones sin
   * mirar, como mucho cada día.
   */
  async remind(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<TeamMusicView> {
    const view = await this.teamView(actor, weddingId, now);
    if (!view.canShare) throw new WeddingForbiddenError('music.remind');
    if (!view.canRemind)
      throw new WeddingInvalidError(
        'Los novios aún no tienen cuenta en la app.',
      );
    const missing = view.moments.filter((m) => !m.song);
    if (!missing.length && !view.waiting)
      throw new WeddingInvalidError('Ya lo tienen todo elegido.');
    if (view.reminded) return view;
    await this.notices.music(
      weddingId,
      missing.map((m) => m.name),
      view.waiting,
      now,
    );
    await this.repo.saveSettings(weddingId, { remindedAt: now });
    return { ...view, reminded: true };
  }

  // ── El DJ, con su enlace ───────────────────────────────────────────────

  /** `null` si ese proveedor no pone música. */
  async forSupplier(
    weddingId: string,
    supplierId: string,
  ): Promise<SupplierMusic | null> {
    const loaded = await this.load(weddingId);
    const player = loaded.players.find((p) => p.id === supplierId);
    return player ? supplierMusic(loaded, player) : null;
  }

  async played(
    weddingId: string,
    supplierId: string,
    songId: string,
    on: boolean,
    now = new Date(),
  ): Promise<void> {
    const { players } = await this.load(weddingId);
    if (djOf(players)?.id !== supplierId)
      throw new WeddingInvalidError('Ahora no llevas tú la lista.');
    // Si ya no está en la lista, no hay nada que marcar.
    await this.repo.updateSong(weddingId, songId, {
      playedAt: on ? now : null,
    });
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async load(weddingId: string): Promise<Loaded> {
    const [settings, songs, saved, all] = await Promise.all([
      this.repo.settings(weddingId),
      this.repo.songs(weddingId),
      this.repo.moments(weddingId),
      this.repo.program(weddingId),
    ]);
    const program = all.filter((i) => i.visibleToCouple);
    return {
      settings,
      songs,
      program,
      players: playersOf(program),
      moments: momentsOf(saved, program),
    };
  }

  private asking(settings: MusicSettings, wedding: WeddingDetail) {
    return {
      state: askState(settings, wedding.date),
      until: askUntil(wedding.date, settings.deadlineDays),
    };
  }

  private async build(wedding: WeddingDetail): Promise<CoupleMusicView> {
    const loaded = await this.load(wedding.id);
    const { settings, songs, program, players, moments } = loaded;
    const dj = djOf(players);
    const couple = (s: Song): CoupleSong => ({
      ...songView(s),
      notes: notesOf(s),
      isBanned: isBanned(s, settings.banned),
    });
    return {
      djNote: settings.djNote,
      banned: settings.banned,
      deadlineDays: settings.deadlineDays,
      guestsCanAsk: settings.guestsCanAsk,
      showRequests: settings.showRequests,
      openAtParty: settings.openAtParty,
      ...this.asking(settings, wedding),
      date: wedding.date,
      dj: dj && { name: dj.name, from: dj.from },
      songs: songs.filter((s) => reaches(s, settings)).map(couple),
      waiting: songs.filter((s) => isWaiting(s, settings)).map(couple),
      removed: songs.filter((s) => !isWanted(s, settings)).map(couple),
      moments,
      program: program.map((i) => ({
        id: i.id,
        title: i.title,
        at: expectedStart(i),
      })),
      preview: supplierMusic(loaded, dj),
    };
  }

  private async recordSong(
    actor: WeddingActor,
    weddingId: string,
    name: string,
    before: string | null,
    after: string | null | undefined,
  ): Promise<void> {
    if (after === undefined || before === after) return;
    await this.history.record({ actor }, weddingId, [
      {
        section: 'WEDDING',
        action: `cambió la canción de «${name}»`,
        before,
        after,
      },
    ]);
  }

  private async visible(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<WeddingDetail> {
    const wedding = await this.weddings.findById(weddingId);
    if (
      !wedding ||
      !canSeeWedding(actor, {
        id: weddingId,
        venueId: wedding.venue?.id ?? null,
      })
    )
      throw new WeddingNotFoundError(weddingId);
    return wedding;
  }

  private async own(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<WeddingDetail> {
    const wedding = await this.visible(actor, weddingId);
    if (!canManageMusic(actor, weddingId))
      throw new WeddingForbiddenError('music');
    return wedding;
  }
}

const GONE = 'Quien la pidió la ha quitado: ya no está.';
const NO_NAME = 'Poned qué momento es.';

const isUsual = (key: string): key is MomentCode =>
  (MOMENT_CODES as readonly string[]).includes(key);

/** Ni la han quitado ni está en «Que no suene». */
const isWanted = (s: Song, settings: MusicSettings) =>
  !s.removedAt && !isBanned(s, settings.banned);

/**
 * Le llega al DJ: los novios la han dado por buena o la han pedido en la
 * fiesta, si ellos dejaron que esas fueran directas.
 */
const reaches = (s: Song, settings: MusicSettings) =>
  isWanted(s, settings) &&
  (!!s.acceptedAt || s.mustPlay || (settings.openAtParty && !!lastLive(s)));

const isWaiting = (s: Song, settings: MusicSettings) =>
  isWanted(s, settings) && !reaches(s, settings);

/** Sin vacíos ni repetidos. */
function unique(values: string[]): string[] {
  const seen = new Set<string>();
  return values
    .map((v) => v.trim())
    .filter((v) => {
      const key = plain(v);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function momentData(
  input: MomentPatch,
  program: MusicProgramItem[],
): Partial<MomentData> {
  if (input.itemId && !program.some((i) => i.id === input.itemId))
    throw new WeddingInvalidError('Ese momento ya no está en el programa.');
  return {
    ...(input.name !== undefined && { name: text(input.name) }),
    ...(input.itemId !== undefined && { timelineItemId: input.itemId }),
    ...(input.song !== undefined && { song: text(input.song) }),
    ...(input.tip !== undefined && { tip: text(input.tip) }),
  };
}

const songView = (s: Song): SongView => ({
  id: s.id,
  title: s.title,
  artist: s.artist,
  votes: s.votes.length,
  by: (s.votes.find((v) => v.asked) ?? s.votes[0])?.who ?? null,
  mustPlay: s.mustPlay,
});

const notesOf = (s: Song): Dedication[] =>
  s.votes.flatMap((v) => (v.note ? { who: v.who, text: v.note } : []));

const lastLive = (s: Song): Date | null =>
  s.votes.filter((v) => v.asked && v.live).at(-1)?.createdAt ?? null;

function supplierMusic(
  { settings, songs, players, moments }: Loaded,
  player: Player | null,
): SupplierMusic {
  const dj = djOf(players);
  const isDj = player?.id === dj?.id;
  const before = player
    ? players.filter((p) => p.id !== player.id && p.from < player.from).at(-1)
    : null;
  return {
    isDj,
    banned: settings.banned,
    note: settings.djNote,
    startsAt: player?.from ?? null,
    relieves: before?.name ?? null,
    moments: (player ? momentsFor(moments, players, player.id) : moments).map(
      ({ name, at, song, tip }) => ({ name, at, song, tip }),
    ),
    songs: isDj
      ? songs
          .filter((s) => reaches(s, settings))
          .map((s) => ({
            s,
            rank: { ...s, votes: s.votes.length, liveAt: lastLive(s) },
          }))
          .sort((a, b) => djOrder(a.rank, b.rank))
          .map(({ s, rank }) => ({
            ...songView(s),
            notes: notesOf(s),
            played: !!s.playedAt,
            liveAt: rank.liveAt,
          }))
      : null,
  };
}
