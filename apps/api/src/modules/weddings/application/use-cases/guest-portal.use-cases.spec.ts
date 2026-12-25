/* eslint-disable @typescript-eslint/require-await -- dobles de prueba */
import type { ConfigService } from '@nestjs/config';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type { WeddingCateringRepositoryPort } from '../ports/wedding-catering-repository.port';
import type {
  Portal,
  PortalMoment,
  WeddingPortalRepositoryPort,
} from '../ports/wedding-portal-repository.port';
import type {
  WeddingDetail,
  WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import type { HistoryUseCases } from './history.use-cases';
import {
  GuestPortalUseCases,
  type PortalGuest,
} from './guest-portal.use-cases';

const NOW = new Date('2027-06-12T18:10:00Z');
const W = {
  id: 'w1',
  partnerAName: 'Lucía',
  partnerBName: 'Pablo',
  date: new Date('2027-06-12T00:00:00Z'),
  venue: { id: 'v1', name: 'El Olivar', city: 'Toledo' },
} as WeddingDetail;

const none = { userId: 'x', planner: { read: false, write: false } };
const couple: WeddingActor = {
  ...none,
  venues: [],
  coupleWeddingIds: ['w1'],
};
const venue: WeddingActor = {
  ...none,
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
  coupleWeddingIds: [],
};
const stranger: WeddingActor = { ...none, venues: [], coupleWeddingIds: [] };
const reader: WeddingActor = {
  userId: 'r',
  planner: { read: true, write: false },
  venues: [],
  coupleWeddingIds: [],
};

const moment = (id: string, hour: string, x: Partial<PortalMoment> = {}) => ({
  id,
  title: id,
  startsAt: new Date(`2027-06-12T${hour}:00Z`),
  endsAt: null,
  startedAt: null,
  finishedAt: null,
  delayMin: 0,
  space: 'Jardín',
  location: null,
  visibleToCouple: true,
  visibleToGuests: true,
  ...x,
});

const dish = (name: string, course: string, allergen?: string) => ({
  name,
  course,
  description: null,
  allergens: allergen ? [{ id: allergen, code: allergen, name: allergen }] : [],
});
const menu = {
  id: 'm1',
  name: 'Menú Olivar',
  kind: 'ADULT',
  pricePerPersonCents: 12_345,
  description: 'Margen interno',
  dishes: [dish('Tarta', 'DESSERT', 'huevo'), dish('Crema', 'STARTER')],
};

const texts: Portal = {
  showMenu: true,
  showTables: true,
  dressCode: 'Cóctel',
  transport: null,
  lodging: null,
  gifts: 'ES00 1234',
  other: null,
  contactName: 'Marta',
  contactPhone: '600 111 222',
};

const guest = (x: Partial<PortalGuest> = {}): PortalGuest => ({
  id: 'g',
  rsvpStatus: 'ATTENDING',
  menuId: 'm1',
  tableId: 't1',
  ...x,
});

function setup(portal: Portal | null = texts, moments: PortalMoment[] = []) {
  const update = jest.fn(async () => undefined);
  const setMoments = jest.fn(async () => undefined);
  const repo = {
    find: async () => portal,
    previewToken: async () => 'demo',
    weddingIdByPreview: async () => null,
    moments: async () => moments,
    publishedSlug: async () => null,
    place: async () => ({
      name: 'El Olivar',
      address: 'Camino Viejo 3, Toledo',
      city: 'Toledo',
      latitude: null,
      longitude: null,
    }),
    update,
    setMoments,
  } satisfies WeddingPortalRepositoryPort;
  const seat = (over: object) => ({
    rsvpStatus: 'ATTENDING',
    ageGroup: 'ADULT',
    menuId: null,
    tableId: null,
    ...over,
  });
  const catering = {
    listMenus: async () => [menu],
    listTables: async () => [{ id: 't1', name: 'Mesa 4' }],
    listSeatGuests: async () => [
      seat({ menuId: 'm1', tableId: 't1' }),
      seat({}),
      seat({ ageGroup: 'BABY' }),
      seat({ rsvpStatus: 'DECLINED' }),
    ],
  } as unknown as WeddingCateringRepositoryPort;
  const weddings = {
    findById: async (id: string) => (id === 'w1' ? W : null),
  } as unknown as WeddingRepositoryPort;
  const config = {
    get: (k: string) =>
      k === 'RSVP_PUBLIC_URL' ? 'https://bodas.test/rsvp' : undefined,
  } as unknown as ConfigService;
  return {
    uc: new GuestPortalUseCases(repo, catering, weddings, config, {
      record: jest.fn(),
    } as unknown as HistoryUseCases),
    update,
    setMoments,
  };
}

describe('lo que ve el invitado', () => {
  it('quien viene ve su mesa y su menú, sin precios ni notas internas', async () => {
    const info = await setup().uc.info(W, [guest()], NOW);
    expect(info!.attending).toMatchObject({
      gifts: 'ES00 1234',
      guests: [{ id: 'g', menuId: 'm1', table: 'Mesa 4' }],
    });
    expect(info!.attending!.menus[0].courses.map((c) => c.course)).toEqual([
      'STARTER',
      'DESSERT',
    ]);
    expect(JSON.stringify(info)).not.toMatch(/12345|Margen/);
    expect(info!.address).toBe('Camino Viejo 3, Toledo');
    expect(info!.contact!.whatsappUrl).toBe('https://wa.me/34600111222');
  });

  it('sin publicar, ni mesa ni menú', async () => {
    const hidden = { ...texts, showMenu: false, showTables: false };
    for (const p of [hidden, null]) {
      const info = await setup(p).uc.info(W, [guest()], NOW);
      expect(info!.attending).toMatchObject({
        menus: [],
        guests: [{ menuId: null, table: null }],
      });
      expect(JSON.stringify(info)).not.toMatch(/Mesa 4|Olivar"|Crema/);
    }
  });

  it('sin confirmar ve lo práctico, pero no regalo, mesa ni menú', async () => {
    const info = await setup().uc.info(
      W,
      [guest({ rsvpStatus: 'PENDING' })],
      NOW,
    );
    expect(info!.dressCode).toBe('Cóctel');
    expect(info!.attending).toBeNull();
  });

  it('si no viene nadie, o la boda ya pasó, nada', async () => {
    const { uc } = setup();
    const no = guest({ rsvpStatus: 'DECLINED' });
    expect(await uc.info(W, [no, no], NOW)).toBeNull();
    expect(
      await uc.info(W, [guest()], new Date('2027-06-15T00:00:00Z')),
    ).toBeNull();
    const some = await uc.info(W, [no, guest({ id: 'h' })], NOW);
    expect(some!.attending!.guests.map((g) => g.id)).toEqual(['h']);
  });

  it('solo los momentos para invitados, con la hora movida y sin sorpresas', async () => {
    const info = await setup(texts, [
      moment('Cóctel', '18:00', { delayMin: 20 }),
      moment('Montaje', '10:00', { visibleToGuests: false }),
      moment('Sorpresa', '20:00', { visibleToCouple: false }),
      moment('Autobús', '16:00', { space: null, location: 'Zocodover' }),
    ]).uc.info(W, [guest()], NOW);
    expect(info!.moments.map((m) => m.title)).toEqual(['Autobús', 'Cóctel']);
    // Tarde y sin marcar: para el invitado está pendiente, sin más.
    expect(info!.moments[0]).toMatchObject({ state: 'PENDING' });
    expect(info!.moments[0].mapUrl).toContain('Zocodover%2C%20Toledo');
    expect(info!.moments[1].mapUrl).toBeNull();
    expect(info!.moments[1].startsAt.toISOString()).toContain('T18:20');
  });
});

describe('lo que se publica', () => {
  it('cuenta lo que falta entre los que vienen', async () => {
    const s = await setup().uc.settings(couple, 'w1');
    expect(s).toMatchObject({
      canEdit: true,
      previewUrl: 'https://bodas.test/rsvp?t=demo',
      attending: 3,
      withoutMenu: 1,
      withoutTable: 2,
    });
  });

  it('los novios no se enteran por aquí de una sorpresa', async () => {
    const { uc } = setup(texts, [
      moment('Baile', '22:00'),
      moment('Sorpresa', '20:00', { visibleToCouple: false }),
    ]);
    const s = await uc.settings(couple, 'w1');
    expect(s.moments.map((m) => m.title)).toEqual(['Baile']);
  });

  it('solo guarda lo que llega; vacío es quitarlo', async () => {
    const { uc, update, setMoments } = setup();
    await uc.update(couple, 'w1', { gifts: '  ', dressCode: ' Gala ' });
    expect(update).toHaveBeenCalledWith('w1', {
      gifts: null,
      dressCode: 'Gala',
    });
    await uc.update(couple, 'w1', { moments: [{ id: 'a', visible: true }] });
    expect(update).toHaveBeenCalledTimes(1);
    expect(setMoments).toHaveBeenCalledTimes(1);
  });

  it('la finca no lo ve; quien solo lee no lo cambia; otra boda, ni existe', async () => {
    const { uc } = setup();
    await expect(uc.settings(venue, 'w1')).rejects.toMatchObject({
      code: 'WEDDING_FORBIDDEN',
    });
    await expect(uc.settings(stranger, 'w1')).rejects.toMatchObject({
      code: 'WEDDING_NOT_FOUND',
    });
    expect((await uc.settings(reader, 'w1')).canEdit).toBe(false);
    await expect(
      uc.update(reader, 'w1', { showMenu: true }),
    ).rejects.toMatchObject({ code: 'WEDDING_FORBIDDEN' });
  });
});
