// Recordatorios: quién los ve, en qué grupo caen y cómo se entiende una frase
// del tipo "Recuérdame el martes a las 10 llamar a Javier".

import {
  plannerCan,
  type WeddingActor,
  type WeddingProfile,
} from './wedding-actor';

export type ReminderAudience = 'ME' | 'COUPLE' | 'VENUE';
export type ReminderOrigin = 'MANUAL' | 'ASSISTANT';

export const DEFAULT_TIME_ZONE = 'Europe/Madrid';

/** Hora del día (0 a 23) en España. */
export function localHour(now: Date): number {
  return Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: DEFAULT_TIME_ZONE,
    }).format(now),
  );
}

export interface ReminderRef {
  createdById: string;
  audience: ReminderAudience;
  assigneeId: string | null;
  wedding: { id: string; venueId: string | null } | null;
}

/**
 * Quien lo crea lo ve siempre. Además: los de novios, los novios de esa boda
 * (si va para uno solo, ese); los de finca, el equipo de la finca de la boda.
 */
export function canSeeReminder(actor: WeddingActor, r: ReminderRef): boolean {
  if (r.createdById === actor.userId) return true;
  if (!r.wedding) return false;
  if (r.audience === 'COUPLE') {
    return (
      actor.coupleWeddingIds.includes(r.wedding.id) &&
      (!r.assigneeId || r.assigneeId === actor.userId)
    );
  }
  if (r.audience === 'VENUE') {
    return (
      r.wedding.venueId !== null &&
      actor.venues.some((v) => v.venueId === r.wedding!.venueId)
    );
  }
  return false;
}

/** Borrar o cambiar el texto: solo quien lo creó. */
export function canEditReminder(actor: WeddingActor, r: ReminderRef): boolean {
  return r.createdById === actor.userId;
}

/**
 * Para quién puede crear cada uno: para sí mismo, siempre; para los novios,
 * el organizador (con escritura) o los propios novios; para la finca, el
 * organizador o el equipo de la finca de la boda.
 */
export function canCreateReminder(
  actor: WeddingActor,
  audience: ReminderAudience,
  wedding: { id: string; venueId: string | null } | null,
): string | null {
  if (audience === 'ME') return null;
  if (!wedding) return 'Elige la boda del recordatorio.';
  if (audience === 'COUPLE') {
    if (
      plannerCan(actor, 'weddings', 'WRITE', wedding.id) ||
      actor.coupleWeddingIds.includes(wedding.id)
    )
      return null;
    return 'Solo la organización o los novios crean recordatorios para los novios.';
  }
  if (!wedding.venueId) return 'Esta boda todavía no tiene finca.';
  if (
    plannerCan(actor, 'weddings', 'WRITE', wedding.id) ||
    actor.venues.some((v) => v.venueId === wedding.venueId)
  )
    return null;
  return 'Solo la organización o la finca crean recordatorios para la finca.';
}

/**
 * Deja al actor solo con el perfil de una vista: así la finca nunca ve
 * importes aunque la persona también sea organizadora, y los novios solo su
 * boda. `null` si no tiene ese perfil.
 */
export function actorForView(
  actor: WeddingActor,
  view: WeddingProfile,
): WeddingActor | null {
  if (view === 'PLANNER') {
    if (!actor.planner.read) return null;
    return { ...actor, venues: [], coupleWeddingIds: [], catererIds: [] };
  }
  if (view === 'VENUE') {
    if (!actor.venues.length) return null;
    return {
      ...actor,
      planner: { read: false, write: false },
      coupleWeddingIds: [],
      catererIds: [],
    };
  }
  if (view === 'CATERER') {
    if (!actor.catererIds?.length) return null;
    return {
      ...actor,
      planner: { read: false, write: false },
      venues: [],
      coupleWeddingIds: [],
    };
  }
  if (!actor.coupleWeddingIds.length) return null;
  return {
    ...actor,
    planner: { read: false, write: false },
    venues: [],
    catererIds: [],
  };
}

// ── Grupos de la lista ───────────────────────────────────────────────────

export type ReminderGroup = 'LATE' | 'TODAY' | 'WEEK' | 'LATER' | 'DONE';

/** Atrasados, hoy, próximos 7 días, más adelante o hechos (en la zona horaria). */
export function reminderGroup(
  dueAt: Date,
  done: boolean,
  now: Date,
  timeZone = DEFAULT_TIME_ZONE,
): ReminderGroup {
  if (done) return 'DONE';
  const today = localDate(now, timeZone);
  const day = localDate(dueAt, timeZone);
  if (dueAt.getTime() < now.getTime() && day < today) return 'LATE';
  if (day === today) return 'TODAY';
  if (dueAt.getTime() < now.getTime()) return 'LATE';
  if (day <= addDays(today, 7)) return 'WEEK';
  return 'LATER';
}

// ── Fechas en la zona horaria de la persona ──────────────────────────────

/** "2026-12-07" del instante en esa zona. */
export function localDate(at: Date, timeZone = DEFAULT_TIME_ZONE): string {
  const p = parts(at, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Instante UTC de una fecha y hora locales ("2026-12-08", 10, 0). */
export function zonedToUtc(
  date: string,
  hour: number,
  minute: number,
  timeZone = DEFAULT_TIME_ZONE,
): Date {
  const [y, m, d] = date.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, hour, minute);
  // Dos pasadas para acertar también en el cambio de hora.
  let utc = guess - offsetMs(new Date(guess), timeZone);
  utc = guess - offsetMs(new Date(utc), timeZone);
  return new Date(utc);
}

/** Día de la semana (0 = domingo) de una fecha "YYYY-MM-DD". */
function weekday(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

function parts(at: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  });
  const out: Record<string, number> = {};
  for (const p of f.formatToParts(at)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return out as {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
  };
}

function offsetMs(at: Date, timeZone: string): number {
  const p = parts(at, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(at.getTime() / 60000) * 60000;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

// ── Frase → recordatorio ─────────────────────────────────────────────────

export interface ParsedReminder {
  title: string;
  /** Fecha local "YYYY-MM-DD". */
  date: string;
  hour: number;
  minute: number;
  /** Si la frase decía la hora (si no, 9:00). */
  hasTime: boolean;
  dueAt: Date;
}

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};

const MONTHS: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

/** Sin tildes y en minúsculas, conservando la longitud (para recortar). */
function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Entiende frases como "Recuérdame el martes a las 10 llamar a Javier",
 * "mañana por la tarde revisar la factura" o "el 15 de diciembre a las 9:30
 * pagar a la banda". Lo que no es fecha ni hora queda como título. Sin día,
 * hoy (o mañana si la hora ya ha pasado); sin hora, las 9:00.
 */
export function parseReminderText(
  text: string,
  now = new Date(),
  timeZone = DEFAULT_TIME_ZONE,
): ParsedReminder {
  // Se busca sobre la versión sin tildes y en minúsculas (`work`) y se recorta
  // a la vez `source`, el texto sin tildes con sus mayúsculas: tienen la misma
  // longitud, así que las posiciones casan.
  const keepOriginal = text.trim();
  let work = fold(keepOriginal);
  let source = keepOriginal.normalize('NFD').replace(/[̀-ͯ]/g, '');

  const today = localDate(now, timeZone);
  let date: string | null = null;
  let hour: number | null = null;
  let minute = 0;

  const cut = (re: RegExp): RegExpMatchArray | null => {
    const m = work.match(re);
    if (!m || m.index === undefined) return null;
    work = work.slice(0, m.index) + ' ' + work.slice(m.index + m[0].length);
    source =
      source.slice(0, m.index) + ' ' + source.slice(m.index + m[0].length);
    return m;
  };

  // Hora: "a las 10", "a las 10:30", "a la 1", "a las 5 de la tarde".
  const time = cut(
    /\b(?:a\s+las?|sobre\s+las?|hacia\s+las?)\s+(\d{1,2})(?:[:.h](\d{2}))?\s*(?:h\b|horas?\b)?(?:\s+de\s+la\s+(manana|tarde|noche|madrugada))?/,
  );
  if (time) {
    hour = Number(time[1]);
    minute = time[2] ? Number(time[2]) : 0;
    const part = time[3];
    if ((part === 'tarde' || part === 'noche') && hour < 12) hour += 12;
    if (!part && hour >= 1 && hour <= 7) hour += 12; // "a las 5" → 17:00
  } else if (cut(/\b(?:a\s+)?mediodia\b/)) {
    hour = 13;
  } else {
    const part = cut(/\bpor\s+la\s+(manana|tarde|noche)\b/);
    if (part) hour = part[1] === 'manana' ? 9 : part[1] === 'tarde' ? 17 : 20;
  }

  // Día.
  let m: RegExpMatchArray | null;
  if (cut(/\bpasado\s+manana\b/)) {
    date = addDays(today, 2);
  } else if (cut(/\bmanana\b/)) {
    date = addDays(today, 1);
  } else if (cut(/\bhoy\b|\besta\s+(?:tarde|noche|manana)\b/)) {
    date = today;
  } else if ((m = cut(/\ben\s+(\d{1,2})\s+dias?\b/))) {
    date = addDays(today, Number(m[1]));
  } else if (
    cut(/\b(?:la\s+)?semana\s+que\s+viene\b|\bla\s+proxima\s+semana\b/)
  ) {
    date = addDays(today, 7);
  } else if (
    (m = cut(
      /\b(?:el\s+)?(?:(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s+)?(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+de\s+(\d{4}))?\b/,
    ))
  ) {
    date = nextDate(
      today,
      Number(m[2]),
      MONTHS[m[3]],
      m[4] ? Number(m[4]) : null,
    );
  } else if ((m = cut(/\b(?:el\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
    const year = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : null;
    date = nextDate(today, Number(m[1]), Number(m[2]), year);
  } else if (
    (m = cut(
      /\b(?:el\s+|este\s+|el\s+proximo\s+|proximo\s+)?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?:\s+que\s+viene)?\b/,
    ))
  ) {
    const target = WEEKDAYS[m[1]];
    let diff = (target - weekday(today) + 7) % 7;
    if (diff === 0) diff = 7;
    date = addDays(today, diff);
  } else if ((m = cut(/\bel\s+(?:dia\s+)?(\d{1,2})\b/))) {
    const [y, mo] = today.split('-').map(Number);
    date = nextDate(today, Number(m[1]), mo, null, y);
  }

  const hasTime = hour !== null;
  if (hour === null) hour = 9;
  if (hour > 23) hour = 23;
  if (minute > 59) minute = 0;
  if (!date) {
    date = today;
    // Sin día y con la hora ya pasada, mañana.
    if (zonedToUtc(date, hour, minute, timeZone).getTime() <= now.getTime())
      date = addDays(today, 1);
  }

  const title = cleanTitle(source, keepOriginal);
  return {
    title,
    date,
    hour,
    minute,
    hasTime,
    dueAt: zonedToUtc(date, hour, minute, timeZone),
  };
}

/** Próxima vez que cae ese día y mes (este año o el siguiente). */
function nextDate(
  today: string,
  day: number,
  month: number,
  year: number | null,
  baseYear?: number,
): string {
  const y0 = year ?? baseYear ?? Number(today.slice(0, 4));
  const d = Math.min(Math.max(day, 1), 31);
  const mo = Math.min(Math.max(month, 1), 12);
  let candidate = `${y0}-${pad(mo)}-${pad(d)}`;
  if (!year && candidate < today) {
    if (baseYear !== undefined) {
      // "el 3" cuando ya ha pasado: el mes que viene.
      const next = new Date(Date.UTC(y0, mo, d));
      candidate = next.toISOString().slice(0, 10);
    } else {
      candidate = `${y0 + 1}-${pad(mo)}-${pad(d)}`;
    }
  }
  return candidate;
}

/**
 * Título a partir del texto sin la fecha ni la hora: quita "recuérdame",
 * conectores sueltos y espacios, y recupera las tildes del original.
 */
function cleanTitle(stripped: string, original: string): string {
  // Recupera las tildes: el texto recortado y el original sin tildes tienen
  // las palabras en el mismo orden.
  const words = stripped.split(/\s+/).filter(Boolean);
  const originalWords = original.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let j = 0;
  for (const w of words) {
    const fw = fold(w);
    while (j < originalWords.length && fold(originalWords[j]) !== fw) j++;
    out.push(j < originalWords.length ? originalWords[j++] : w);
  }
  let title = out.join(' ');
  title = title
    .replace(
      /^\s*(?:recu[ée]rd(?:a|ame|anos|ale|ales|amelo)|recordar(?:me)?|av[ií]sa(?:me|nos)?|apunta(?:me)?|tengo\s+que|hay\s+que)\b[\s,:]*/i,
      '',
    )
    .replace(/^\s*(?:que|de|el|la|para)\s+/i, '')
    .replace(/\s+(?:el|la|a|de|para|que|y)\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;])/g, '$1')
    .replace(/^[,.;:\s]+|[,;:\s]+$/g, '')
    .trim();
  if (!title) return 'Recordatorio';
  return (title.charAt(0).toUpperCase() + title.slice(1)).slice(0, 200);
}
