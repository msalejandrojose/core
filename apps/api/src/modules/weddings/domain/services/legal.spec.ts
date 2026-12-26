import {
  EMPTY_SETTINGS,
  eraseDayOf,
  fillLegalText,
  LEGAL_KINDS,
  legalBlocks,
  requestDueDate,
  type LegalSettings,
} from './legal';
import { DEFAULT_HOSTING, DEFAULT_LEGAL_TEXTS } from './legal-texts';

const d = (day: string) => new Date(`${day}T00:00:00Z`);
const full: LegalSettings = {
  ownerName: 'Bodas SL',
  taxId: 'B00000000',
  address: 'Calle Mayor 1',
  privacyEmail: 'privacidad@example.com',
  jurisdiction: 'Madrid',
  hosting: 'Bélgica',
  retentionDays: 30,
  retentionSince: null,
};

describe('textos legales', () => {
  it('rellena los huecos y dice cuáles faltan, sin repetir', () => {
    const src = '{{titular}} con NIF {{ nif }}. {{titular}}.';
    expect(fillLegalText(src, full)).toEqual({
      text: 'Bodas SL con NIF B00000000. Bodas SL.',
      missing: [],
    });
    expect(fillLegalText(src, EMPTY_SETTINGS)).toEqual({
      text: '[Razón social] con NIF [NIF]. [Razón social].',
      missing: ['Razón social', 'NIF'],
    });
  });

  it.each([...LEGAL_KINDS])(
    'el texto de serie %s queda completo con los datos',
    (kind) => {
      const { text, missing } = fillLegalText(DEFAULT_LEGAL_TEXTS[kind], full);
      expect(missing).toEqual([]);
      expect(text).not.toMatch(/\{\{|\}\}|—/);
    },
  );

  it('sin alojamiento escrito, dice las empresas de producción', () => {
    const { text, missing } = fillLegalText('{{alojamiento}}', EMPTY_SETTINGS);
    expect(text).toBe(DEFAULT_HOSTING);
    expect(missing).toEqual([]);
  });

  it('separa títulos, puntos y párrafos', () => {
    expect(legalBlocks('## Uno\nHola\n\n- a\n- b\nFin')).toEqual([
      { type: 'HEADING', text: 'Uno' },
      { type: 'PARAGRAPH', text: 'Hola' },
      { type: 'ITEM', text: 'a' },
      { type: 'ITEM', text: 'b' },
      { type: 'PARAGRAPH', text: 'Fin' },
    ]);
  });
});

describe('eraseDayOf', () => {
  const w = { date: d('2027-05-01'), deletedAt: null, dataErasedAt: null };

  it('cuenta desde la boda, y desde que se retiró si está en la papelera', () => {
    expect(eraseDayOf(w, full)).toBe('2027-05-31');
    expect(eraseDayOf({ ...w, deletedAt: d('2027-01-01') }, full)).toBe(
      '2027-01-31',
    );
  });

  it('no toca sin plazo, sin fecha o si ya se borró', () => {
    expect(eraseDayOf(w, EMPTY_SETTINGS)).toBeNull();
    expect(eraseDayOf({ ...w, date: null }, full)).toBeNull();
    expect(
      eraseDayOf({ ...w, dataErasedAt: d('2027-06-01') }, full),
    ).toBeNull();
  });

  it('da una semana de margen al activar o acortar el plazo', () => {
    const s = { ...full, retentionSince: d('2027-08-01') };
    expect(eraseDayOf(w, s)).toBe('2027-08-08');
    expect(eraseDayOf({ ...w, date: d('2027-07-31') }, s)).toBe('2027-08-30');
  });
});

it('hay un mes para contestar una petición', () => {
  expect(requestDueDate(d('2027-01-31'))).toEqual(d('2027-02-28'));
  expect(requestDueDate(d('2027-05-10'))).toEqual(d('2027-06-10'));
});
