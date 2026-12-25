import { randomUUID } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import type { StoragePort } from '../../../storage/application/ports/storage.port';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type { AlbumDownloadTokenService } from '../../infrastructure/http/album-download-token.service';
import type {
  Album,
  AlbumPhoto,
  AlbumPhotoFilter,
  NewAlbumPhoto,
  WeddingAlbumRepositoryPort,
} from '../ports/wedding-album-repository.port';
import type { WeddingRepositoryPort } from '../ports/wedding-repository.port';
import type { WeddingLegalRepositoryPort } from '../ports/wedding-legal-repository.port';
import { AlbumEraser } from './album-eraser';
import { AlbumFiles } from './album-files';
import { AlbumUseCases } from './album.use-cases';
import { GuestAlbumUseCases } from './guest-album.use-cases';
import type { HistoryUseCases } from './history.use-cases';
import type { WeddingActorResolver } from './wedding-actor.resolver';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const DAY = d('2026-12-12');

const couple: WeddingActor = {
  userId: 'lucia',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: ['w'],
};
const planner: WeddingActor = {
  ...couple,
  userId: 'marta',
  planner: { read: true, write: true },
  coupleWeddingIds: [],
};
const venue: WeddingActor = {
  ...couple,
  userId: 'finca',
  venues: [{ venueId: 'v', role: 'MANAGER' }],
  coupleWeddingIds: [],
};

const JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe1, 0, 8, 69, 120, 105, 102, 0, 0, 0xff, 0xc0, 0, 7, 8, 4,
  0, 3, 0, 0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9,
]);

/** Repositorio en memoria: lo justo para probar las reglas. */
class FakeAlbums {
  album: Album | null = null;
  guests: { id: string; albumId: string; name: string; hash: string }[] = [];
  rows: (AlbumPhoto & { clientId: string })[] = [];

  find = () => Promise.resolve(this.album);
  findByToken = (t: string) =>
    Promise.resolve(this.album?.token === t ? this.album : null);
  ensure = (weddingId: string, token: string) => {
    this.album ??= {
      id: 'album',
      weddingId,
      token,
      acceptsPhotos: true,
      reviewFirst: false,
      guestsSeeAll: true,
      plannerAccessAt: null,
      reviewNoticeAt: null,
      monthNoticeAt: null,
      weekNoticeAt: null,
      purgedAt: null,
    };
    return Promise.resolve(this.album);
  };
  update = (_: string, data: Partial<Album>) =>
    Promise.resolve((this.album = { ...this.album!, ...data }));
  findGuest = (albumId: string, hash: string) =>
    Promise.resolve(
      this.guests.find((g) => g.hash === hash && g.albumId === albumId) ?? null,
    );
  createGuest = (albumId: string, name: string, hash: string) => {
    const g = { id: randomUUID(), albumId, name, hash };
    this.guests.push(g);
    return Promise.resolve(g);
  };
  renameGuest = (id: string, name: string) => {
    this.guests.find((g) => g.id === id)!.name = name;
    return Promise.resolve();
  };
  countGuests = () => Promise.resolve(this.guests.length);
  findPhoto = (_: string, id: string) =>
    Promise.resolve(this.rows.find((p) => p.id === id) ?? null);
  findUploaded = (guestId: string, clientId: string) =>
    Promise.resolve(
      this.rows.find(
        (p) => p.guest.id === guestId && p.clientId === clientId,
      ) ?? null,
    );
  createPhoto = (data: NewAlbumPhoto) => {
    const p = {
      ...data,
      guest: this.guests.find((g) => g.id === data.guestId)!,
      favorite: false,
      reportedById: null,
      createdAt: new Date(DAY.getTime() + this.rows.length * 1000),
    };
    this.rows.push(p);
    return Promise.resolve(p);
  };
  updatePhoto = (id: string, data: Partial<AlbumPhoto>) => {
    Object.assign(this.rows.find((p) => p.id === id)!, data);
    return Promise.resolve();
  };
  deletePhoto = (id: string) => {
    this.rows = this.rows.filter((p) => p.id !== id);
    return Promise.resolve();
  };
  private match = (f: AlbumPhotoFilter) =>
    this.rows.filter(
      (p) =>
        (!f.status || f.status.includes(p.status)) &&
        (f.favorite === undefined || p.favorite === f.favorite) &&
        (!f.guestId || p.guest.id === f.guestId) &&
        (!f.reportedById || p.reportedById === f.reportedById),
    );
  photos = (_: string, f: AlbumPhotoFilter) =>
    Promise.resolve({ items: this.match(f), nextCursor: null });
  countPhotos = (_: string, f: AlbumPhotoFilter) =>
    Promise.resolve(this.match(f).length);
  visibleOrder = () => Promise.resolve(this.match({ status: ['VISIBLE'] }));
  photosByIds = (_: string, ids: string[]) =>
    Promise.resolve(this.rows.filter((p) => ids.includes(p.id)));
  stats = () => {
    const n = (s: AlbumPhoto['status']) => this.match({ status: [s] }).length;
    return Promise.resolve({
      byStatus: {
        VISIBLE: n('VISIBLE'),
        PENDING: n('PENDING'),
        REPORTED: n('REPORTED'),
        HIDDEN: n('HIDDEN'),
      },
      favorites: 0,
      guests: 0,
      bytes: 0,
    });
  };
  claimReviewNotice = (_: string, before: Date, at: Date) => {
    const last = this.album!.reviewNoticeAt;
    if (last && last > before) return Promise.resolve(false);
    this.album!.reviewNoticeAt = at;
    return Promise.resolve(true);
  };
  claimDeletionNotice = (
    _: string,
    n: 'monthNoticeAt' | 'weekNoticeAt',
    at: Date,
  ) => {
    if (this.album![n]) return Promise.resolve(false);
    this.album![n] = at;
    return Promise.resolve(true);
  };
  expiring = () =>
    Promise.resolve(
      this.album && !this.album.purgedAt
        ? [{ ...this.album, weddingDate: DAY }]
        : [],
    );
  purge = (_: string, at: Date) => {
    this.guests = [];
    this.album!.purgedAt = at;
    return Promise.resolve();
  };
}

function setup() {
  const repo = new FakeAlbums();
  const disk = new Map<string, Buffer>();
  const storage = {
    put: ({ key, body }: { key: string; body: Buffer }) =>
      Promise.resolve(void disk.set(key, body)),
    get: (key: string) => Promise.resolve(disk.get(key)!),
    delete: (key: string) => Promise.resolve(void disk.delete(key)),
    getSignedUrl: (key: string) => Promise.resolve(`https://r2.test/${key}`),
  } as unknown as StoragePort;
  const config = {
    get: (k: string) =>
      ({
        RSVP_PUBLIC_URL: 'https://unaly.test/rsvp',
        MAGIC_LINK_APP_URL: 'https://app.test/acceso',
      })[k],
  } as unknown as ConfigService;
  const wedding = {
    id: 'w',
    title: 'Lucía & Marcos',
    partnerAName: 'Lucía',
    partnerBName: 'Marcos',
    date: DAY,
    status: 'BOOKED',
    venue: { id: 'v' },
    couple: [{ email: 'lucia@x.test' }, { email: 'marcos@x.test' }],
  };
  const weddings = {
    findById: (id: string) => Promise.resolve(id === 'w' ? wedding : null),
  } as unknown as WeddingRepositoryPort;
  const mailer = { send: jest.fn(() => Promise.resolve()) };
  const files = new AlbumFiles(storage, config);
  const albums = repo as unknown as WeddingAlbumRepositoryPort;
  const actors: Record<string, WeddingActor> = {
    lucia: couple,
    marta: planner,
  };
  const legal = { eraseCoupleLeft: jest.fn(() => Promise.resolve()) };
  const mine = new AlbumUseCases(
    albums,
    weddings,
    mailer,
    files,
    new AlbumEraser(
      albums,
      legal as unknown as WeddingLegalRepositoryPort,
      files,
    ),
    {
      issue: ({ userId }: { userId: string }) => userId,
      verify: (userId: string) => ({ weddingId: 'w', userId }),
    } as unknown as AlbumDownloadTokenService,
    {
      findUser: () => Promise.resolve({ email: 'quien@x.test' }),
      resolve: (id: string) => Promise.resolve(actors[id]),
    } as unknown as WeddingActorResolver,
    { record: () => Promise.resolve() } as unknown as HistoryUseCases,
    config,
  );
  const guests = new GuestAlbumUseCases(
    albums,
    weddings,
    mailer,
    files,
    config,
  );
  return { repo, disk, legal, mailer, mine, guests, wedding };
}

async function open() {
  const s = setup();
  await s.mine.view(couple, 'w');
  const token = s.repo.album!.token;
  const enter = async (name: string) =>
    (await s.guests.enter(token, '', name)).key;
  const upload = (key: string, clientId: string = randomUUID(), now = DAY) =>
    s.guests.upload(token, key, { clientId, photo: JPEG, thumb: JPEG }, now);
  const seen = async (key: string, view: 'ALL' | 'MINE' = 'ALL') =>
    (await s.guests.photos(token, key, view, { limit: 60 })).items;
  return { ...s, token, enter, upload, seen };
}

describe('álbum de los invitados', () => {
  it('se entra con un nombre y se sube sin la ubicación', async () => {
    const s = await open();
    const sofia = await s.enter('  Sofía   Ortega ');
    const pedro = await s.enter('Pedro');
    const p = await s.upload(sofia);
    expect(p).toMatchObject({
      by: 'Sofía Ortega',
      mine: true,
      state: 'PUBLISHED',
    });
    expect([...s.disk.values()].every((b) => !b.includes('Exif'))).toBe(true);
    expect(await s.seen(pedro)).toMatchObject([{ id: p.id, mine: false }]);
    expect(await s.seen(pedro, 'MINE')).toEqual([]);
    await expect(s.seen('otra-clave')).rejects.toThrow('Escribe tu nombre');
    await expect(s.guests.view('mal', '')).rejects.toThrow('no es válido');
  });

  it('el mismo envío dos veces no duplica la foto', async () => {
    const s = await open();
    const key = await s.enter('Sofía');
    const id = randomUUID();
    const first = await s.upload(key, id);
    expect((await s.upload(key, id)).id).toBe(first.id);
    expect(s.repo.rows).toHaveLength(1);
    expect(s.disk.size).toBe(2);
  });

  it('cerrado o fuera de plazo no entra ninguna, pero sí la que ya estaba', async () => {
    const s = await open();
    const key = await s.enter('Sofía');
    const id = randomUUID();
    await s.upload(key, id);
    const late = d('2027-02-01');
    await expect(s.upload(key, randomUUID(), late)).rejects.toThrow(
      'ya no acepta',
    );
    await expect(s.upload(key, id, late)).resolves.toBeDefined();
    await s.mine.update(couple, 'w', { acceptsPhotos: false });
    await expect(s.upload(key)).rejects.toThrow('ya no acepta');
  });

  it('con revisión, nadie más la ve hasta que la publican', async () => {
    const s = await open();
    await s.mine.update(couple, 'w', { reviewFirst: true });
    const sofia = await s.enter('Sofía');
    const pedro = await s.enter('Pedro');
    const p = await s.upload(sofia);
    expect(await s.seen(pedro)).toEqual([]);
    await expect(s.guests.download(s.token, pedro, p.id)).rejects.toThrow();
    expect(await s.seen(sofia, 'MINE')).toMatchObject([{ state: 'WAITING' }]);
    await s.mine.updatePhoto(couple, 'w', p.id, { visible: true });
    expect(await s.seen(pedro)).toHaveLength(1);
  });

  it('si cada uno ve solo las suyas, las demás no salen ni por su id', async () => {
    const s = await open();
    const sofia = await s.enter('Sofía');
    const pedro = await s.enter('Pedro');
    const p = await s.upload(sofia);
    await s.mine.update(couple, 'w', { guestsSeeAll: false });
    expect(await s.seen(pedro)).toEqual([]);
    expect(await s.seen(sofia)).toHaveLength(1);
    await expect(s.guests.download(s.token, pedro, p.id)).rejects.toThrow();
    await expect(
      s.guests.requestRemoval(s.token, pedro, p.id),
    ).rejects.toThrow();
  });

  it('pedir que se quite la oculta para todos y avisa sin decir quién', async () => {
    const s = await open();
    const sofia = await s.enter('Sofía');
    const pedro = await s.enter('Pedro Secreto');
    const p = await s.upload(sofia);
    const q = await s.upload(sofia);
    await s.guests.requestRemoval(s.token, pedro, p.id, DAY);
    await s.guests.requestRemoval(s.token, pedro, q.id, DAY);
    expect(await s.seen(sofia)).toEqual([]);
    // Un email a cada uno, no uno por foto.
    expect(s.mailer.send).toHaveBeenCalledTimes(2);
    const review = await s.mine.photos(couple, 'w', {
      view: 'REVIEW',
      limit: 9,
    });
    expect(review.items).toHaveLength(2);
    expect(JSON.stringify([review, s.mailer.send.mock.calls])).not.toContain(
      'Pedro',
    );

    await s.mine.updatePhoto(couple, 'w', p.id, { visible: true });
    expect(await s.seen(pedro)).toHaveLength(1);
    await expect(s.guests.requestRemoval(s.token, pedro, p.id)).rejects.toThrow(
      'han dejado la foto',
    );
  });

  it('cada uno borra solo las suyas, y se borra el fichero', async () => {
    const s = await open();
    const sofia = await s.enter('Sofía');
    const pedro = await s.enter('Pedro');
    const p = await s.upload(sofia);
    await expect(s.guests.remove(s.token, pedro, p.id)).rejects.toThrow();
    expect(s.disk.size).toBe(2);
    await s.guests.remove(s.token, sofia, p.id);
    expect(s.disk.size).toBe(0);
  });

  it('al cambiar el enlace, el de antes no abre y el móvil sigue siendo quien era', async () => {
    const s = await open();
    const sofia = await s.enter('Sofía');
    const { url } = await s.mine.changeLink(couple, 'w');
    await expect(s.guests.view(s.token, sofia)).rejects.toThrow('no es válido');
    const view = await s.guests.view(url.split('#')[1].toUpperCase(), sofia);
    expect(view.me?.name).toBe('Sofía');
  });
});

describe('álbum para los novios y la organización', () => {
  it('la organización no ve ni descarga fotos sin permiso, y la finca nada', async () => {
    const s = await open();
    const p = await s.upload(await s.enter('Sofía'));
    const ask = () => s.mine.photos(planner, 'w', { view: 'ALL', limit: 9 });
    expect(await s.mine.view(planner, 'w')).toMatchObject({
      canSeePhotos: false,
      photos: 1,
    });
    await expect(ask()).rejects.toThrow('No tienes permiso');
    await expect(s.mine.downloadPhoto(planner, 'w', p.id)).rejects.toThrow();
    await expect(s.mine.requestDownload(planner, 'w')).rejects.toThrow();
    await expect(s.mine.view(venue, 'w')).rejects.toThrow('No tienes permiso');

    await s.mine.update(couple, 'w', { plannerAccess: true });
    expect((await ask()).items).toHaveLength(1);
    // Mirar, sí; decidir, no.
    await expect(
      s.mine.updatePhoto(planner, 'w', p.id, { visible: false }),
    ).rejects.toThrow('No tienes permiso');
    await expect(
      s.mine.photos(planner, 'w', { view: 'HIDDEN', limit: 9 }),
    ).rejects.toThrow('No tienes permiso');
    await expect(
      s.mine.update(planner, 'w', { plannerAccess: true }),
    ).rejects.toThrow('No tienes permiso');

    // Al quitar el permiso, el enlace del email tampoco vale.
    await expect(s.mine.download('marta')).resolves.toMatchObject({
      photos: 1,
    });
    await s.mine.update(couple, 'w', { plannerAccess: false });
    await expect(s.mine.download('marta')).rejects.toThrow();
  });

  it('el ZIP lleva las que se ven, no las ocultas', async () => {
    const s = await open();
    const key = await s.enter('Sofía');
    const a = await s.upload(key);
    const hidden = await s.upload(key);
    const b = await s.upload(key);
    await s.mine.updatePhoto(couple, 'w', hidden.id, { visible: false });
    const { parts } = await s.mine.download('lucia');
    expect(parts).toEqual([{ start: 1, count: 2, from: a.id, to: b.id }]);
    const zip = await s.mine.zip('lucia', a.id, b.id);
    const chunks: Buffer[] = [];
    for await (const c of zip.body) chunks.push(c);
    const all = Buffer.concat(chunks).toString('latin1');
    expect(all.split('PK\x03\x04')).toHaveLength(3);
    expect(all).toContain('PK\x05\x06');
  });

  it('avisa, y a los seis meses borra ficheros, fotos e invitados', async () => {
    const s = await open();
    await s.upload(await s.enter('Sofía'));
    const run = (day: string) => s.mine.expire(d(day));
    await run('2027-04-01');
    expect(s.mailer.send).toHaveBeenCalledTimes(0);
    await run('2027-05-14');
    await run('2027-05-15');
    expect(s.mailer.send).toHaveBeenCalledTimes(2);
    await run('2027-06-05');
    await run('2027-06-11');
    expect(s.mailer.send).toHaveBeenCalledTimes(4);
    expect(s.disk.size).toBe(2);
    expect(s.legal.eraseCoupleLeft).not.toHaveBeenCalled();
    await run('2027-06-12');
    expect(s.legal.eraseCoupleLeft).toHaveBeenCalledWith('w');
    expect(s.disk.size).toBe(0);
    expect(s.repo.rows).toEqual([]);
    expect(s.repo.guests).toEqual([]);
    await expect(s.guests.view(s.token, '')).rejects.toThrow('no es válido');
  });

  it('si el aviso no sale, se reintenta y no se borra nada', async () => {
    const s = await open();
    await s.upload(await s.enter('Sofía'));
    s.mailer.send.mockRejectedValueOnce(new Error('correo caído'));
    await s.mine.expire(d('2027-06-20'));
    expect(s.repo.album!.weekNoticeAt).toBeNull();
    await s.mine.expire(d('2027-06-21'));
    await s.mine.expire(d('2027-06-27'));
    expect(s.disk.size).toBe(2);
    await s.mine.expire(d('2027-06-28'));
    expect(s.disk.size).toBe(0);
  });
});
