import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import type { Tone } from '../format';

type S = components['schemas'];
export type Appointment = S['AppointmentDto'];
export type AppointmentOption = S['AppointmentOptionDto'];
export type AgendaHour = S['AgendaHourDto'];
export type HostType = 'venue' | 'caterer';

export const APPOINTMENT_LABEL: Record<Appointment['kind'], string> = {
  TASTING: 'Prueba de menú',
  VISIT: 'Visita a la finca',
};

export const APPOINTMENT_STATUS: Record<
  Appointment['status'],
  { label: string; tone: Tone }
> = {
  REQUESTED: { label: 'Por confirmar', tone: 'amber' },
  CONFIRMED: { label: 'Confirmada', tone: 'green' },
  DECLINED: { label: 'No puede ser', tone: 'neutral' },
  CANCELLED: { label: 'Cancelada', tone: 'neutral' },
};

/** "Sábado, 16 de enero, 12:00", siempre en hora de España. */
export function slotLabel(value: string): string {
  const s = new Date(value).toLocaleString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const DAY_FORMAT = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Madrid',
});
const HOUR_FORMAT = new Intl.DateTimeFormat('es-ES', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Madrid',
});

export const hourLabel = (value: string) => HOUR_FORMAT.format(new Date(value));

/** El día de la cita, "2027-01-16", en hora de España. */
export const slotDay = (value: string) =>
  new Date(value).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

/** Los huecos libres por día, para elegir primero el día y luego la hora. */
export function slotsByDay(
  slots: string[],
): { day: string; hours: { at: string; label: string }[] }[] {
  const days = new Map<string, { at: string; label: string }[]>();
  for (const at of slots) {
    const d = new Date(at);
    const day = DAY_FORMAT.format(d);
    const hour = { at, label: HOUR_FORMAT.format(d) };
    days.set(day, [...(days.get(day) ?? []), hour]);
  }
  return [...days].map(([day, hours]) => ({
    day: day.charAt(0).toUpperCase() + day.slice(1),
    hours,
  }));
}

const KEY = 'wedding-appointments';

export function useAppointments() {
  return useQuery({
    queryKey: [KEY, 'list'],
    refetchOnMount: 'always',
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-appointments');
      if (error) throw error;
      return data;
    },
  });
}

/** Qué citas se pueden poner para una boda y en qué huecos libres. */
export function useAppointmentOptions(weddingId: string) {
  return useQuery({
    queryKey: [KEY, 'options', weddingId],
    enabled: !!weddingId,
    refetchOnMount: 'always',
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-appointments/options',
        { params: { query: { weddingId } } },
      );
      if (error) throw error;
      return data;
    },
  });
}

export function useCreateAppointment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: S['CreateAppointmentDto']) => {
      const { data, error } = await apiClient.POST('/wedding-appointments', {
        body,
      });
      if (error || !data) throw error;
      return data;
    },
    onSuccess: (a) =>
      toast.success(
        a.status === 'CONFIRMED'
          ? 'Cita puesta. Ya hemos avisado a la pareja.'
          : `Cita pedida. Falta que ${a.placeName} la confirme.`,
      ),
    onError: (e) =>
      toast.error(getApiErrorMessage(e, 'No se ha podido pedir la cita.')),
    // También si falla: puede que otra persona haya cogido ese hueco.
    onSettled: () => void qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export type AppointmentAction = 'confirm' | 'decline' | 'cancel';

const DONE: Record<AppointmentAction, string> = {
  confirm: 'Cita confirmada. Ya les hemos avisado.',
  decline: 'Les hemos avisado de que no puede ser.',
  cancel: 'Cita cancelada',
};

export function useAnswerAppointment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      action,
    }: {
      id: string;
      action: AppointmentAction;
    }) => {
      const params = { path: { id } };
      const { data, error } =
        action === 'confirm'
          ? await apiClient.POST('/wedding-appointments/{id}/confirm', {
              params,
            })
          : action === 'decline'
            ? await apiClient.POST('/wedding-appointments/{id}/decline', {
                params,
              })
            : await apiClient.POST('/wedding-appointments/{id}/cancel', {
                params,
              });
      if (error) throw error;
      return data;
    },
    onSuccess: (_, { action }) => toast.success(DONE[action]),
    onError: (e) =>
      toast.error(getApiErrorMessage(e, 'No se ha podido guardar.')),
    // También si falla: puede que la otra parte la haya cambiado.
    onSettled: () => void qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export function useAgenda(type: HostType, hostId: string) {
  return useQuery({
    queryKey: [KEY, 'agenda', type, hostId],
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-appointments/agenda/{type}/{hostId}',
        { params: { path: { type, hostId } } },
      );
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveAgenda(type: HostType, hostId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (hours: AgendaHour[]) => {
      const { data, error } = await apiClient.PUT(
        '/wedding-appointments/agenda/{type}/{hostId}',
        { params: { path: { type, hostId } }, body: { hours } },
      );
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      qc.setQueryData([KEY, 'agenda', type, hostId], data);
      toast.success('Horario guardado');
    },
    onError: (e) =>
      toast.error(getApiErrorMessage(e, 'No se ha podido guardar.')),
  });
}
