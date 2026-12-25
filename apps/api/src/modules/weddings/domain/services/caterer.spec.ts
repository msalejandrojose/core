import { catererCanOpen, catererSection } from './caterer';
import { factsOf, type DeliveryData } from './deliveries';
import { canSeeGuests } from './guests';
import { normalizeNewThread, roleInThread } from './operations';
import {
  canSeeWedding,
  profilesOf,
  weddingScopeOf,
  type WeddingActor,
} from './wedding-actor';

const NOW = new Date('2027-05-10T10:00:00Z');
const ana: WeddingActor = {
  userId: 'ana',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: [],
  catererIds: ['sabores'],
};
const day = (d: string) => new Date(`${d}T00:00:00Z`);

describe('catering: acceso', () => {
  const w = {
    caterer: { id: 'sabores' },
    status: 'BOOKED' as const,
    date: day('2027-06-26'),
  };

  it('es un perfil propio y no abre las rutas generales de la boda', () => {
    expect(profilesOf(ana)).toEqual(['CATERER']);
    expect(weddingScopeOf(ana)).toEqual({
      all: false,
      venueIds: [],
      weddingIds: [],
    });
    const ref = { id: 'w1', venueId: 'v1' };
    expect(canSeeWedding(ana, ref)).toBe(false);
    expect(canSeeGuests(ana, ref)).toBe(false);
  });

  it('solo ve las bodas confirmadas que lleva', () => {
    expect(catererCanOpen(ana, w, NOW)).toBe(true);
    expect(catererCanOpen(ana, { ...w, date: null }, NOW)).toBe(true);
    expect(catererCanOpen(ana, { ...w, caterer: { id: 'otro' } }, NOW)).toBe(
      false,
    );
    expect(catererCanOpen(ana, { ...w, caterer: null }, NOW)).toBe(false);
    expect(catererCanOpen(ana, { ...w, status: 'INQUIRY' }, NOW)).toBe(false);
    expect(catererCanOpen(ana, { ...w, status: 'CANCELLED' }, NOW)).toBe(false);
  });

  it('deja de verla una semana después', () => {
    expect(catererCanOpen(ana, { ...w, date: day('2027-05-03') }, NOW)).toBe(
      true,
    );
    expect(catererCanOpen(ana, { ...w, date: day('2027-05-02') }, NOW)).toBe(
      false,
    );
  });
});

describe('catering: secciones', () => {
  const guest = (allergens: string[]) => ({
    id: 'g1',
    firstName: 'Luis',
    lastName: null,
    groupName: 'Luis',
    ageGroup: 'ADULT' as const,
    rsvpStatus: 'ATTENDING' as const,
    dietaryNotes: null,
    diet: null,
    isPregnant: false,
    severeAllergy: false,
    allergens: allergens.map((name) => ({ name })),
    menuId: null,
    tableId: null,
  });
  const data = (allergens: string[]): DeliveryData => ({
    guests: [guest(allergens)],
    menus: [],
    tables: [],
  });
  const facts = (allergens: string[]) => factsOf('ALLERGIES', data(allergens));

  it('es borrador hasta la primera entrega', () => {
    expect(catererSection('ALLERGIES', null, null, data([])).status).toBe(
      'DRAFT',
    );
    expect(
      catererSection(
        'ALLERGIES',
        { deliveredAt: null, snapshot: null },
        null,
        data([]),
      ).status,
    ).toBe('DRAFT');
  });

  it('entregada sin ver, vista, y cambiada después', () => {
    const d = { deliveredAt: NOW, snapshot: facts(['Gluten']) };
    expect(catererSection('ALLERGIES', d, null, data(['Gluten'])).status).toBe(
      'NEW',
    );
    expect(
      catererSection('ALLERGIES', d, facts(['Gluten']), data(['Gluten']))
        .status,
    ).toBe('SEEN');
    const changed = catererSection(
      'ALLERGIES',
      d,
      facts(['Gluten']),
      data(['Frutos secos']),
    );
    expect(changed.status).toBe('CHANGED');
    expect(changed.changes).toHaveLength(1);
  });

  it('que la finca lo haya visto no esconde el cambio al catering', () => {
    // La foto de la finca ya es la nueva; la del catering, la de antes.
    const d = { deliveredAt: NOW, snapshot: facts(['Frutos secos']) };
    expect(
      catererSection('ALLERGIES', d, facts(['Gluten']), data(['Frutos secos']))
        .status,
    ).toBe('CHANGED');
  });

  it('si la reabren la sigue viendo', () => {
    const d = { deliveredAt: null, snapshot: facts([]) };
    expect(catererSection('ALLERGIES', d, null, data([]))).toMatchObject({
      status: 'NEW',
      reopened: true,
    });
  });
});

describe('catering: mensajes', () => {
  const wedding = { id: 'w1', venueId: 'v1', catererId: 'sabores' };
  const planner: WeddingActor = {
    userId: 'org',
    planner: { read: true, write: true },
    venues: [],
    coupleWeddingIds: [],
  };
  const open = (actor: WeddingActor, over = {}) =>
    normalizeNewThread(actor, {
      wedding,
      venueId: null,
      includesVenue: true,
      includesCouple: true,
      ...over,
    });

  it('escribe a la organización, sin la finca ni los novios', () => {
    expect(open(ana)).toEqual({
      ok: true,
      thread: {
        weddingId: 'w1',
        venueId: null,
        includesVenue: false,
        includesCouple: false,
        catererId: 'sabores',
      },
    });
    expect(open({ ...ana, catererIds: ['otro'] }).ok).toBe(false);
  });

  it('la organización lo incluye solo si la boda tiene catering', () => {
    expect(open(planner, { includesCaterer: true })).toMatchObject({
      ok: true,
      thread: { catererId: 'sabores' },
    });
    expect(
      open(planner, {
        includesCaterer: true,
        wedding: { ...wedding, catererId: null },
      }).ok,
    ).toBe(false);
  });

  it('no entra en los hilos en los que no está', () => {
    const t = {
      weddingId: 'w1',
      venueId: 'v1',
      includesVenue: true,
      includesCouple: true,
    };
    expect(roleInThread(ana, t)).toBeNull();
    expect(roleInThread(ana, { ...t, catererId: 'sabores' })).toBe('CATERER');
  });
});
