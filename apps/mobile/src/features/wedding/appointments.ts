import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { useLoad } from './use-load';

export type Appointment = components['schemas']['AppointmentDto'];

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

export const useAppointments = (weddingId: string | undefined) =>
  useLoad<Appointment[]>(weddingId, () =>
    apiClient.GET('/wedding-appointments', {
      params: { query: { weddingId } },
    }),
  );
