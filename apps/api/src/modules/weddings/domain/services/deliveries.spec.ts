import {
  changesOf,
  dueDateOf,
  factsOf,
  progressOf,
  statusOf,
  type DeliveryData,
  type DeliveryGuest,
} from './deliveries';

const guest = (over: Partial<DeliveryGuest> = {}): DeliveryGuest => ({
  id: 'g1',
  firstName: 'Ana',
  lastName: 'Ruiz',
  groupName: 'Familia Ruiz',
  ageGroup: 'ADULT',
  rsvpStatus: 'ATTENDING',
  dietaryNotes: null,
  diet: null,
  isPregnant: false,
  severeAllergy: false,
  allergens: [],
  menuId: 'm1',
  tableId: 't1',
  ...over,
});
const data = (guests: DeliveryGuest[]): DeliveryData => ({
  guests,
  menus: [
    { id: 'm1', name: 'Adultos' },
    { id: 'm2', name: 'Vegano' },
  ],
  tables: [{ id: 't1', name: 'Mesa 1' }],
});

describe('fechas límite', () => {
  const wedding = new Date('2027-06-26T00:00:00Z');

  it('sale de la fecha de la boda si nadie ha puesto otra', () => {
    expect(dueDateOf('GUESTS', null, wedding)).toBe('2027-06-05');
    expect(dueDateOf('TABLES', null, wedding)).toBe('2027-06-19');
  });

  it('manda la puesta a mano, y sin fecha de boda no hay límite', () => {
    const custom = new Date('2027-06-01T00:00:00Z');
    expect(dueDateOf('GUESTS', custom, wedding)).toBe('2027-06-01');
    expect(dueDateOf('GUESTS', null, null)).toBeNull();
  });

  it('el día límite cuenta entero en hora de España', () => {
    const d = { deliveredAt: null, dueDate: '2027-06-05', changes: 0 };
    expect(statusOf(d, new Date('2027-06-05T21:59:00Z'))).toBe('TODO');
    expect(statusOf(d, new Date('2027-06-05T22:01:00Z'))).toBe('LATE');
  });

  it('entregado tarde es entregado, y con cambios lo dice', () => {
    const now = new Date('2027-07-01T00:00:00Z');
    const d = { deliveredAt: now, dueDate: '2027-06-05', changes: 0 };
    expect(statusOf(d, now)).toBe('DELIVERED');
    expect(statusOf({ ...d, changes: 2 }, now)).toBe('CHANGED');
  });
});

describe('lo que se entrega', () => {
  it('quien no viene no cuenta en ninguna', () => {
    const d = data([guest({ rsvpStatus: 'DECLINED', dietaryNotes: 'Nueces' })]);
    for (const k of ['GUESTS', 'MENUS', 'ALLERGIES', 'TABLES'] as const) {
      expect(factsOf(k, d)).toEqual([]);
      expect(progressOf(k, d).total).toBe(0);
    }
  });

  it('las alergias no dependen del orden en que vengan', () => {
    const a = guest({ allergens: [{ name: 'Leche' }, { name: 'Gluten' }] });
    const b = guest({ allergens: [{ name: 'Gluten' }, { name: 'Leche' }] });
    expect(factsOf('ALLERGIES', data([a]))).toEqual(
      factsOf('ALLERGIES', data([b])),
    );
  });

  it('los bebés no necesitan menú ni silla', () => {
    const d = data([
      guest(),
      guest({ id: 'g2', ageGroup: 'BABY', menuId: null, tableId: null }),
    ]);
    expect(progressOf('MENUS', d)).toEqual({ done: 1, total: 1, missing: 0 });
    expect(progressOf('TABLES', d)).toEqual({ done: 1, total: 1, missing: 0 });
    expect(progressOf('GUESTS', d).total).toBe(2);
  });
});

describe('cambios después de entregar', () => {
  const diff = (
    kind: Parameters<typeof factsOf>[0],
    a: DeliveryGuest[],
    b: DeliveryGuest[],
  ) => changesOf(kind, factsOf(kind, data(a)), data(b));
  const nuts = { allergens: [{ name: 'Nueces' }] };

  it('una alergia nueva sale con su grupo y su mesa', () => {
    expect(diff('ALLERGIES', [guest()], [guest(nuts)])).toEqual([
      {
        guestId: 'g1',
        type: 'ADDED',
        label: 'Ana Ruiz',
        before: null,
        after: 'Nueces',
        group: 'Familia Ruiz',
        table: 'Mesa 1',
        diet: null,
      },
    ]);
  });

  it('distingue quitar la alergia, no venir y salir de la lista', () => {
    const before = [guest(nuts)];
    const after = (b: DeliveryGuest[]) => diff('ALLERGIES', before, b)[0].after;
    expect(after([guest()])).toBe('Sin alergias ni dieta especial');
    expect(after([guest({ ...nuts, rsvpStatus: 'DECLINED' })])).toBe(
      'No viene',
    );
    expect(after([])).toBe('Ya no está en la lista');
  });

  it('al cambiar de menú dice también sus alergias', () => {
    expect(
      diff('MENUS', [guest(nuts)], [guest({ ...nuts, menuId: 'm2' })]),
    ).toMatchObject([
      { type: 'CHANGED', before: 'Adultos', after: 'Vegano', diet: 'Nueces' },
    ]);
  });

  it('cambiar el nombre de una mesa no cambia a nadie de sitio', () => {
    const before = factsOf('TABLES', data([guest()]));
    const after = data([guest()]);
    after.tables = [{ id: 't1', name: 'Olivos' }];
    expect(changesOf('TABLES', before, after)).toEqual([]);
  });

  it('quien llega nuevo sin menú también es un cambio; un bebé no', () => {
    const add = (over: Partial<DeliveryGuest>) =>
      diff(
        'MENUS',
        [guest()],
        [guest(), guest({ id: 'g2', firstName: 'Leo', menuId: null, ...over })],
      );
    expect(add({})).toMatchObject([{ type: 'ADDED', after: 'Sin menú' }]);
    expect(add({ ageGroup: 'BABY' })).toEqual([]);
  });

  it('un acompañante creado de nuevo igual no es un cambio', () => {
    expect(diff('GUESTS', [guest()], [guest({ id: 'otro' })])).toEqual([]);
    expect(
      diff(
        'ALLERGIES',
        [guest(nuts)],
        [guest({ id: 'otro', rsvpStatus: 'DECLINED' })],
      ),
    ).toMatchObject([{ type: 'REMOVED', after: 'No viene' }]);
  });

  it('dos personas con el mismo nombre no se confunden', () => {
    const other = guest({ id: 'g2', groupName: 'Trabajo' });
    expect(diff('GUESTS', [guest(), other], [other])).toMatchObject([
      { guestId: 'g1', type: 'REMOVED', group: 'Familia Ruiz' },
    ]);
    // Una se quita y a la otra le sale una alergia: son dos cambios.
    expect(
      diff('ALLERGIES', [guest(nuts), other], [{ ...other, ...nuts }]).map(
        (c) => [c.type, c.group],
      ),
    ).toEqual([
      ['REMOVED', 'Familia Ruiz'],
      ['ADDED', 'Trabajo'],
    ]);
  });
});
