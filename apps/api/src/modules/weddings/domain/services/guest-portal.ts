// El portal del invitado: qué se enseña en su enlace y cuándo. Reglas puras,
// sin Nest ni Prisma.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Los detalles se retiran dos días después (cubre la tornaboda). */
const OVER_AFTER_MS = 2 * DAY;
/** Hasta cuándo cuenta un momento como parte del día (fiesta de madrugada). */
const WEDDING_DAY_MS = 30 * HOUR;

/** ¿Ha pasado ya la boda? `date` es el día a las 00:00 UTC. */
export function weddingOver(date: Date | null, now = new Date()): boolean {
  return !!date && now.getTime() >= date.getTime() + OVER_AFTER_MS;
}

/** Búsqueda en Google Maps: abre la app en el móvil y la web en ordenador. */
export function mapsUrl(place: {
  name?: string | null;
  address?: string | null;
  city?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}): string | null {
  const point =
    place.latitude != null && place.longitude != null
      ? `${place.latitude},${place.longitude}`
      : [place.name, place.address, place.city].filter(Boolean).join(', ');
  return point
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(point)}`
    : null;
}

export interface CalendarEvent {
  title: string;
  location: string | null;
  /** El programa: la cita empieza con lo primero, que puede ser el autobús. */
  program: string[];
  allDay: boolean;
  start: Date;
  end: Date;
}

/**
 * La cita para el calendario: del primer al último momento que ven los
 * invitados ese día o, si aún no hay horas, el día entero.
 */
export function calendarEvent(w: {
  title: string;
  date: Date | null;
  location: string | null;
  moments: { title: string; startsAt: Date; endsAt: Date | null }[];
}): CalendarEvent | null {
  if (!w.date) return null;
  const day = w.date.getTime();
  const that = w.moments.filter((m) => {
    const t = m.startsAt.getTime();
    return t >= day - 2 * HOUR && t < day + WEDDING_DAY_MS;
  });
  const base = {
    title: w.title,
    location: w.location,
    program: that
      .slice()
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
      .map((m) => `${hour.format(m.startsAt)} ${m.title}`),
  };
  if (!that.length)
    return {
      ...base,
      allDay: true,
      start: w.date,
      end: new Date(day + DAY),
    };
  return {
    ...base,
    allDay: false,
    start: new Date(Math.min(...that.map((m) => m.startsAt.getTime()))),
    end: new Date(
      Math.max(
        ...that.map((m) => (m.endsAt ?? m.startsAt).getTime()),
        // Sin hora de fin, al menos una hora.
        Math.min(...that.map((m) => m.startsAt.getTime())) + HOUR,
      ),
    ),
  };
}

const hour = new Intl.DateTimeFormat('es-ES', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Madrid',
});

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
const range = (e: CalendarEvent): [string, string] =>
  e.allDay
    ? [stamp(e.start).slice(0, 8), stamp(e.end).slice(0, 8)]
    : [stamp(e.start), stamp(e.end)];

export function googleCalendarUrl(e: CalendarEvent): string {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: range(e).join('/'),
    ...(e.location ? { location: e.location } : {}),
    ...(e.program.length ? { details: e.program.join('\n') } : {}),
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

const escapeText = (v: string) =>
  v.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** RFC 5545: líneas de 75 bytes como mucho, sin partir una letra. */
function fold(line: string): string {
  const out: string[] = [];
  let part = '';
  for (const ch of line) {
    if (Buffer.byteLength(part + ch) > 73) {
      out.push(part);
      part = '';
    }
    part += ch;
  }
  return [...out, part].join('\r\n ');
}

export function icsFile(
  e: CalendarEvent,
  extra: { uid: string; url: string; now?: Date },
): string {
  const [start, end] = range(e);
  const kind = e.allDay ? ';VALUE=DATE' : '';
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Unaly//Bodas//ES',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${extra.uid}`,
    `DTSTAMP:${stamp(extra.now ?? new Date())}`,
    `DTSTART${kind}:${start}`,
    `DTEND${kind}:${end}`,
    `SUMMARY:${escapeText(e.title)}`,
    ...(e.location ? [`LOCATION:${escapeText(e.location)}`] : []),
    `DESCRIPTION:${escapeText([...e.program, `Todos los detalles: ${extra.url}`].join('\n'))}`,
    `URL:${extra.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}
