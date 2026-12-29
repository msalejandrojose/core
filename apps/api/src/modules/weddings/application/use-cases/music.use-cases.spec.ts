/* eslint-disable @typescript-eslint/require-await -- dobles de prueba en memoria */
import type { ConfigService } from '@nestjs/config';
import { sameSong } from '../../domain/services/music';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type { GuestGroup } from '../ports/wedding-guest-repository.port';
import type {
  MusicSettings,
  Song,
  SongVote,
  WeddingMusicRepositoryPort,
} from '../ports/wedding-music-repository.port';
import type {
  WeddingDetail,
  WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import type { HistoryUseCases } from './history.use-cases';
import { MusicRequests } from './music-requests';
import { MusicUseCases } from './music.use-cases';
import type { NoticesUseCases } from './notices.use-cases';

const W = 'w1';
const DATE = new Date('2027-06-12T00:00:00Z');
const BEFORE = new Date('2027-05-01T10:00:00Z');
const PARTY = new Date('2027-06-12T21:00:00Z');

const base: WeddingActor = {
  userId: 'u',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: [],
};
const couple = { ...base, coupleWeddingIds: [W] };
const planner = { ...base, planner: { read: true, write: true } };
const viewer = { ...base, planner: { read: true, write: false } };
const venue: WeddingActor = {
  ...base,
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
};

const program = [
  ['ceremonia', '12:00', true, null],
  ['banquete', '14:00', true, null],
  ['Fiesta', '20:00', true, { id: 'dj', name: 'DJ Sol', isMusic: true }],
  ['Sorpresa', '22:00', false, { id: 'coro', name: 'Coro', isMusic: true }],
] as const;

const group = (id: string, coming = true) =>
  ({
    id,
    guests: [{ rsvpStatus: coming ? 'ATTENDING' : 'DECLINED' }],
  }) as unknown as GuestGroup;

function setup(over: Partial<MusicSettings> = {}) {
  let settings: MusicSettings = {
    djNote: null,
    banned: [],
    deadlineDays: 4,
    guestsCanAsk: true,
    showRequests: true,
    openAtParty: false,
    remindedAt: null,
    ...over,
  };
  const songs: Song[] = [];
  const vote = (groupId: string, v: Partial<SongVote>): SongVote => ({
    groupId,
    who: `Grupo ${groupId}`,
    asked: false,
    note: null,
    live: false,
    createdAt: PARTY,
    ...v,
  });
  const drop = (id: string, groupId: string) => {
    const s = songs.find((x) => x.id === id);
    if (s) s.votes = s.votes.filter((v) => v.groupId !== groupId);
  };
  const saveUsualMoment = jest.fn(async () => undefined);
  const repo = {
    settings: async () => settings,
    saveSettings: async (_w: string, d: Partial<MusicSettings>) => {
      settings = { ...settings, ...d };
    },
    songs: async () =>
      songs.filter((s) => s.votes.length || s.mustPlay).map((s) => ({ ...s })),
    ask: async (_w, d, max) => {
      const same = sameSong(songs, d.title, d.artist);
      const mine = songs.filter(
        (s) =>
          s.id !== same?.id &&
          s.id !== d.replaces &&
          s.votes.some((v) => v.groupId === d.groupId && v.asked),
      );
      if (mine.length >= max) return false;
      const song = same ?? {
        id: `s${songs.length + 1}`,
        title: d.title,
        artist: d.artist,
        mustPlay: false,
        acceptedAt: null,
        removedAt: null,
        playedAt: null,
        createdAt: BEFORE,
        votes: [],
      };
      if (!same) songs.push(song);
      song.votes = [
        ...song.votes.filter((v) => v.groupId !== d.groupId),
        vote(d.groupId, { asked: true, note: d.note, live: d.live }),
      ];
      if (d.replaces && d.replaces !== song.id) drop(d.replaces, d.groupId);
      return true;
    },
    vote: async (id, d, on) => {
      if (on) songs.find((s) => s.id === id)!.votes.push(vote(d.groupId, d));
      else drop(id, d.groupId);
    },
    withdraw: async (id, groupId) => drop(id, groupId),
    updateSong: async (_w, id, d) => {
      const s = songs.find((x) => x.id === id);
      if (s) Object.assign(s, d);
      return !!s;
    },
    acceptSongs: async (_w, ids, at) => {
      const hit = songs.filter(
        (s) => ids.includes(s.id) && !s.acceptedAt && !s.removedAt,
      );
      for (const s of hit) s.acceptedAt = at;
      return hit.length;
    },
    moments: async () => [],
    saveUsualMoment,
    program: async () =>
      program.map(([title, hour, visibleToCouple, supplier]) => ({
        id: title,
        title,
        startsAt: new Date(`2027-06-12T${hour}:00Z`),
        endsAt: null,
        startedAt: null,
        finishedAt: null,
        delayMin: 0,
        visibleToCouple,
        supplier,
      })),
    playerLink: async () => ({ token: 'tok', openedAt: null, phone: '600' }),
  } as Partial<WeddingMusicRepositoryPort> as WeddingMusicRepositoryPort;
  const wedding = {
    id: W,
    date: DATE,
    venue: { id: 'v1' },
    couple: [{ id: 'c1' }],
  } as unknown as WeddingDetail;
  const weddings = {
    findById: async (id: string) => (id === W ? wedding : null),
  } as unknown as WeddingRepositoryPort;
  const record = jest.fn(async () => undefined);
  const remind = jest.fn(async () => undefined);
  const requests = new MusicRequests(repo);
  return {
    wedding,
    songs,
    record,
    remind,
    saveUsualMoment,
    requests,
    ask: (g: string, title: string, extra: object = {}, now = BEFORE) =>
      requests.ask(wedding, group(g), null, { title, ...extra }, now),
    uc: new MusicUseCases(
      repo,
      weddings,
      { record } as unknown as HistoryUseCases,
      { music: remind } as unknown as NoticesUseCases,
      {
        get: (k: string) =>
          k === 'RSVP_PUBLIC_URL' ? 'https://unaly.test/rsvp' : undefined,
      } as unknown as ConfigService,
    ),
  };
}

const INVALID = { code: 'WEDDING_INVALID' };
const FORBIDDEN = { code: 'WEDDING_FORBIDDEN' };

describe('lo que piden los invitados', () => {
  it('tres por grupo; cambiar una no cuenta de más', async () => {
    const { ask, requests, wedding } = setup();
    for (const t of ['Una', 'Dos', 'Tres']) await ask('g1', t);
    await expect(ask('g1', 'Cuatro')).rejects.toMatchObject(INVALID);
    await ask('g1', 'Cuatro', { replaces: 's1' });
    const v = await requests.view(wedding, group('g1'), BEFORE);
    expect(v.own.map((s) => s.title)).toEqual(['Dos', 'Tres', 'Cuatro']);
    expect(v.left).toBe(0);
  });

  it('la misma canción se junta y nadie ve quién la pidió', async () => {
    const { ask, requests, wedding } = setup();
    await ask('g1', 'La flaca', { artist: 'Jarabe de Palo', note: 'Un beso' });
    await ask('g2', 'LA FLACA');
    const v = await requests.view(wedding, group('g3'), BEFORE);
    expect(v.songs).toEqual([
      {
        id: 's1',
        title: 'La flaca',
        artist: 'Jarabe de Palo',
        votes: 2,
        joined: false,
      },
    ]);
  });

  it('quien la pidió la sigue viendo aunque los novios la quiten', async () => {
    const { ask, requests, wedding, uc } = setup();
    await ask('g1', 'Una');
    await uc.markSong(couple, W, 's1', { removed: true });
    const own = await requests.view(wedding, group('g1'), BEFORE);
    const other = await requests.view(wedding, group('g2'), BEFORE);
    expect(own.own).toHaveLength(1);
    expect(other.songs).toEqual([]);
    await expect(
      requests.vote(wedding, group('g2'), null, 's1', true, BEFORE),
    ).rejects.toMatchObject(INVALID);
  });

  it('se suman y se quitan, si los novios enseñan la lista', async () => {
    const { ask, requests, wedding, uc } = setup();
    await ask('g1', 'Una');
    const vote = (on: boolean) =>
      requests.vote(wedding, group('g2'), null, 's1', on, BEFORE);
    await vote(true);
    const v = await requests.view(wedding, group('g2'), BEFORE);
    expect(v.songs?.[0]).toMatchObject({ votes: 2, joined: true });
    expect(v.left).toBe(3);
    await uc.update(couple, W, { showRequests: false });
    expect(
      (await requests.view(wedding, group('g2'), BEFORE)).songs,
    ).toBeNull();
    await expect(vote(true)).rejects.toMatchObject(INVALID);
  });

  it('no pide quien no viene, ni fuera de plazo, ni si está apagado', async () => {
    const { requests, wedding, ask, uc } = setup();
    await expect(
      requests.ask(wedding, group('g1', false), null, { title: 'A' }, BEFORE),
    ).rejects.toMatchObject(INVALID);
    await expect(ask('g1', 'A', {}, PARTY)).rejects.toMatchObject(INVALID);
    await expect(ask('g1', ' ¡! ')).rejects.toMatchObject(INVALID);
    // El DTO trae también lo que no se mandó.
    await uc.update(couple, W, { guestsCanAsk: false, banned: undefined });
    await expect(ask('g1', 'A')).rejects.toMatchObject(INVALID);
  });
});

describe('los novios', () => {
  it('solo ellos la preparan', async () => {
    const { uc } = setup();
    for (const a of [planner, venue])
      await expect(uc.view(a, W)).rejects.toMatchObject(FORBIDDEN);
    await expect(uc.view(base, W)).rejects.toMatchObject({
      code: 'WEDDING_NOT_FOUND',
    });
    await expect(uc.view(couple, W)).resolves.toBeDefined();
  });

  it('lo de «Que no suene» sale de la lista sin quitarlo a mano', async () => {
    const { uc, ask } = setup();
    await ask('g1', 'La Macarena', { artist: 'Los del Río' });
    const v = await uc.update(couple, W, {
      banned: ['  los del rio ', 'Los del Río', ''],
    });
    expect(v.banned).toEqual(['los del rio']);
    expect(v.songs).toEqual([]);
    expect(v.removed[0]).toMatchObject({ isBanned: true });
    expect(v.preview.songs).toEqual([]);
  });

  it('una quitada deja de ser imprescindible y se puede devolver', async () => {
    const { uc, ask, record } = setup();
    await ask('g1', 'Una', { note: 'Para Lola' });
    expect(
      (await uc.markSong(couple, W, 's1', { mustPlay: true })).songs[0],
    ).toMatchObject({
      mustPlay: true,
      by: 'Grupo g1',
      notes: [{ who: 'Grupo g1', text: 'Para Lola' }],
    });
    const v = await uc.markSong(couple, W, 's1', { removed: true });
    expect(v.removed[0]).toMatchObject({ mustPlay: false, isBanned: false });
    await uc.markSong(couple, W, 's1', { removed: false });
    expect(record).toHaveBeenLastCalledWith({ actor: couple }, W, [
      { section: 'WEDDING', action: 'devolvió «Una» a la música' },
    ]);
  });

  it('miran lo pedido antes de que le llegue al DJ', async () => {
    const { uc, ask } = setup();
    await ask('g1', 'Una');
    await ask('g1', 'Dos');
    await ask('g2', 'Tres');
    const titles = (l: { title: string }[] | null) => l?.map((s) => s.title);
    let v = await uc.view(couple, W);
    expect(titles(v.waiting)).toEqual(['Una', 'Dos', 'Tres']);
    expect(v.songs).toEqual([]);
    expect((await uc.forSupplier(W, 'dj'))?.songs).toEqual([]);
    expect(await uc.teamView(planner, W)).toMatchObject({
      waiting: 3,
      songs: [],
    });

    await uc.markSong(couple, W, 's1', { accepted: true });
    await uc.markSong(couple, W, 's2', { removed: true });
    // Aunque se quede sin la estrella, ya la han dado por buena.
    await uc.markSong(couple, W, 's3', { mustPlay: true });
    v = await uc.markSong(couple, W, 's3', { mustPlay: false });
    expect(v.waiting).toEqual([]);
    expect(titles(v.songs)).toEqual(['Una', 'Tres']);
    expect(titles((await uc.forSupplier(W, 'dj'))!.songs)).toEqual([
      'Una',
      'Tres',
    ]);
  });

  it('pasan varias de golpe, sin las que no han visto', async () => {
    const { uc, ask, record } = setup();
    await ask('g1', 'Una');
    await ask('g2', 'Dos');
    const v = await uc.acceptSongs(couple, W, ['s1']);
    expect(v.waiting).toHaveLength(1);
    expect(record).toHaveBeenLastCalledWith({ actor: couple }, W, [
      { section: 'WEDDING', action: 'pasó 1 canción al DJ' },
    ]);
    await expect(uc.acceptSongs(planner, W, ['s2'])).rejects.toMatchObject(
      FORBIDDEN,
    );
  });

  it('no ven la sorpresa ni a quien la toca', async () => {
    const { uc } = setup();
    const v = await uc.view(couple, W);
    expect(v.dj?.name).toBe('DJ Sol');
    expect(JSON.stringify(v)).not.toMatch(/Sorpresa|Coro/);
  });

  it('en los momentos de siempre no se cambia el nombre', async () => {
    const { uc, saveUsualMoment } = setup();
    await uc.saveMoment(couple, W, 'CEREMONY', { name: 'X', song: ' Canon ' });
    expect(saveUsualMoment).toHaveBeenCalledWith(W, 'CEREMONY', {
      song: 'Canon',
    });
    await expect(uc.addMoment(couple, W, { name: ' ' })).rejects.toMatchObject(
      INVALID,
    );
    await expect(
      uc.addMoment(couple, W, { name: 'Ramo', itemId: 'Sorpresa' }),
    ).rejects.toMatchObject(INVALID);
  });
});

describe('la organización', () => {
  it('ve la lista y comparte el enlace; quien solo mira, no lo ve', async () => {
    const { uc, ask } = setup();
    await ask('g1', 'Una', { note: 'Secreto' });
    await uc.acceptSongs(couple, W, ['s1']);
    const v = await uc.teamView(planner, W);
    expect(v.dj?.url).toBe('https://unaly.test/proveedor#tok');
    expect(v.songs).toHaveLength(1);
    expect(JSON.stringify(v)).not.toContain('Secreto');
    const seen = await uc.teamView(viewer, W);
    expect(seen).toMatchObject({ canShare: false, dj: { url: null } });
    for (const a of [couple, venue])
      await expect(uc.teamView(a, W)).rejects.toMatchObject(FORBIDDEN);
  });

  it('recuerda a los novios lo que falta, una vez al día', async () => {
    const { uc, remind } = setup();
    await uc.remind(planner, W, BEFORE);
    await uc.remind(planner, W, new Date(BEFORE.getTime() + 3_600_000));
    expect(remind).toHaveBeenCalledTimes(1);
    await uc.remind(planner, W, new Date(BEFORE.getTime() + 86_400_000));
    expect(remind).toHaveBeenCalledTimes(2);
    await expect(uc.remind(viewer, W, BEFORE)).rejects.toMatchObject(FORBIDDEN);
  });
});

describe('el DJ', () => {
  it('recibe las peticiones; los demás proveedores, nada', async () => {
    const { uc, ask } = setup({ openAtParty: true, banned: ['Paquito'] });
    await ask('g1', 'Una');
    await uc.acceptSongs(couple, W, ['s1']);
    // En la fiesta van directas: es lo que dice ese ajuste.
    await ask('g2', 'Dos', { note: 'Va por ti' }, PARTY);
    const v = await uc.forSupplier(W, 'dj');
    expect(v).toMatchObject({ isDj: true, banned: ['Paquito'] });
    expect(v?.songs?.map((s) => [s.title, s.liveAt])).toEqual([
      ['Dos', PARTY],
      ['Una', null],
    ]);
    expect(v?.songs?.[0].notes).toEqual([
      { who: 'Grupo g2', text: 'Va por ti' },
    ]);
    expect(await uc.forSupplier(W, 'foto')).toBeNull();
    expect(await uc.forSupplier(W, 'coro')).toBeNull();
  });

  it('solo él marca lo que ha sonado', async () => {
    const { uc, ask } = setup();
    await ask('g1', 'Una');
    await uc.acceptSongs(couple, W, ['s1']);
    await uc.played(W, 'dj', 's1', true, PARTY);
    expect((await uc.forSupplier(W, 'dj'))?.songs?.[0].played).toBe(true);
    await expect(
      uc.played(W, 'coro', 's1', false, PARTY),
    ).rejects.toMatchObject(INVALID);
  });
});
