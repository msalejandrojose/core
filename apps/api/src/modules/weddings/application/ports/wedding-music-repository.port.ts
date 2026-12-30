import type {
  MomentCode,
  ProgramItem,
  SavedMoment,
} from '../../domain/services/music';

export const WEDDING_MUSIC_REPOSITORY = Symbol('WEDDING_MUSIC_REPOSITORY');

export interface MusicSettings {
  djNote: string | null;
  banned: string[];
  deadlineDays: number;
  guestsCanAsk: boolean;
  showRequests: boolean;
  openAtParty: boolean;
  remindedAt: Date | null;
}

export interface SongVote {
  groupId: string;
  /** «Carmen y Antonio», tal como están ahora en la lista. */
  who: string;
  asked: boolean;
  note: string | null;
  live: boolean;
  createdAt: Date;
}

export interface Song {
  id: string;
  title: string;
  artist: string | null;
  mustPlay: boolean;
  /** Los novios la han dado por buena. */
  acceptedAt: Date | null;
  removedAt: Date | null;
  playedAt: Date | null;
  createdAt: Date;
  /** Del primero al último. */
  votes: SongVote[];
}

export interface NewRequest {
  groupId: string;
  guestId: string | null;
  title: string;
  artist: string | null;
  note: string | null;
  live: boolean;
  /** La cambian por otra: esta deja de ser suya. */
  replaces: string | null;
}

export interface MusicProgramItem extends ProgramItem {
  visibleToCouple: boolean;
}

export type MomentData = Pick<
  SavedMoment,
  'name' | 'timelineItemId' | 'song' | 'tip' | 'hidden'
>;

/** El enlace del día de un proveedor. */
export interface PlayerLink {
  token: string | null;
  openedAt: Date | null;
  phone: string | null;
}

export interface WeddingMusicRepositoryPort {
  /** Sin nada guardado, las opciones por defecto. */
  settings(weddingId: string): Promise<MusicSettings>;
  saveSettings(weddingId: string, data: Partial<MusicSettings>): Promise<void>;

  /** Las que quiere alguien o los novios han marcado, por votos. */
  songs(weddingId: string): Promise<Song[]>;
  /**
   * Apunta la petición de un grupo, en la canción que ya hubiera si es la
   * misma. `false` si ya tiene `max` pedidas.
   */
  ask(weddingId: string, data: NewRequest, max: number): Promise<boolean>;
  /** Sumarse, o dejar de estarlo. Lo que han pedido ellos no lo toca. */
  vote(
    songId: string,
    data: { groupId: string; guestId: string | null; live: boolean },
    on: boolean,
  ): Promise<void>;
  /** Deja de ser suya; si no la quiere nadie más, desaparece. */
  withdraw(songId: string, groupId: string): Promise<void>;
  /** `false` si no es de esa boda. */
  updateSong(
    weddingId: string,
    songId: string,
    data: Partial<
      Pick<Song, 'mustPlay' | 'acceptedAt' | 'removedAt' | 'playedAt'>
    >,
  ): Promise<boolean>;
  /** Da por buenas varias a la vez, menos las quitadas. */
  acceptSongs(weddingId: string, songIds: string[], at: Date): Promise<number>;

  moments(weddingId: string): Promise<SavedMoment[]>;
  /** Uno de los de siempre: crea su fila si no la tenía. */
  saveUsualMoment(
    weddingId: string,
    code: MomentCode,
    data: Partial<MomentData>,
  ): Promise<void>;
  createMoment(weddingId: string, data: MomentData): Promise<void>;
  updateMoment(id: string, data: Partial<MomentData>): Promise<void>;
  deleteMoment(id: string): Promise<void>;

  /** El programa del día, con quién lleva cada momento. */
  program(weddingId: string): Promise<MusicProgramItem[]>;
  playerLink(weddingId: string, supplierId: string): Promise<PlayerLink>;
}
