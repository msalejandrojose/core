import { inflateRawSync } from 'node:zlib';

// Lee la primera hoja de un .xlsx o un .csv como texto. Un .xlsx es un ZIP con
// unos pocos XML; solo hacen falta las celdas, así que no lleva librería.

/** Lo que la persona puede arreglar: el mensaje se le enseña tal cual. */
export class SpreadsheetError extends Error {}

const MAX_ROWS = 3000;
const MAX_COLUMNS = 60;
/** Un ZIP pequeño puede esconder uno enorme. */
const MAX_XML = 40 * 1024 * 1024;

const UNREADABLE =
  'No se ha podido leer el archivo. Ábrelo en Excel, guárdalo como «Libro de Excel (.xlsx)» y prueba otra vez.';

export interface Spreadsheet {
  rows: string[][];
  /** Hoja leída y las demás que se ven; en un CSV no hay. */
  sheet: string | null;
  others: string[];
}

export function readSpreadsheet(file: Buffer): Spreadsheet {
  if (!file.length) throw new SpreadsheetError('El archivo está vacío.');
  // Los .xls antiguos y los Excel con contraseña empiezan igual.
  if (file.subarray(0, 4).toString('hex') === 'd0cf11e0')
    throw new SpreadsheetError(
      'Es un Excel antiguo o con contraseña. Guárdalo como «Libro de Excel (.xlsx)», sin contraseña, y prueba otra vez.',
    );
  if (file.subarray(0, 2).toString('latin1') === 'PK') {
    try {
      const book = readXlsx(file);
      return { ...book, rows: tidy(book.rows) };
    } catch (e) {
      if (e instanceof SpreadsheetError) throw e;
      throw new SpreadsheetError(UNREADABLE);
    }
  }
  const text = decode(file);
  // Un PDF, una foto…
  if (text.includes('\u0000') || text.startsWith('%PDF'))
    throw new SpreadsheetError(
      'Ese archivo no es una hoja de cálculo. Vale un Excel (.xlsx) o un CSV.',
    );
  return { rows: tidy(readCsv(text)), sheet: null, others: [] };
}

/** Sin espacios de más. Las filas vacías se quedan: cuentan para el número. */
function tidy(rows: string[][]): string[][] {
  const out = rows.map((r) =>
    Array.from(r, (c) => (c ?? '').replace(/\s+/g, ' ').trim()),
  );
  while (out.length && out[out.length - 1].every((c) => !c)) out.pop();
  if (out.length > MAX_ROWS)
    throw new SpreadsheetError(`Como mucho ${MAX_ROWS} filas de una vez.`);
  return out;
}

// ── CSV ──────────────────────────────────────────────────────────────────

function decode(file: Buffer): string {
  if (file[0] === 0xff && file[1] === 0xfe)
    return new TextDecoder('utf-16le').decode(file);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(file);
  } catch {
    // Excel en Windows guarda así los CSV.
    return new TextDecoder('windows-1252').decode(file);
  }
}

export function readCsv(text: string): string[][] {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? '';
  const count = (sep: string) => first.split(sep).length;
  const sep = [';', '\t', ','].reduce((a, b) => (count(b) > count(a) ? b : a));
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    rows[rows.length - 1].push(cell);
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) endCell();
    else if (c === '\n') {
      endCell();
      rows.push([]);
    } else if (c !== '\r') cell += c;
  }
  endCell();
  return rows;
}

// ── XLSX ─────────────────────────────────────────────────────────────────

function unzip(file: Buffer): (path: string) => string | null {
  // El índice va al final, tras un comentario de hasta 64 KB.
  let end = file.length - 22;
  while (end >= 0 && file.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new SpreadsheetError(UNREADABLE);
  const entries = new Map<string, number>();
  let at = file.readUInt32LE(end + 16);
  for (let n = file.readUInt16LE(end + 10); n > 0; n--) {
    const length = file.readUInt16LE(at + 28);
    entries.set(file.toString('utf8', at + 46, at + 46 + length), at);
    at += 46 + length + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
  }
  return (path) => {
    const entry = entries.get(path);
    if (entry === undefined) return null;
    const method = file.readUInt16LE(entry + 10);
    const size = file.readUInt32LE(entry + 20);
    const local = file.readUInt32LE(entry + 42);
    const start =
      local +
      30 +
      file.readUInt16LE(local + 26) +
      file.readUInt16LE(local + 28);
    const data = file.subarray(start, start + size);
    return (
      method === 0 ? data : inflateRawSync(data, { maxOutputLength: MAX_XML })
    ).toString('utf8');
  };
}

const ENTITY: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};
const unescape = (s: string) =>
  s
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
      if (name) return ENTITY[name as string] ?? all;
      const code = hex ? parseInt(hex as string, 16) : Number(dec);
      return code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    // Así guarda Excel los saltos de línea y otros signos raros.
    .replace(/_x([\da-f]{4})_/gi, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    );

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`).exec(tag);
  return m ? unescape(m[1] ?? m[2]) : null;
};

/** El texto de una celda: puede venir partido en trozos con distinto formato. */
const texts = (xml: string) =>
  [
    ...xml
      // La guía de pronunciación del japonés no es texto de la celda.
      .replace(/<(\w+:)?rPh\b[\s\S]*?<\/(\w+:)?rPh>/g, '')
      .matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)<\/(?:\w+:)?t>/g),
  ]
    .map((m) => unescape(m[1]))
    .join('');

/** "AB12" → fila 11, columna 27. */
function cellAt(ref: string): [number, number] {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) throw new SpreadsheetError(UNREADABLE);
  let col = 0;
  for (const c of m[1]) col = col * 26 + c.charCodeAt(0) - 64;
  return [Number(m[2]) - 1, col - 1];
}

function readXlsx(file: Buffer): Spreadsheet {
  const read = unzip(file);
  const book = read('xl/workbook.xml');
  if (!book)
    throw new SpreadsheetError(
      'Ese archivo no es una hoja de cálculo. Vale un Excel (.xlsx) o un CSV.',
    );
  const sheets = [...book.matchAll(/<(?:\w+:)?sheet\s[^>]*>/g)].map(
    (m) => m[0],
  );
  const visible = sheets.filter(
    (s) => (attr(s, 'state') ?? 'visible') === 'visible',
  );
  const sheet = visible[0] ?? sheets[0];
  const id = sheet && /\s\w+:id="([^"]+)"/.exec(sheet)?.[1];
  const target = [
    ...(read('xl/_rels/workbook.xml.rels') ?? '').matchAll(
      /<(?:\w+:)?Relationship\s[^>]*>/g,
    ),
  ]
    .map((m) => m[0])
    .find((r) => attr(r, 'Id') === id);
  const path = (target && attr(target, 'Target')) ?? 'worksheets/sheet1.xml';
  const xml = read(path.startsWith('/') ? path.slice(1) : `xl/${path}`);
  if (!xml) throw new SpreadsheetError(UNREADABLE);

  const shared = [
    ...(read('xl/sharedStrings.xml') ?? '').matchAll(
      /<(?:\w+:)?si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g,
    ),
  ].map((m) => texts(m[1] ?? ''));

  const rows: string[][] = [];
  let r = -1;
  for (const row of xml.matchAll(
    /<(?:\w+:)?row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g,
  )) {
    r = Number(attr(row[1] ?? '', 'r') ?? r + 2) - 1;
    // Hay hojas con una fila perdida en el millón: no se leen las de en medio.
    if (r > MAX_ROWS * 4) break;
    let c = -1;
    for (const cell of (row[2] ?? '').matchAll(
      /<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g,
    )) {
      const ref = attr(cell[1] ?? '', 'r');
      c = ref ? cellAt(ref)[1] : c + 1;
      if (c >= MAX_COLUMNS) continue;
      const type = attr(cell[1] ?? '', 't');
      const inner = cell[2] ?? '';
      const v = /<(?:\w+:)?v(?:\s[^>]*)?>([^<]*)</.exec(inner)?.[1] ?? '';
      const value =
        type === 'inlineStr'
          ? texts(inner)
          : type === 's'
            ? (shared[Number(v)] ?? '')
            : type === 'b'
              ? v === '1'
                ? 'Sí'
                : 'No'
              : type === 'e'
                ? ''
                : type === 'str'
                  ? unescape(v)
                  : number(v);
      while (rows.length <= r) rows.push([]);
      rows[r][c] = value;
    }
  }
  // «Familia García» en una celda combinada vale para todas sus filas.
  for (const m of xml.matchAll(/<(?:\w+:)?mergeCell\s[^>]*>/g)) {
    const [from, to] = (attr(m[0], 'ref') ?? '').split(':');
    if (!from || !to) continue;
    const [r0, c0] = cellAt(from);
    const [r1, c1] = cellAt(to);
    const value = rows[r0]?.[c0];
    if (!value || c0 !== c1) continue;
    for (let i = r0 + 1; i <= r1 && i < rows.length; i++) rows[i][c0] = value;
  }
  const name = (s: string) => attr(s, 'name') ?? '';
  return {
    rows,
    sheet: name(sheet),
    others: visible.filter((s) => s !== sheet).map(name),
  };
}

/** Un móvil escrito como número puede venir como 6.12448901E8. */
function number(v: string): string {
  const n = Number(v);
  return v && Number.isFinite(n) ? String(n) : v;
}
