/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/unbound-method -- dobles de prueba con jest.fn */
// pdfkit trae módulos ESM que jest no carga; el PDF se mira en la app.
jest.mock('../../infrastructure/pdf/seating-pdf', () => ({
  renderSeatingPdf: jest.fn(() => Promise.resolve(Buffer.from('%PDF'))),
}));

import {
  allergenConflicts,
  autoAssignMenus,
  canArrangeGuests,
  canEditWeddingMenus,
} from '../../domain/services/menus';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  SeatGuest,
  Table,
  WeddingCateringRepositoryPort,
} from '../ports/wedding-catering-repository.port';
import type {
  WeddingDetail,
  WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import type { WeddingVenueRepositoryPort } from '../ports/wedding-venue-repository.port';
import { renderSeatingPdf } from '../../infrastructure/pdf/seating-pdf';
import { SeatingUseCases } from './seating.use-cases';
import type { HistoryUseCases } from './history.use-cases';

const WEDDING = 'w1';
const planner: WeddingActor = {
  userId: 'admin',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};
const couple: WeddingActor = {
  userId: 'novia',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: [WEDDING],
};
const manager: WeddingActor = {
  userId: 'gerente',
  planner: { read: false, write: false },
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
  coupleWeddingIds: [],
};
const staff: WeddingActor = {
  ...manager,
  venues: [{ venueId: 'v1', role: 'STAFF' }],
};

describe('reglas de menús', () => {
  it('menús de la boda: organizador y gerente de la finca, no novios ni personal', () => {
    expect(canEditWeddingMenus(planner, { id: WEDDING, venueId: 'v1' })).toBe(
      true,
    );
    expect(canEditWeddingMenus(manager, { id: WEDDING, venueId: 'v1' })).toBe(
      true,
    );
    expect(canEditWeddingMenus(manager, { id: WEDDING, venueId: 'v2' })).toBe(
      false,
    );
    expect(canEditWeddingMenus(staff, { id: WEDDING, venueId: 'v1' })).toBe(
      false,
    );
    expect(canEditWeddingMenus(couple, { id: WEDDING, venueId: 'v1' })).toBe(
      false,
    );
  });

  it('sentar y asignar menú: organizador y novios, no la finca', () => {
    expect(canArrangeGuests(planner, WEDDING)).toBe(true);
    expect(canArrangeGuests(couple, WEDDING)).toBe(true);
    expect(canArrangeGuests(couple, 'otra')).toBe(false);
    expect(canArrangeGuests(manager, WEDDING)).toBe(false);
  });

  it('detecta los platos con alérgenos del invitado', () => {
    const menuDishes = [
      { name: 'Croquetas', allergenIds: ['gluten', 'leche'] },
      { name: 'Lubina', allergenIds: ['pescado'] },
      { name: 'Sorbete', allergenIds: [] },
    ];
    expect(
      allergenConflicts({ guestAllergenIds: ['gluten'], menuDishes }),
    ).toEqual(['Croquetas']);
    expect(allergenConflicts({ guestAllergenIds: [], menuDishes })).toEqual([]);
  });

  it('auto-asigna por edad y dieta sin tocar a quien ya tiene menú', () => {
    const menus = [
      { id: 'adulto', kind: 'ADULT' as const },
      { id: 'infantil', kind: 'CHILD' as const },
      { id: 'veg', kind: 'VEGETARIAN' as const },
    ];
    const g = (
      id: string,
      over: Partial<Parameters<typeof autoAssignMenus>[0][number]> = {},
    ) => ({
      id,
      ageGroup: 'ADULT' as const,
      menuId: null,
      rsvpStatus: 'ATTENDING' as const,
      dietaryNotes: null,
      diet: null,
      ...over,
    });
    const res = autoAssignMenus(
      [
        g('a'),
        g('niño', { ageGroup: 'CHILD' }),
        g('bebé', { ageGroup: 'BABY' }),
        g('vegana', { dietaryNotes: 'Vegana' }),
        g('ya', { menuId: 'adulto' }),
        g('no', { rsvpStatus: 'DECLINED' }),
      ],
      menus,
    );
    expect(res).toEqual([
      { guestId: 'a', menuId: 'adulto' },
      { guestId: 'niño', menuId: 'infantil' },
      { guestId: 'vegana', menuId: 'veg' },
    ]);
  });
});

describe('SeatingUseCases.seat', () => {
  const table = (over: Partial<Table> = {}): Table => ({
    id: 't1',
    weddingId: WEDDING,
    spaceId: null,
    name: 'Mesa 1',
    number: 1,
    shape: 'ROUND',
    seats: 2,
    minSeats: null,
    freeSeating: false,
    isHeadTable: false,
    posX: 0,
    posY: 0,
    rotation: 0,
    ...over,
  });
  const guest = (id: string, over: Partial<SeatGuest> = {}): SeatGuest => ({
    id,
    groupId: 'g1',
    groupName: 'Familia García',
    firstName: id,
    lastName: null,
    ageGroup: 'ADULT',
    rsvpStatus: 'ATTENDING',
    dietaryNotes: null,
    diet: null,
    isPregnant: false,
    severeAllergy: false,
    allergens: [],
    menuId: null,
    tableId: null,
    seatNumber: null,
    ...over,
  });

  function setup(guests: SeatGuest[], tables: Table[] = [table()]) {
    const catering = {
      listTables: jest.fn(async () => tables),
      listSeatGuests: jest.fn(async () => guests),
      applySeating: jest.fn(async () => undefined),
      findTable: jest.fn(async (id: string) => tables.find((t) => t.id === id)),
      updateTable: jest.fn(async (id: string, data: Partial<Table>) => ({
        ...tables.find((t) => t.id === id)!,
        ...data,
      })),
    } as unknown as WeddingCateringRepositoryPort;
    const weddings = {
      findById: jest.fn(
        async () => ({ id: WEDDING, venue: null }) as unknown as WeddingDetail,
      ),
    } as unknown as WeddingRepositoryPort;
    const venues = {
      listSpaces: jest.fn(async () => []),
    } as unknown as WeddingVenueRepositoryPort;
    const history = { record: jest.fn() } as unknown as HistoryUseCases;
    return {
      uc: new SeatingUseCases(catering, weddings, venues, history),
      catering,
    };
  }

  it('sienta en la primera silla libre', async () => {
    const { uc, catering } = setup([
      guest('ana', { tableId: 't1', seatNumber: 1 }),
      guest('luis'),
    ]);
    await uc.seat(planner, WEDDING, [
      { guestId: 'luis', tableId: 't1', seatNumber: null },
    ]);
    expect(catering.applySeating).toHaveBeenCalledWith([
      { guestId: 'luis', tableId: 't1', seatNumber: 2 },
    ]);
  });

  it('no deja pasar del aforo de la mesa', async () => {
    const { uc } = setup([
      guest('ana', { tableId: 't1', seatNumber: 1 }),
      guest('eva', { tableId: 't1', seatNumber: 2 }),
      guest('luis'),
    ]);
    await expect(
      uc.seat(planner, WEDDING, [
        { guestId: 'luis', tableId: 't1', seatNumber: null },
      ]),
    ).rejects.toThrow('no caben 3');
  });

  it('no deja dos personas en la misma silla', async () => {
    const { uc } = setup([
      guest('ana', { tableId: 't1', seatNumber: 1 }),
      guest('luis'),
    ]);
    await expect(
      uc.seat(couple, WEDDING, [
        { guestId: 'luis', tableId: 't1', seatNumber: 1 },
      ]),
    ).rejects.toThrow('ya está ocupada');
  });

  it('cambia de sitio a dos personas de mesas llenas', async () => {
    const { uc, catering } = setup(
      [
        guest('ana', { tableId: 't1', seatNumber: 1 }),
        guest('luis', { tableId: 't2', seatNumber: 1 }),
      ],
      [table({ seats: 1 }), table({ id: 't2', name: 'Mesa 2', seats: 1 })],
    );
    await uc.seat(planner, WEDDING, [
      { guestId: 'ana', tableId: 't2', seatNumber: 1 },
      { guestId: 'luis', tableId: 't1', seatNumber: 1 },
    ]);
    expect(catering.applySeating).toHaveBeenCalledWith([
      { guestId: 'ana', tableId: 't2', seatNumber: 1 },
      { guestId: 'luis', tableId: 't1', seatNumber: 1 },
    ]);
  });

  it('el mínimo de una mesa no pasa del máximo, aunque se cambie solo uno', async () => {
    const { uc, catering } = setup([], [table({ seats: 12, minSeats: 7 })]);
    await expect(uc.updateTable(planner, 't1', { seats: 6 })).rejects.toThrow(
      'El mínimo',
    );
    await expect(
      uc.updateTable(planner, 't1', { minSeats: 13 }),
    ).rejects.toThrow('El mínimo');
    await uc.updateTable(planner, 't1', { seats: 6, minSeats: null });
    expect(catering.updateTable).toHaveBeenCalledWith('t1', {
      seats: 6,
      minSeats: null,
    });
  });

  it('en una mesa de sitio libre no se asigna silla, pero cuenta el aforo', async () => {
    const libre = table({ freeSeating: true });
    const { uc, catering } = setup([guest('ana'), guest('luis')], [libre]);
    await uc.seat(planner, WEDDING, [
      { guestId: 'ana', tableId: 't1', seatNumber: 2 },
      { guestId: 'luis', tableId: 't1', seatNumber: null },
    ]);
    expect(catering.applySeating).toHaveBeenCalledWith([
      { guestId: 'ana', tableId: 't1', seatNumber: null },
      { guestId: 'luis', tableId: 't1', seatNumber: null },
    ]);
    const llena = setup(
      [
        guest('ana', { tableId: 't1' }),
        guest('eva', { tableId: 't1' }),
        guest('luis'),
      ],
      [libre],
    );
    await expect(
      llena.uc.seat(planner, WEDDING, [
        { guestId: 'luis', tableId: 't1', seatNumber: null },
      ]),
    ).rejects.toThrow('no caben 3');
  });

  it('al cambiar entre sitio libre y asignado se quitan o se dan las sillas', async () => {
    const a = setup(
      [guest('ana', { tableId: 't1', seatNumber: 2 })],
      [table()],
    );
    await a.uc.updateTable(planner, 't1', { freeSeating: true });
    expect(a.catering.applySeating).toHaveBeenCalledWith([
      { guestId: 'ana', tableId: 't1', seatNumber: null },
    ]);
    const b = setup(
      [guest('ana', { tableId: 't1' }), guest('eva', { tableId: 't1' })],
      [table({ freeSeating: true })],
    );
    await b.uc.updateTable(planner, 't1', { freeSeating: false });
    expect(b.catering.applySeating).toHaveBeenCalledWith([
      { guestId: 'ana', tableId: 't1', seatNumber: 1 },
      { guestId: 'eva', tableId: 't1', seatNumber: 2 },
    ]);
    await b.uc.updateTable(planner, 't1', { posX: 4 });
    expect(b.catering.applySeating).toHaveBeenCalledTimes(1);
  });

  it('imprime sin quien ha dicho que no, y las alergias solo a quien las ve', async () => {
    const { uc } = setup([
      guest('ana', { tableId: 't1' }),
      guest('eva', { rsvpStatus: 'DECLINED' }),
    ]);
    const { name } = await uc.pdf(planner, WEDDING, true);
    expect(name).toMatch(/^Mesas .*\.pdf$/);
    const printed = jest.mocked(renderSeatingPdf).mock.lastCall![0];
    expect(printed.guests.map((g) => g.id)).toEqual(['ana']);
    expect(printed.needs).toBe(true);

    const blind: WeddingActor = {
      ...planner,
      planner: { ...planner.planner, blocked: ['diets'] },
    };
    await expect(uc.pdf(blind, WEDDING, true)).rejects.toThrow();
    await expect(uc.pdf(planner, WEDDING, false)).resolves.toBeDefined();
    await expect(setup([], []).uc.pdf(planner, WEDDING, true)).rejects.toThrow(
      'no hay mesas',
    );
  });

  it('la finca no puede sentar invitados', async () => {
    const { uc } = setup([guest('luis')]);
    await expect(uc.seat(planner, WEDDING, [])).resolves.toBeDefined();
    await expect(
      uc.seat({ ...planner, planner: { read: true, write: false } }, WEDDING, [
        { guestId: 'luis', tableId: 't1', seatNumber: null },
      ]),
    ).rejects.toThrow();
  });
});
