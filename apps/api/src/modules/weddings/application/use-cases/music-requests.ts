import { Inject, Injectable } from '@nestjs/common';
import { WeddingInvalidError } from '../../domain/errors/wedding.errors';
import {
  askState,
  askUntil,
  isBanned,
  MAX_SONGS,
  plain,
  type AskState,
} from '../../domain/services/music';
import type { GuestGroup } from '../ports/wedding-guest-repository.port';
import {
  WEDDING_MUSIC_REPOSITORY,
  type MusicSettings,
  type WeddingMusicRepositoryPort,
} from '../ports/wedding-music-repository.port';
import type { WeddingDetail } from '../ports/wedding-repository.port';

/** Lo que ve un grupo de invitados de la música. */
export interface GroupMusic {
  state: AskState;
  /** Último día para pedir: `2026-12-08`; `null` sin fecha de boda. */
  until: string | null;
  /** Alguien del grupo ha dicho que viene: si no, aún no pueden pedir. */
  isComing: boolean;
  /** Cuántas les quedan. */
  left: number;
  own: {
    id: string;
    title: string;
    artist: string | null;
    note: string | null;
  }[];
  /** Las de los demás, sin decir de quién son; `null` si no se enseñan. */
  songs:
    | {
        id: string;
        title: string;
        artist: string | null;
        votes: number;
        joined: boolean;
      }[]
    | null;
}

export interface AskInput {
  title: string;
  artist?: string | null;
  note?: string | null;
  replaces?: string | null;
}

const clean = (v: string | null | undefined) => v?.trim() || null;

/** Lo que pide cada grupo, entre por su invitación o por la web. */
@Injectable()
export class MusicRequests {
  constructor(
    @Inject(WEDDING_MUSIC_REPOSITORY)
    private readonly repo: WeddingMusicRepositoryPort,
  ) {}

  /** Si hay algo que enseñar. */
  async state(wedding: WeddingDetail, now = new Date()): Promise<AskState> {
    return askState(await this.repo.settings(wedding.id), wedding.date, now);
  }

  /** `group` es `null` en la prueba de los novios. */
  async view(
    wedding: WeddingDetail,
    group: Pick<GuestGroup, 'id' | 'guests'> | null,
    now = new Date(),
  ): Promise<GroupMusic> {
    const [settings, all] = await Promise.all([
      this.repo.settings(wedding.id),
      this.repo.songs(wedding.id),
    ]);
    const voteOf = (s: (typeof all)[number]) =>
      s.votes.find((v) => v.groupId === group?.id);
    const own = all.filter((s) => voteOf(s)?.asked);
    return {
      state: askState(settings, wedding.date, now),
      until: askUntil(wedding.date, settings.deadlineDays),
      isComing: !group || isComing(group),
      left: Math.max(0, MAX_SONGS - own.length),
      // Las quitadas siguen aquí: los novios no avisan de que no van a sonar.
      own: own.map((s) => ({
        id: s.id,
        title: s.title,
        artist: s.artist,
        note: voteOf(s)!.note,
      })),
      songs: settings.showRequests
        ? all
            .filter((s) => shown(s, settings) && !voteOf(s)?.asked)
            .map((s) => ({
              id: s.id,
              title: s.title,
              artist: s.artist,
              votes: s.votes.length,
              joined: !!voteOf(s),
            }))
        : null,
    };
  }

  async ask(
    wedding: WeddingDetail,
    group: Pick<GuestGroup, 'id' | 'guests'>,
    guestId: string | null,
    input: AskInput,
    now = new Date(),
  ): Promise<void> {
    const state = await this.open(wedding, group, now);
    const title = clean(input.title);
    if (!title || !plain(title))
      throw new WeddingInvalidError('Escribe el nombre de la canción.');
    const asked = await this.repo.ask(
      wedding.id,
      {
        groupId: group.id,
        guestId,
        title,
        artist: clean(input.artist),
        note: clean(input.note),
        live: state === 'PARTY',
        replaces: input.replaces ?? null,
      },
      MAX_SONGS,
    );
    if (!asked)
      throw new WeddingInvalidError(
        group.guests.length === 1
          ? 'Ya has pedido tres. Si quieres otra, quita una.'
          : 'Ya habéis pedido tres. Si queréis otra, quitad una.',
      );
  }

  async vote(
    wedding: WeddingDetail,
    group: Pick<GuestGroup, 'id' | 'guests'>,
    guestId: string | null,
    songId: string,
    on: boolean,
    now = new Date(),
  ): Promise<void> {
    const state = await this.open(wedding, group, now);
    const [settings, songs] = await Promise.all([
      this.repo.settings(wedding.id),
      this.repo.songs(wedding.id),
    ]);
    const song = songs.find((s) => s.id === songId);
    if (!song || !settings.showRequests || !shown(song, settings))
      throw new WeddingInvalidError('Esa canción ya no está en la lista.');
    await this.repo.vote(
      songId,
      { groupId: group.id, guestId, live: state === 'PARTY' },
      on,
    );
  }

  async withdraw(
    wedding: WeddingDetail,
    group: Pick<GuestGroup, 'id' | 'guests'>,
    songId: string,
    now = new Date(),
  ): Promise<void> {
    await this.open(wedding, group, now);
    await this.repo.withdraw(songId, group.id);
  }

  private async open(
    wedding: WeddingDetail,
    group: Pick<GuestGroup, 'guests'>,
    now: Date,
  ): Promise<AskState> {
    const state = await this.state(wedding, now);
    if (state === 'OFF' || state === 'CLOSED')
      throw new WeddingInvalidError(
        'Ya no se pueden cambiar las canciones: la lista está cerrada.',
      );
    if (!isComing(group))
      throw new WeddingInvalidError(
        'Para pedir canciones, antes hay que confirmar la asistencia.',
      );
    return state;
  }
}

const isComing = (group: Pick<GuestGroup, 'guests'>) =>
  group.guests.some((g) => g.rsvpStatus === 'ATTENDING');

const shown = (
  s: { title: string; artist: string | null; removedAt: Date | null },
  settings: MusicSettings,
) => !s.removedAt && !isBanned(s, settings.banned);
