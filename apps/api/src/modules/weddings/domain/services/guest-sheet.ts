import type { GuestDiet } from './diet';
import type { GuestAgeGroup, RsvpStatus } from './guests';
import { SpreadsheetError } from './spreadsheet';

// De las filas de una hoja a familias con sus invitados. Cada uno hace su
// Excel como quiere: se reconocen los títulos más habituales, también los de
// otras webs de bodas, y se dice qué no se ha leído.

export interface SheetGuest {
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  ageGroup: GuestAgeGroup;
  rsvpStatus: RsvpStatus;
  dietaryNotes: string | null;
  diet: GuestDiet | null;
  severeAllergy: boolean;
  notes: string | null;
}

export interface SheetGroup {
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  allowedPlusOnes: number;
  guests: SheetGuest[];
}

export interface GuestSheet {
  groups: (SheetGroup & {
    /**
     * Las invitaciones por separado, si el grupo es demasiado grande para
     * compartir una: «Amigos del trabajo» no es una familia.
     */
    split: SheetGroup[] | null;
  })[];
  /**
   * Se llaman igual que alguien de la boda, cada uno por su cuenta: seguramente
   * sea la misma persona, pero puede no serlo.
   */
  existing: SheetGroup[];
  /** Están en la boda y no salen en el archivo. No se borra a nadie. */
  missing: string[];
  warnings: string[];
  /** Títulos de las columnas que no se han usado. */
  ignored: string[];
}

/** Con más gente, lo normal es que no sean una familia. */
export const FAMILY_MAX = 8;

/** Minúsculas, sin acentos ni signos. */
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();

type Field =
  | 'name'
  | 'lastName'
  | 'group'
  | 'phone'
  | 'email'
  | 'age'
  | 'rsvp'
  | 'needs'
  | 'notes'
  | 'plus';

const TITLES: [Field, RegExp][] = [
  ['lastName', /^(\w+ )?(apellidos?|surname|last ?name)( \d)?$/],
  ['email', /\b(e ?mail|correo|mail)\b/],
  [
    'phone',
    /\b(telefonos?|tel|tfno|tlf|movil|celular|phone|mobile|whatsapp)\b/,
  ],
  [
    'plus',
    /^(n|no|num|numero)?( de)? ?(acompanantes?|\+ ?1|plus ones?|companions?)$/,
  ],
  [
    'needs',
    /\b(alergias?|alergenos?|intolerancias?|dietas?|dietary|allerg(y|ies)|restricciones)\b/,
  ],
  [
    'rsvp',
    /^(confirmad[oa]s?|confirmacion( de asistencia)?|asist(e|encia|ira|en)|estado( de asistencia| de confirmacion)?|respuesta|rsvp|viene[n]?|status)$/,
  ],
  [
    'age',
    /^(edad|tipo( de invitado)?|nin[oa]s?|adulto( o)? ?nin[oa]|infantil|age|age group|categoria de edad)$/,
  ],
  [
    'group',
    /^((nombre|name)( del?| of)? )?(grupos?|familias?|group|household|party)( de invitados)?$/,
  ],
  ['notes', /^(notas?|observaciones|comentarios?|notes?|comments?)$/],
  [
    'name',
    /^((nombres?|name)( completo| y apellidos?| del? invitad[oa]s?)*|invitad[oa]s?|guests?|guest name|first ?name|full ?name|personas?)$/,
  ],
];

const fieldOf = (title: string): Field | null => {
  const t = plain(title);
  return t ? (TITLES.find(([, re]) => re.test(t))?.[0] ?? null) : null;
};

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/;
const NOTHING = /^(no|ningun[oa]?|nada|ningunas?|n a|na|sin alergias?|0)?$/;
const YES = /^(si|s|x|yes|y|1|true|verdadero)$/;

const CHILD = /\((nin[oa]s?|niñ[oa]s?|niño\/a|infantil|child)\)/i;
const BABY = /\((beb[eé]s?|baby)\)/i;

function ageOf(value: string, title: string): GuestAgeGroup | null {
  const v = plain(value);
  if (!v) return null;
  if (/\b(bebes?|baby|infant)\b/.test(v)) return 'BABY';
  if (/\b(nin[oa]s?|infantil|child|children|menor)\b/.test(v)) return 'CHILD';
  // Una columna «Niño» con sí o una cruz.
  if (/^(nin[oa]s?|infantil)$/.test(plain(title)))
    return YES.test(v) ? 'CHILD' : null;
  const years = /^(\d{1,3})( anos?)?$/.exec(v);
  if (!years) return null;
  const n = Number(years[1]);
  return n < 3 ? 'BABY' : n < 13 ? 'CHILD' : 'ADULT';
}

function rsvpOf(value: string): RsvpStatus {
  const v = plain(value);
  if (
    /^(no|n|false|falso)$/.test(v) ||
    /\b(no (asiste|asistira|viene|vendra|puede|asistiran?)|rechaz\w+|declin\w+|cancelad\w+)\b/.test(
      v,
    )
  )
    return 'DECLINED';
  // «Sin confirmar» y «no confirmado» no son que no.
  if (/\b(sin|pendiente|pending|no confirmad[oa]|espera)\b/.test(v))
    return 'PENDING';
  if (
    YES.test(v) ||
    /^(confirmad[oa]|asiste|asistira|viene|vendra|attending|accepted|aceptad[oa]|confirmed)\b/.test(
      v,
    )
  )
    return 'ATTENDING';
  return 'PENDING';
}

function dietOf(value: string): GuestDiet | null {
  const v = plain(value);
  if (/\b(vegan[oa]?s?)\b/.test(v)) return 'VEGAN';
  if (/\b(vegetarian[oa]?s?|vegetarian)\b/.test(v)) return 'VEGETARIAN';
  if (/\b(pescetarian[oa]?s?|pescatarian)\b/.test(v)) return 'PESCATARIAN';
  return null;
}

const ONLY_DIET = /^(es )?(vegan|vegetarian|pescetarian)[oa]s?$/;

/** Ante la duda, grave: en cocina es peor que se escape. */
const isSevere = (value: string) =>
  /\b(graves?|severas?|anafil\w*|adrenalina|epipen|severe)\b/.test(
    plain(value).replace(/\b(no|poco|nada) (es |muy )?graves?\b/g, ''),
  );

const full = (g: { firstName: string; lastName: string | null }) =>
  [g.firstName, g.lastName].filter(Boolean).join(' ');

/** «García López, Ana» es de una lista ordenada por apellidos. */
function person(raw: string, lastName: string | null) {
  const clean = raw
    .replace(CHILD, '')
    .replace(BABY, '')
    .replace(/\s+/g, ' ')
    .trim();
  const age: GuestAgeGroup | null = BABY.test(raw)
    ? 'BABY'
    : CHILD.test(raw)
      ? 'CHILD'
      : null;
  if (lastName !== null)
    return { firstName: clean, lastName: lastName || null, age };
  const comma = /^([^,]+), ?([^,]+)$/.exec(clean);
  if (comma) return { firstName: comma[2], lastName: comma[1], age };
  const [firstName, ...rest] = clean.split(' ');
  return { firstName, lastName: rest.join(' ') || null, age };
}

/** Dos o más personas en la misma celda: «Ana García y Luis Pérez». */
const people = (cell: string) =>
  cell
    .split(/\s+(?:y|e|&|\+)\s+|\s*[;/]\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Lee las filas de la hoja. `known` son los nombres de quien ya está en la
 * boda. Los avisos dicen la fila tal como se ve en Excel.
 */
export function readGuestSheet(
  rows: string[][],
  known: string[] = [],
): GuestSheet {
  const { start, columns, titles } = findColumns(rows);
  const has = (f: Field) => columns.some((c) => c === f);
  const warnings: string[] = [];
  const existing: SheetGroup[] = [];
  const inWedding = new Map(known.map((name) => [plain(name), name]));
  const found = new Set<string>();
  /** Fila en la que sale cada nombre. */
  const seen = new Map<string, number>();
  const groups = new Map<string, SheetGroup>();
  const order: SheetGroup[] = [];

  rows.slice(start).forEach((cells, i) => {
    const n = start + i + 1;
    const all = (f: Field) =>
      columns
        .map((c, at) => (c === f ? (cells[at] ?? '') : ''))
        .filter(Boolean);
    const one = (f: Field) => all(f)[0] ?? '';
    const names = one('name');
    if (!names) {
      const text = cells.filter(Boolean).join(' ');
      if (text && !/^(total|suma)/.test(plain(text)))
        warnings.push(`Fila ${n}: no tiene nombre y no se añade.`);
      return;
    }
    // Título repetido en cada página, o la suma del final.
    if (cells.filter((c, at) => c && c === titles[at]).length > 1) return;
    if (/^total(es)?\b/.test(plain(names))) return;

    let email: string | null = one('email').toLowerCase() || null;
    if (email && !EMAIL.test(email)) {
      warnings.push(
        `Fila ${n}: el email «${email}» no es válido y no se añade.`,
      );
      email = null;
    }
    let phone: string | null = one('phone') || null;
    if (phone && !/^\+?\d{9,15}$/.test(phone.replace(/[\s().-]/g, ''))) {
      warnings.push(
        `Fila ${n}: el móvil «${phone}» no es válido y no se añade.`,
      );
      phone = null;
    }
    const needs = NOTHING.test(plain(all('needs').join(' ')))
      ? ''
      : all('needs')
          .filter((x) => !NOTHING.test(plain(x)))
          .join(', ');
    const ageAt = columns.indexOf('age');
    const age = ageAt < 0 ? null : ageOf(cells[ageAt] ?? '', titles[ageAt]);
    const rsvp = rsvpOf(one('rsvp'));

    const surname = has('lastName') ? all('lastName').join(' ') : null;
    const both = people(names);
    const surnames = surname === null ? [] : people(surname);
    // «Ana y Luis» con un solo apellido: es de la primera; el otro, sin él.
    const main = both.map((p, at) =>
      person(
        p,
        surname === null
          ? null
          : both.length === 1
            ? surname
            : surnames.length === both.length
              ? surnames[at]
              : at
                ? ''
                : surname,
      ),
    );
    const plus = one('plus');
    let extra = 0;
    if (/^\d+$/.test(plus)) extra = Math.min(10, Number(plus));
    else if (YES.test(plain(plus))) extra = 1;
    else if (!NOTHING.test(plain(plus)))
      main.push(...people(plus).map((p) => person(p, null)));

    const guests = main.flatMap((p, at): SheetGuest[] => {
      if (!p.firstName) return [];
      const g: SheetGuest = {
        firstName: p.firstName.slice(0, 100),
        lastName: p.lastName?.slice(0, 120) ?? null,
        // Lo demás de la fila es de la primera persona.
        email: at ? null : email,
        phone: at ? null : phone,
        ageGroup: p.age ?? (at ? null : age) ?? 'ADULT',
        rsvpStatus: rsvp,
        // «Vegana» a secas ya lo dice la dieta.
        dietaryNotes:
          at || ONLY_DIET.test(plain(needs))
            ? null
            : needs.slice(0, 500) || null,
        diet: at ? null : dietOf(needs),
        severeAllergy: !at && isSevere(needs),
        notes: at ? null : one('notes').slice(0, 2000) || null,
      };
      const key = plain(full(g));
      if (inWedding.has(key)) {
        found.add(key);
        existing.push(alone([g]));
        return [];
      }
      // Dos primos pueden llamarse igual: se añaden los dos y se avisa.
      if (seen.has(key))
        warnings.push(
          `Fila ${n}: ${full(g)} ya sale en la fila ${seen.get(key)}. Se añaden los dos.`,
        );
      else seen.set(key, n);
      return [g];
    });
    if (!guests.length) return;

    const name = one('group');
    let group = name ? groups.get(plain(name)) : undefined;
    if (!group) {
      group = {
        name: (name || main.map((p) => full(p)).join(' y ')).slice(0, 160),
        contactName: null,
        contactEmail: null,
        contactPhone: null,
        allowedPlusOnes: 0,
        guests: [],
      };
      if (name) groups.set(plain(name), group);
      order.push(group);
    }
    group.guests.push(...guests);
    group.allowedPlusOnes = Math.min(10, group.allowedPlusOnes + extra);
  });

  if (!order.length && !existing.length)
    throw new SpreadsheetError(
      'No hay ningún invitado en la primera hoja del archivo.',
    );
  return {
    groups: order.map((g) => ({
      ...withContact(g),
      split: g.guests.length > FAMILY_MAX ? splitGroup(g) : null,
    })),
    existing,
    missing: [...inWedding].flatMap(([k, name]) =>
      found.has(k) ? [] : [name],
    ),
    warnings,
    ignored: titles.filter((t, i) => t && !columns[i]),
  };
}

/** A quién se escribe: quien tenga móvil o email, y si no, el primero. */
function withContact(g: SheetGroup): SheetGroup {
  const contact =
    g.guests.find((x) => x.phone) ?? g.guests.find((x) => x.email);
  return {
    ...g,
    contactName: full(contact ?? g.guests[0]).slice(0, 160),
    contactPhone: contact?.phone ?? null,
    contactEmail:
      contact?.email ?? g.guests.find((x) => x.email)?.email ?? null,
  };
}

/** Una invitación por persona; quien comparte móvil o email, junto. */
function splitGroup(g: SheetGroup): SheetGroup[] {
  const by = new Map<string, SheetGuest[]>();
  g.guests.forEach((x, i) => {
    const key = x.phone?.replace(/\D/g, '') || x.email || `#${i}`;
    by.set(key, [...(by.get(key) ?? []), x]);
  });
  return [...by.values()].map(alone);
}

/** Una invitación solo para ellos. */
const alone = (guests: SheetGuest[]): SheetGroup =>
  withContact({
    name: guests.map(full).join(' y ').slice(0, 160),
    contactName: null,
    contactEmail: null,
    contactPhone: null,
    allowedPlusOnes: 0,
    guests,
  });

/** Busca la fila de los títulos: puede haber un encabezado encima. */
function findColumns(rows: string[][]): {
  start: number;
  columns: (Field | null)[];
  titles: string[];
} {
  let best: { at: number; columns: (Field | null)[]; n: number } | null = null;
  rows.slice(0, 15).forEach((cells, at) => {
    const columns = cells.map(fieldOf);
    const n = new Set(columns.filter(Boolean)).size;
    if (columns.includes('name') && n > (best?.n ?? 0))
      best = { at, columns, n };
  });
  const found = best as { at: number; columns: (Field | null)[] } | null;
  if (found) {
    const columns = [...found.columns];
    // «Nombre» y «Nombre completo» a la vez: manda la primera.
    const first = columns.indexOf('name');
    columns.forEach((c, i) => {
      if (c === 'name' && i !== first) columns[i] = null;
    });
    return { start: found.at + 1, columns, titles: rows[found.at] };
  }
  // Una sola columna sin título: es la lista de nombres.
  const used = new Set(
    rows.flatMap((r) => r.flatMap((c, i) => (c ? [i] : []))),
  );
  if (used.size === 1) {
    const [at] = used;
    const columns: (Field | null)[] = Array.from(
      { length: at + 1 },
      () => null,
    );
    columns[at] = 'name';
    return { start: 0, columns, titles: [] };
  }
  throw new SpreadsheetError(
    'No encuentro la columna de los nombres. Pon un título encima de cada columna, por ejemplo: Nombre, Apellidos, Grupo, Móvil, Email.',
  );
}
