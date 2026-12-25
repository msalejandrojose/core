import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import type { Tone } from '../format';

type S = components['schemas'];
export type Appointment = S['AppointmentDto'];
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
