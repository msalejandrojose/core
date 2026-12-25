import { forgetPerson, type ChangeText } from './history-privacy';

const line = (over: Partial<ChangeText>): ChangeText => ({
  id: '1',
  actorName: 'Lucía',
  role: 'COUPLE',
  action: 'dio de alta la boda',
  before: null,
  after: null,
  ...over,
});
const ana = { name: 'Ana García', group: null };

describe('forgetPerson', () => {
  it('quita el nombre y lo que decía de esa persona', () => {
    const [c] = forgetPerson(
      [
        line({
          action: 'cambió las alergias o la dieta de Ana García',
          before: 'Sin necesidades',
          after: 'Gluten',
        }),
        line({ id: '2' }),
      ],
      ana,
      ['Leo'],
    );
    expect(c).toEqual({
      id: '1',
      actorName: 'Lucía',
      action: 'cambió las alergias o la dieta de una persona borrada',
      before: null,
      after: null,
    });
  });

  it('en una lista solo quita su nombre', () => {
    const [c] = forgetPerson(
      [line({ action: 'añadió el grupo Playa', after: 'Ana García, Leo' })],
      ana,
      ['Leo'],
    );
    expect(c.after).toBe('una persona borrada, Leo');
  });

  it('no la confunde con quien se llama parecido', () => {
    const changes = [
      line({ action: 'sentó a Leo García', after: 'Mesa 1' }),
      line({ action: 'sentó a Leonor', after: 'Mesa 2' }),
    ];
    expect(
      forgetPerson(changes, { name: 'Leo', group: null }, [
        'Leo García',
        'Leonor',
      ]),
    ).toEqual([]);
  });

  it('sigue los nombres que tuvo antes', () => {
    const out = forgetPerson(
      [
        line({
          action: 'cambió el nombre de Anita',
          before: 'Anita',
          after: 'Ana García',
        }),
        line({ id: '2', action: 'sentó a Anita', after: 'Mesa 1' }),
      ],
      ana,
      [],
    );
    expect(out.map((c) => c.id)).toEqual(['1', '2']);
    expect(JSON.stringify(out)).not.toMatch(/Ana|Anita/);
  });

  it('el nombre del grupo se va si era la última; el equipo se queda', () => {
    const out = forgetPerson(
      [
        line({
          actorName: 'Familia García',
          role: 'GUEST',
          action: 'cambió la respuesta de Ana García',
        }),
        line({ id: '2', actorName: 'Ana García', role: 'PLANNER' }),
      ],
      { ...ana, group: 'Familia García' },
      [],
    );
    expect(out).toHaveLength(1);
    expect(out[0].actorName).toBe('Un invitado');
  });
});
