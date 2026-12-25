import {
  csvCell,
  guestChanges,
  catererHistoryScope,
  historyScope,
  type HistoryGuest,
} from './history';
import type { WeddingActor } from './wedding-actor';

const none = { read: false, write: false };
const actor = (over: Partial<WeddingActor>): WeddingActor => ({
  userId: 'u',
  planner: none,
  venues: [],
  coupleWeddingIds: [],
  ...over,
});
const W = { id: 'w1', venueId: 'v1' };

const pedro: HistoryGuest = {
  firstName: 'Pedro',
  lastName: 'Navarro',
  email: 'pedro@correo.es',
  phone: null,
  ageGroup: 'ADULT',
  rsvpStatus: 'PENDING',
  needsBus: false,
  notes: null,
  menuId: null,
  dietaryNotes: null,
  diet: null,
  isPregnant: false,
  severeAllergy: false,
  allergens: [],
};

describe('historyScope', () => {
  it('la finca ve lo que recibe, no los datos de la boda ni los accesos', () => {
    const scope = historyScope(
      actor({ venues: [{ venueId: 'v1', role: 'STAFF' }] }),
      W,
    )!;
    expect(scope.sections).toContain('DIET');
    expect(scope.sections).not.toContain('WEDDING');
    expect(scope.sections).not.toContain('ACCESS');
  });

  it('los novios no ven lo que hace la finca', () => {
    const scope = historyScope(actor({ coupleWeddingIds: ['w1'] }), W)!;
    expect(scope.roles).toEqual(['PLANNER', 'COUPLE', 'GUEST']);
  });

  it('nadie de fuera ve nada', () => {
    expect(historyScope(actor({ coupleWeddingIds: ['w2'] }), W)).toBeNull();
    expect(
      historyScope(actor({ venues: [{ venueId: 'v2', role: 'MANAGER' }] }), W),
    ).toBeNull();
  });
});

describe('catererHistoryScope', () => {
  const day = (n: number) => new Date(Date.UTC(2027, 4, n));

  it('sin nada entregado, solo entregas y plazos', () => {
    expect(
      catererHistoryScope([{ kind: 'MENUS', firstDeliveredAt: null }]).sections,
    ).toEqual(['DELIVERIES']);
  });

  it('los cambios de invitados esperan a las alergias, que pueden llevar', () => {
    const guests = { kind: 'GUESTS', firstDeliveredAt: day(1) } as const;
    expect(catererHistoryScope([guests]).sections).toEqual(['DELIVERIES']);
    const scope = catererHistoryScope([
      guests,
      { kind: 'ALLERGIES', firstDeliveredAt: day(3) },
      { kind: 'TABLES', firstDeliveredAt: day(2) },
    ]);
    expect(scope.sections).toEqual(['GUESTS', 'DIET', 'SEATING', 'DELIVERIES']);
    expect(scope.since).toEqual({
      GUESTS: day(3),
      DIET: day(3),
      SEATING: day(2),
    });
  });
});

describe('guestChanges', () => {
  it('sin cambios no apunta nada', () => {
    expect(guestChanges(pedro, { ...pedro })).toEqual([]);
  });

  it('una línea por cosa, con antes y después', () => {
    const out = guestChanges(
      pedro,
      { ...pedro, rsvpStatus: 'ATTENDING', diet: 'VEGAN', menuId: 'm1' },
      () => 'Menú vegano',
    );
    expect(out.map((e) => [e.section, e.before, e.after])).toEqual([
      ['GUESTS', 'Pendiente', 'Confirmada'],
      ['DIET', 'Sin necesidades', expect.stringMatching(/vegan/i)],
      ['MENUS', 'Sin menú', 'Menú vegano'],
    ]);
  });

  it('de los contactos solo dice que han cambiado', () => {
    const out = guestChanges(pedro, { ...pedro, phone: '600111222' });
    expect(out).toEqual([
      { section: 'GUESTS', action: 'cambió el contacto de Pedro Navarro' },
    ]);
  });
});

describe('csvCell', () => {
  it('protege fórmulas, separadores y comillas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell(null)).toBe('');
    expect(csvCell('Mesa 4')).toBe('Mesa 4');
  });
});
