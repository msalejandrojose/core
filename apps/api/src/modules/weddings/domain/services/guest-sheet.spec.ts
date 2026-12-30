import { readGuestSheet } from './guest-sheet';

const names = (g: {
  guests: { firstName: string; lastName: string | null }[];
}) => g.guests.map((x) => [x.firstName, x.lastName].filter(Boolean).join(' '));

describe('readGuestSheet', () => {
  it('reconoce las columnas aunque haya un título encima', () => {
    const r = readGuestSheet([
      ['Boda de Clara y Hugo', '', '', '', '', '', ''],
      [],
      [
        'Nombre',
        'Apellidos',
        'Familia',
        'Teléfono',
        'Confirmado',
        'Alergias',
        'Regalo',
      ],
      ['Ana', 'García López', 'García', '600 111 222', 'Sí', 'Celíaca', 'x'],
      ['Leo (niño)', 'García', 'García', '', '', 'no', ''],
      ['Marta', 'Ruiz', '', '', 'No viene', 'Vegana', ''],
    ]);
    expect(r.groups.map((g) => [g.name, names(g)])).toEqual([
      ['García', ['Ana García López', 'Leo García']],
      ['Marta Ruiz', ['Marta Ruiz']],
    ]);
    const [ana, leo] = r.groups[0].guests;
    expect(ana).toMatchObject({
      rsvpStatus: 'ATTENDING',
      dietaryNotes: 'Celíaca',
    });
    expect(leo).toMatchObject({
      ageGroup: 'CHILD',
      rsvpStatus: 'PENDING',
      dietaryNotes: null,
    });
    expect(r.groups[0].contactPhone).toBe('600 111 222');
    expect(r.groups[1].guests[0]).toMatchObject({
      rsvpStatus: 'DECLINED',
      diet: 'VEGAN',
    });
    expect(r.ignored).toEqual(['Regalo']);
  });

  it('marca como grave la alergia que lo dice', () => {
    const r = readGuestSheet([
      ['Nombre', 'Alergias'],
      ['Ana', 'Alergia GRAVE al cacahuete'],
      ['Leo', 'Lactosa, no es grave'],
      ['Eva', 'vegana'],
    ]);
    expect(
      r.groups.map(({ guests: [g] }) => [
        g.severeAllergy,
        g.dietaryNotes,
        g.diet,
      ]),
    ).toEqual([
      [true, 'Alergia GRAVE al cacahuete', null],
      [false, 'Lactosa, no es grave', null],
      [false, null, 'VEGAN'],
    ]);
  });

  it('separa a dos personas de la misma celda y cuenta los acompañantes', () => {
    const r = readGuestSheet([
      ['Invitado', 'Acompañante'],
      ['Ana García y Luis Pérez', ''],
      ['Pablo Sanz', 'Eva Gil'],
      ['Iker Mora', '1'],
      ['Noa Vidal', 'sí'],
    ]);
    expect(r.groups.map((g) => [names(g), g.allowedPlusOnes])).toEqual([
      [['Ana García', 'Luis Pérez'], 0],
      [['Pablo Sanz', 'Eva Gil'], 0],
      [['Iker Mora'], 1],
      [['Noa Vidal'], 1],
    ]);
  });

  it('no pierde al segundo cuando los apellidos van aparte', () => {
    const r = readGuestSheet([
      ['Nombre', 'Apellidos'],
      ['Ana y Luis', 'García y Pérez'],
      ['Eva y Juan', 'Gil Mora'],
    ]);
    expect(r.groups.map(names)).toEqual([
      ['Ana García', 'Luis Pérez'],
      ['Eva Gil Mora', 'Juan'],
    ]);
  });

  it('aparta a quien se llama como alguien de la boda, sin perderlo', () => {
    const r = readGuestSheet(
      [
        ['Nombre', 'Móvil'],
        ['ana garcia', '600111222'],
        ['Luis Pérez', ''],
      ],
      ['Ana García', 'Noa Vidal'],
    );
    expect(r.missing).toEqual(['Noa Vidal']);
    expect(r.groups.map(names)).toEqual([['Luis Pérez']]);
    expect(r.existing).toHaveLength(1);
    expect(r.existing[0]).toMatchObject({
      name: 'ana garcia',
      contactPhone: '600111222',
    });
  });

  it('añade a los dos que se llaman igual en la lista y lo avisa', () => {
    const r = readGuestSheet([['Nombre'], ['Ana Gil'], ['Ana Gil']]);
    expect(r.groups).toHaveLength(2);
    expect(r.warnings).toEqual([
      'Fila 3: Ana Gil ya sale en la fila 2. Se añaden los dos.',
    ]);
  });

  it('avisa de lo que no guarda, con su fila', () => {
    const r = readGuestSheet([
      ['Nombre', 'Email', 'Móvil'],
      ['Ana', 'ana@', '12'],
      ['', 'x@y.es', ''],
      ['Total', '1', ''],
    ]);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0]).toMatchObject({
      contactEmail: null,
      contactPhone: null,
    });
    expect(r.warnings.map((w) => w.slice(0, 7))).toEqual([
      'Fila 2:',
      'Fila 2:',
      'Fila 3:',
    ]);
  });

  it('propone separar un grupo que no parece una familia', () => {
    const r = readGuestSheet([
      ['Nombre', 'Grupo', 'Móvil'],
      ...Array.from({ length: 9 }, (_, i) => [
        `P${i}`,
        'Trabajo',
        i < 2 ? '600111222' : '',
      ]),
    ]);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0].split).toHaveLength(8);
    expect(names(r.groups[0].split![0])).toEqual(['P0', 'P1']);
  });

  it('lee una lista de nombres sin título y pide títulos si hay más columnas', () => {
    expect(readGuestSheet([['Ana Gil'], ['Leo Mas']]).groups).toHaveLength(2);
    expect(() =>
      readGuestSheet([
        ['Ana', '3'],
        ['Leo', '4'],
      ]),
    ).toThrow(/título/);
  });
});
