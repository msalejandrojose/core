// Citas: pruebas de menú con el catering (o con la finca, si cocina ella) y
// visitas a la finca. Cada finca y cada catering dice qué horas de la semana
// atiende; los huecos son esas horas menos lo que ya tiene ocupado.

import { addDays, localDate, zonedToUtc } from './reminders';
import {
  canEditVenue,
  plannerCan,
  venueRoleOf,
  type WeddingActor,
} from './wedding-actor';

export const APPOINTMENT_KINDS = ['TASTING', 'VISIT'] as const;
export type AppointmentKind = (typeof APPOINTMENT_KINDS)[number];

export const APPOINTMENT_STATUSES = [
  'REQUESTED',
  'CONFIRMED',
  'DECLINED',
  'CANCELLED',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Con quién es la cita. */
export type AppointmentHost = { venueId: string } | { supplierId: string };

export interface AgendaHour {
  /** 1 = lunes … 7 = domingo. */
  weekday: number;
  /** Minutos desde las 00:00, hora de España. */
  startMinute: number;
  endMinute: number;
  slotMinutes: number;
}

export interface Slot {
  startsAt: Date;
  endsAt: Date;
}

/** Con menos margen que esto, a la finca no le da tiempo a organizarse. */
export const MIN_NOTICE_HOURS = 24;
export const HORIZON_DAYS = 90;
export const MAX_AGENDA_HOURS = 21;

export const APPOINTMENT_NAME: Record<AppointmentKind, string> = {
  TASTING: 'prueba de menú',
  VISIT: 'visita',
};

export const hostKey = (h: AppointmentHost): string =>
  'venueId' in h ? h.venueId : h.supplierId;

/** Dos citas en pie no pueden tener la misma (es única en la base de datos). */
export const slotKey = (h: AppointmentHost, startsAt: Date): string =>
  `${hostKey(h)}|${startsAt.toISOString()}`;

/** Huecos libres entre dos días, del más próximo al más lejano. */
export function freeSlots(
  hours: AgendaHour[],
  busy: { taken: Slot[]; days: Set<string> },
  range: { from?: string; to?: string; now: Date },
): Slot[] {
  const today = localDate(range.now);
  const last = addDays(today, HORIZON_DAYS);
  const to = range.to && range.to < last ? range.to : last;
  const earliest = range.now.getTime() + MIN_NOTICE_HOURS * 3600_000;
  const out: Slot[] = [];
  let day = range.from && range.from > today ? range.from : today;
  for (; day <= to; day = addDays(day, 1)) {
    if (busy.days.has(day)) continue;
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
    for (const h of hours) {
      if (h.weekday !== weekday) continue;
      for (
        let m = h.startMinute;
        m + h.slotMinutes <= h.endMinute;
        m += h.slotMinutes
      ) {
        const startsAt = zonedToUtc(day, Math.floor(m / 60), m % 60);
        const endsAt = new Date(startsAt.getTime() + h.slotMinutes * 60_000);
        if (startsAt.getTime() < earliest) continue;
        if (busy.taken.some((t) => t.startsAt < endsAt && t.endsAt > startsAt))
          continue;
        out.push({ startsAt, endsAt });
      }
    }
  }
  return out.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/** Por qué no vale un horario, o `null` si vale. */
export function agendaProblem(hours: AgendaHour[]): string | null {
  if (hours.length > MAX_AGENDA_HOURS) return 'Son demasiados tramos.';
  for (const h of hours) {
    if (h.endMinute <= h.startMinute)
      return 'La hora de cierre tiene que ser posterior a la de apertura.';
    if (h.endMinute - h.startMinute < h.slotMinutes)
      return 'En ese tramo no cabe ninguna cita.';
  }
  const overlap = hours.some((a, i) =>
    hours.some(
      (b, j) =>
        j > i &&
        a.weekday === b.weekday &&
        a.startMinute < b.endMinute &&
        b.startMinute < a.endMinute,
    ),
  );
  return overlap ? 'Hay dos tramos del mismo día que se pisan.' : null;
}

/** Es de la finca o del catering con quien es la cita. */
export function isHost(actor: WeddingActor, h: AppointmentHost): boolean {
  return 'venueId' in h
    ? venueRoleOf(actor, h.venueId) !== null
    : !!actor.catererIds?.includes(h.supplierId);
}

/** Confirmar o rechazar: quien recibe la cita o quien lleva las fincas. */
export function canDecide(actor: WeddingActor, h: AppointmentHost): boolean {
  return isHost(actor, h) || plannerCan(actor, 'venues', 'WRITE');
}

/** Cambiar las horas en las que se atiende. */
export function canEditAgenda(
  actor: WeddingActor,
  h: AppointmentHost,
): boolean {
  return 'venueId' in h ? canEditVenue(actor, h.venueId) : canDecide(actor, h);
}

/** "sábado, 10 de enero, 12:00" en hora de España. */
export function slotText(at: Date): string {
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  }).format(at);
}
