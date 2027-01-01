import {
  parseReading,
  quoteFromDetails,
  READING_SCHEMA,
  type QuoteDetails,
  readingRequest,
} from './quote-details';

const from = (quote: string, page = 1) => ({ quote, page });
const none = { quote: null, page: null };
const raw = (over: object = {}) => ({
  legible: true,
  isQuote: true,
  provider: 'Marta Olmo Fotografía',
  price: { euros: 1450, ...from('Reportaje de boda: 1.450 € + IVA') },
  vat: { state: 'ADDED', percent: 21, ...from('IVA no incluido') },
  guests: { count: null, eurosEach: null, minimum: null, ...none },
  hours: { count: 8, ...from('Cobertura de 8 horas') },
  extraHour: { euros: 100, ...from('Hora extra: 100 €') },
  extras: [
    {
      name: 'Álbum',
      state: 'PRICED',
      euros: 240,
      required: false,
      ...from('Álbum 30 × 30: 240 €', 2),
    },
    {
      name: 'Desplazamiento',
      state: 'PRICED',
      euros: null,
      required: true,
      ...from('Desplazamiento aparte', 2),
    },
    { name: 'Dron', state: 'INCLUDED', euros: null, required: false, ...none },
  ],
  terms: [
    { label: 'Señal', text: '30 %', question: null, ...from('30 %', 2) },
    {
      label: 'Entrega',
      text: 'Dos meses',
      question: '¿Cuándo nos entregarías las fotos?',
      ...none,
    },
  ],
  smallPrint: [{ text: 'Puede publicar vuestras fotos', ...from('…', 4) }],
  ...over,
});
const read = (over?: object): QuoteDetails => {
  const out = parseReading(raw(over));
  if ('problem' in out) throw new Error(out.problem);
  return out.details;
};

describe('lo que lee la IA', () => {
  it('un dato sin su frase no vale', () => {
    const d = read();
    expect(d.extras.map((x) => x.name)).toEqual(['Álbum', 'Desplazamiento']);
    expect(d.terms[1]).toEqual({
      label: 'Entrega',
      text: null,
      question: '¿Cuándo nos entregarías las fotos?',
      source: null,
    });
    expect(read({ price: { euros: 900, ...none } }).priceCents).toBeNull();
  });
  it('aparte y sin precio queda dicho', () =>
    expect(read().extras[1]).toMatchObject({
      state: 'UNPRICED',
      cents: null,
      required: true,
    }));
  it('si no dice nada del IVA, no se supone', () =>
    expect(
      read({ vat: { state: 'NOT_SAID', percent: null, ...none } }).includesVat,
    ).toBeNull());
  it('lo que no se lee o no es un presupuesto', () => {
    expect(parseReading(raw({ legible: false }))).toEqual({
      problem: 'UNREADABLE',
    });
    expect(parseReading(raw({ isQuote: false }))).toEqual({
      problem: 'NOT_A_QUOTE',
    });
    expect(parseReading('hola')).toEqual({ problem: 'NOT_A_QUOTE' });
  });
  it('aguanta números disparatados', () =>
    expect(
      read({ hours: { count: 900, ...from('900 horas') } }).hours,
    ).toBeNull());
  it('el esquema es estricto: todo obligatorio y nada de más', () => {
    const check = (s: Record<string, unknown>) => {
      if (s.type === 'array') return check(s.items as never);
      if (s.type !== 'object') return;
      expect(s.additionalProperties).toBe(false);
      const props = s.properties as Record<string, Record<string, unknown>>;
      expect(s.required).toEqual(Object.keys(props));
      Object.values(props).forEach(check);
    };
    check(READING_SCHEMA);
  });
});

describe('la opción que se guarda', () => {
  it('con el IVA aparte y en puntos que se comparan', () => {
    const q = quoteFromDetails(read());
    expect(q).toMatchObject({
      title: 'Marta Olmo Fotografía',
      amountCents: 145_000,
      includesVat: false,
      vatBps: 2100,
      guestPricing: null,
    });
    if (typeof q === 'string') throw new Error(q);
    expect(q.highlights).toEqual([
      { label: 'Horas', value: '8' },
      { label: 'Álbum', value: '290,40 € aparte' },
      { label: 'Desplazamiento', value: 'Aparte, sin precio' },
      { label: 'Señal', value: '30 %' },
    ]);
  });
  it('suma lo que quieren: dos horas más y el álbum', () => {
    const q = quoteFromDetails({
      ...read(),
      wants: { hours: 10, extras: ['Álbum'] },
    });
    expect(q).toMatchObject({ amountCents: 145_000 + 20_000 + 24_000 });
  });
  it('una finca que solo da el precio por invitado, con su mínimo', () => {
    const d: QuoteDetails = {
      ...read(),
      priceCents: null,
      perGuestCents: 14_000,
      minGuests: 100,
      guests: 80,
      extras: [],
    };
    expect(quoteFromDetails(d)).toMatchObject({
      amountCents: 1_400_000,
      guestPricing: { guests: 100, perGuestCents: 14_000, minGuests: 100 },
    });
    expect(quoteFromDetails({ ...d, guests: null })).toMatch(/invitados/);
  });
  it('sin precio o sin nombre no se guarda', () => {
    expect(quoteFromDetails({ ...read(), priceCents: null })).toMatch(/precio/);
    expect(quoteFromDetails({ ...read(), name: ' ' })).toMatch(/quién/);
  });
});

describe('readingRequest', () => {
  it('pide el total del documento, no solo su primera línea', () => {
    const text = readingRequest('DJ', []);
    expect(text).toContain('«DJ»');
    expect(text).toContain('base imponible');
  });
});
