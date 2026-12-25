import {
  answerText,
  average,
  cleanAnswers,
  closesOn,
  coupleNames,
  daysSince,
  guestAverage,
  guestSummary,
  mailDue,
  signatures,
  surveyRecipients,
  surveyState,
  toFields,
  type SurveyField,
} from './surveys';

const date = new Date('2026-12-12T00:00:00Z');
const at = (s: string) => new Date(s);
const held = { date, status: 'BOOKED' as const, dataErasedAt: null };

describe('plazos de la encuesta', () => {
  it('se abre el día siguiente y se cierra 30 días después, entero', () => {
    expect(closesOn(date)).toBe('2027-01-11');
    expect(surveyState(held, at('2026-12-12T21:00:00Z'))).toBe('NOT_YET');
    // Las 00:30 del 13 en España.
    expect(surveyState(held, at('2026-12-12T23:30:00Z'))).toBe('OPEN');
    expect(surveyState(held, at('2027-01-11T22:30:00Z'))).toBe('OPEN');
    expect(surveyState(held, at('2027-01-11T23:30:00Z'))).toBe('CLOSED');
  });

  it('cuenta bien los días en el cambio de hora', () => {
    const october = new Date('2026-10-24T00:00:00Z');
    expect(daysSince(october, at('2026-10-26T10:00:00Z'))).toBe(2);
  });

  it('ni canceladas, ni sin fecha, ni con los datos borrados', () => {
    const now = at('2026-12-20T10:00:00Z');
    expect(surveyState({ ...held, status: 'CANCELLED' }, now)).toBe('CLOSED');
    expect(surveyState({ ...held, dataErasedAt: now }, now)).toBe('CLOSED');
    expect(surveyState({ ...held, date: null }, now)).toBe('NOT_YET');
    expect(surveyState({ ...held, status: 'INQUIRY' }, now)).toBe('NOT_YET');
  });
});

describe('correos', () => {
  const plan = { firstDay: 2, reminderDay: 8 };
  const now = at('2026-12-20T10:00:00Z');

  it('uno y, si no contestan, un recordatorio', () => {
    expect(mailDue(plan, 1, null, now)).toBeNull();
    expect(mailDue(plan, 2, null, now)).toBe('FIRST');
    const sent = at('2026-12-14T10:00:00Z');
    expect(mailDue(plan, 7, sent, now)).toBeNull();
    expect(mailDue(plan, 8, sent, now)).toBe('REMINDER');
    expect(mailDue({ ...plan, reminderDay: null }, 8, sent, now)).toBeNull();
  });

  it('no recuerda al día siguiente de un primer correo tardío', () => {
    expect(mailDue(plan, 9, at('2026-12-19T10:00:00Z'), now)).toBeNull();
  });

  it('nada con la encuesta cerrada', () => {
    expect(mailDue(plan, 31, null, now)).toBeNull();
  });

  const guest = (
    id: string,
    firstName: string,
    email: string | null = null,
  ) => ({
    id,
    firstName,
    lastName: 'Ruiz',
    email,
  });

  it('no manda dos encuestas al mismo email', () => {
    const to = surveyRecipients([
      {
        contactName: 'Carmen Ruiz',
        contactEmail: 'CASA@x.test',
        guests: [guest('1', 'Carmen', 'casa@x.test'), guest('2', 'Jorge')],
      },
    ]);
    expect(to.map((t) => t.id)).toEqual(['1']);
  });

  it('el email del grupo es de la persona de contacto', () => {
    const group = {
      contactName: 'Jorge Ruiz',
      contactEmail: 'jorge@x.test',
      guests: [guest('1', 'Carmen'), guest('2', 'Jorge')],
    };
    expect(surveyRecipients([group]).map((t) => t.id)).toEqual(['2']);
    // Sin saber de quién es: del primero si nadie tiene email; si no, de nadie.
    const unknown = { ...group, contactName: 'La abuela' };
    expect(surveyRecipients([unknown]).map((t) => t.id)).toEqual(['1']);
    const mixed = {
      ...unknown,
      guests: [guest('1', 'Carmen', 'c@x.test'), guest('2', 'Jorge')],
    };
    expect(surveyRecipients([mixed]).map((t) => t.id)).toEqual(['1']);
  });
});

describe('preguntas', () => {
  const before: SurveyField[] = [
    { key: 'venue', type: 'rating', label: 'La finca', required: true },
    { key: 'improve', type: 'textarea', label: '¿Qué mejoraríais?' },
  ];
  let n = 0;
  const toNew = (q: Parameters<typeof toFields>[0]) =>
    toFields(q, before, () => `q${++n}`);

  it('conserva la clave al cambiar el texto y no al cambiar el tipo', () => {
    n = 0;
    const fields = toNew([
      { key: 'improve', label: ' Mejoras ', kind: 'TEXT', required: false },
      { key: 'venue', label: 'La finca', kind: 'YES_NO', required: true },
      { label: 'Nueva', kind: 'STARS', required: false },
    ]);
    expect(fields.map((f) => [f.key, f.type, f.label])).toEqual([
      ['improve', 'textarea', 'Mejoras'],
      ['q1', 'radio', 'La finca'],
      ['q2', 'rating', 'Nueva'],
    ]);
  });

  it('una clave repetida o inventada no se usa', () => {
    n = 0;
    const q = { label: 'X', kind: 'STARS' as const, required: false };
    const fields = toNew([
      { ...q, key: 'venue' },
      { ...q, key: 'venue' },
      { ...q, key: 'message' },
    ]);
    expect(fields.map((f) => f.key)).toEqual(['venue', 'q1', 'q2']);
  });

  it('guarda solo lo que se pregunta', () => {
    expect(
      cleanAnswers(
        { version: 1, fields: before },
        { venue: 4, improve: '  ', ip: '1.2.3.4' },
      ),
    ).toEqual({ venue: 4 });
  });
});

describe('resumen de los invitados', () => {
  const schema = {
    version: 1,
    fields: [
      { key: 'venue', type: 'rating', label: 'El lugar' },
      { key: 'again', type: 'radio', label: '¿Volverías?' },
      { key: 'message', type: 'textarea', label: 'Un mensaje' },
    ] as SurveyField[],
  };
  const response = (venue: number, again = 'yes') => ({
    schema,
    answers: { venue, again, message: 'secreto' },
  });

  it('se esconde con menos de cinco respuestas', () => {
    const four = [5, 4, 5, 4].map((v) => response(v));
    expect(guestSummary(four)).toBeNull();
    expect(guestAverage(four)).toBeNull();
  });

  it('nunca enseña el mensaje para los novios', () => {
    const five = [...[5, 4, 5, 4].map((v) => response(v)), response(5, 'no')];
    const summary = guestSummary(five)!;
    expect(summary.map((q) => q.key)).toEqual(['venue', 'again']);
    expect(summary[0].average).toBe(4.6);
    expect(summary[1].yes).toBe(4);
    expect(JSON.stringify(summary)).not.toContain('secreto');
    expect(guestAverage(five)).toBe(4.6);
  });
});

describe('firma y textos', () => {
  it('con nombres o sin ellos', () => {
    expect(
      signatures({ partnerAName: 'Lucía', partnerBName: 'Marcos', date }),
    ).toEqual({
      names: 'Lucía y Marcos',
      anonymous: 'Una pareja casada en diciembre de 2026',
    });
  });

  it.each([
    ['Iván', 'Sara e Iván'],
    ['Hilario', 'Sara e Hilario'],
    ['Yolanda', 'Sara y Yolanda'],
    ['Ian', 'Sara y Ian'],
    ['Hugo', 'Sara y Hugo'],
  ])('Sara y %s', (b, expected) => {
    expect(coupleNames({ partnerAName: 'Sara', partnerBName: b })).toBe(
      expected,
    );
  });

  it('las respuestas, como se leen', () => {
    const f = { key: 'a', type: 'radio' as const };
    const options = [{ value: 'yes', label: 'Sí' }];
    expect(answerText({ ...f, options }, { a: 'yes' })).toBe('Sí');
    expect(answerText({ key: 'a', type: 'rating' }, { a: 4 })).toBe('4 de 5');
    expect(average([])).toBeNull();
  });
});
