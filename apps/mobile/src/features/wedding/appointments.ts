import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { useLoad } from './use-load';

export type Appointment = components['schemas']['AppointmentDto'];
export type AppointmentOption = components['schemas']['AppointmentOptionDto'];

export const APPOINTMENT_NAME: Record<Appointment['kind'], string> = {
  TASTING: 'Prueba de menú',
  VISIT: 'Visita a la finca',
};

/** "Sábado, 16 de enero, 12:00", siempre en hora de España. */
export function slotText(iso: string): string {
  const s = new Date(iso).toLocaleString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const peopleText = (n: number | null): string | null =>
  n ? (n === 1 ? '1 persona' : `${n} personas`) : null;

/** Los huecos libres por día, para elegir primero el día y luego la hora. */
export function slotsByDay(
  slots: string[],
): { day: string; hours: { at: string; label: string }[] }[] {
  const days = new Map<string, { at: string; label: string }[]>();
  for (const at of slots) {
    // "Sábado, 16 de enero, 12:00": la hora va detrás de la última coma.
    const text = slotText(at);
    const cut = text.lastIndexOf(',');
    const day = text.slice(0, cut);
    const hour = { at, label: text.slice(cut + 1).trim() };
    days.set(day, [...(days.get(day) ?? []), hour]);
  }
  return [...days].map(([day, hours]) => ({ day, hours }));
}

export const useAppointments = (weddingId: string | undefined) =>
  useLoad<Appointment[]>(weddingId, () =>
    apiClient.GET('/wedding-appointments', {
      params: { query: { weddingId } },
    }),
  );
