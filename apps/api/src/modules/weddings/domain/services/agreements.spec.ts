import {
  agreementState,
  answersProblem,
  itemLine,
  snapshotOf,
} from './agreements';

const base = {
  revision: 1,
  sentRevision: null as number | null,
  confirmedRevision: null as number | null,
  supplierNote: null as string | null,
  items: [{ answer: null as 'OK' | 'CHANGE' | null }],
};

describe('cómo va un acuerdo', () => {
  it('solo vale si los dos han dicho que sí a la misma revisión', () => {
    expect(agreementState(base)).toBe('DRAFT');
    expect(agreementState({ ...base, sentRevision: 1 })).toBe('SENT');
    const agreed = { ...base, sentRevision: 1, confirmedRevision: 1 };
    expect(agreementState(agreed)).toBe('AGREED');
    expect(agreementState({ ...agreed, revision: 2 })).toBe('CHANGED');
    expect(agreementState({ ...agreed, revision: 2, sentRevision: 2 })).toBe(
      'SENT',
    );
  });

  it('pide cambios en una cosa o con un comentario', () => {
    const sent = { ...base, sentRevision: 1 };
    expect(agreementState({ ...sent, items: [{ answer: 'CHANGE' }] })).toBe(
      'ASKED',
    );
    expect(agreementState({ ...sent, supplierNote: 'Falta el viaje' })).toBe(
      'ASKED',
    );
    expect(agreementState({ ...sent, items: [{ answer: 'OK' }] })).toBe('SENT');
  });
});

describe('la respuesta del proveedor', () => {
  it('contesta a todo, y dice qué cambiaría', () => {
    const ok = { itemId: 'a', answer: 'OK' as const };
    expect(answersProblem(['a', 'b'], [ok])).toMatch(/Falta/);
    expect(
      answersProblem(['a', 'b'], [ok, { itemId: 'b', answer: 'CHANGE' }]),
    ).toMatch(/qué hay que cambiar/);
    expect(
      answersProblem(
        ['a', 'b'],
        [ok, { itemId: 'b', answer: 'CHANGE', note: 'Son 4 horas' }],
      ),
    ).toBeNull();
    expect(answersProblem(['a'], [ok, ok])).toMatch(/otra vez/);
    expect(answersProblem(['b'], [ok])).toMatch(/otra vez/);
  });
});

it('guarda lo que decía, con sus fechas y su precio', () => {
  const item = {
    id: 'i',
    section: 'DEADLINE' as const,
    text: 'Segundo pago',
    amountCents: 150000,
    dueDate: new Date('2027-03-01T00:00:00Z'),
    source: null,
    unclear: false,
  };
  expect(snapshotOf({ totalCents: 1, items: [item] }).items[0].dueDate).toBe(
    '2027-03-01',
  );
  expect(itemLine(item)).toMatch(
    /^Segundo pago · 1\.?500 € · 1 de marzo de 2027$/,
  );
});
