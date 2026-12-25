import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';

type S = components['schemas'];
export type VenueCalendar = S['VenueCalendarDto'];
export type CalendarDay = S['CalendarDayDto'];
export type SetDay = S['SetDayDto'];
export type Staff = S['StaffDto'];
export type StaffInput = S['StaffInputDto'];
export type WeddingStaff = S['WeddingStaffDto'];
export type Assignment = S['StaffAssignmentDto'];
export type AssignmentInput = S['AssignmentInputDto'];
export type WeddingSpaces = S['WeddingSpacesDto'];
export type SpaceBooking = S['SpaceBookingDto'];
export type SpaceBookingInput = S['SpaceBookingInputDto'];
export type Thread = S['ThreadDto'];
export type ThreadDetail = S['ThreadDetailDto'];
export type Message = S['MessageDto'];
export type NewThread = S['NewThreadDto'];
export type PartyRole = Message['authorRole'];

const fail = (fallback: string) => (error: unknown) =>
  toast.error(getApiErrorMessage(error, fallback));

function unwrap<T>(res: { data?: T; error?: unknown }): T {
  if (res.error) throw res.error;
  return res.data as T;
}

// ── Disponibilidad ───────────────────────────────────────────────────────

export function useVenueCalendar(venueId: string, from: string, to: string) {
  return useQuery({
    queryKey: ['venue-calendar', venueId, from, to],
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/wedding-venues/{id}/calendar', {
          params: { path: { id: venueId }, query: { from, to } },
        }),
      ),
  });
}

export function useSetDay(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ date, body }: { date: string; body: SetDay }) =>
      unwrap(
        await apiClient.PUT('/wedding-venues/{id}/calendar/{date}', {
          params: { path: { id: venueId, date } },
          body,
        }),
      ),
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['venue-calendar', venueId] });
      void qc.invalidateQueries({ queryKey: ['wedding-calendar'] });
      toast.success('Día actualizado');
    },
    onError: fail('No se pudo cambiar el día'),
  });
}

// ── Personal ─────────────────────────────────────────────────────────────

export function useStaff(venueId: string | undefined) {
  return useQuery({
    queryKey: ['venue-staff', venueId],
    enabled: !!venueId,
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/wedding-venues/{id}/staff', {
          params: { path: { id: venueId! } },
        }),
      ),
  });
}

export function useSaveStaff(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: StaffInput }) =>
      id
        ? unwrap(
            await apiClient.PATCH('/wedding-venue-staff/{staffId}', {
              params: { path: { staffId: id } },
              body,
            }),
          )
        : unwrap(
            await apiClient.POST('/wedding-venues/{id}/staff', {
              params: { path: { id: venueId } },
              body,
            }),
          ),
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['venue-staff', venueId] });
      toast.success('Guardado');
    },
    onError: fail('No se pudo guardar'),
  });
}

export function useDeleteStaff(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE(
        '/wedding-venue-staff/{staffId}',
        {
          params: { path: { staffId: id } },
        },
      );
      if (error) throw error;
    },
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['venue-staff', venueId] });
      toast.success('Quitado del personal');
    },
    onError: fail('No se pudo quitar'),
  });
}

export function useWeddingStaff(weddingId: string) {
  return useQuery({
    queryKey: ['wedding-staff', weddingId],
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/weddings/{id}/staff', {
          params: { path: { id: weddingId } },
        }),
      ),
  });
}

export function useSetWeddingStaff(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (assignments: AssignmentInput[]) =>
      unwrap(
        await apiClient.PUT('/weddings/{id}/staff', {
          params: { path: { id: weddingId } },
          body: { assignments },
        }),
      ),
    onSuccess(data) {
      qc.setQueryData(['wedding-staff', weddingId], data);
      void qc.invalidateQueries({ queryKey: ['venue-staff'] });
      toast.success('Personal guardado');
    },
    onError: fail('No se pudo guardar el personal'),
  });
}

// ── Espacios ─────────────────────────────────────────────────────────────

export function useWeddingSpaces(weddingId: string) {
  return useQuery({
    queryKey: ['wedding-spaces', weddingId],
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/weddings/{id}/spaces', {
          params: { path: { id: weddingId } },
        }),
      ),
  });
}

export function useSetWeddingSpaces(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (bookings: SpaceBookingInput[]) =>
      unwrap(
        await apiClient.PUT('/weddings/{id}/spaces', {
          params: { path: { id: weddingId } },
          body: { bookings },
        }),
      ),
    onSuccess(data) {
      qc.setQueryData(['wedding-spaces', weddingId], data);
      toast.success('Espacios guardados');
    },
    onError: fail('No se pudieron guardar los espacios'),
  });
}

// ── Mensajes ─────────────────────────────────────────────────────────────

export function useThreads(query: { weddingId?: string; venueId?: string }) {
  return useQuery({
    queryKey: ['wedding-threads', query],
    refetchInterval: 30_000,
    queryFn: async () =>
      unwrap(await apiClient.GET('/wedding-threads', { params: { query } })),
  });
}

export function useUnreadThreads() {
  return useQuery({
    queryKey: ['wedding-threads', 'unread'],
    refetchInterval: 60_000,
    queryFn: async () => unwrap(await apiClient.GET('/wedding-threads/unread')),
  });
}

export function useThread(threadId: string | null) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['wedding-thread', threadId],
    enabled: !!threadId,
    refetchInterval: 15_000,
    queryFn: async () => {
      const data = unwrap(
        await apiClient.GET('/wedding-threads/{threadId}', {
          params: { path: { threadId: threadId! } },
        }),
      );
      // Abrirlo lo marca como leído: refresca la lista y el contador.
      void qc.invalidateQueries({ queryKey: ['wedding-threads'] });
      return data;
    },
  });
}

export function useCreateThread() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: NewThread) =>
      unwrap(await apiClient.POST('/wedding-threads', { body })),
    onSuccess(data) {
      qc.setQueryData(['wedding-thread', data.thread.id], data);
      void qc.invalidateQueries({ queryKey: ['wedding-threads'] });
    },
    onError: fail('No se pudo abrir la conversación'),
  });
}

export function usePostMessage(threadId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { body: string; fileId?: string | null }) =>
      unwrap(
        await apiClient.POST('/wedding-threads/{threadId}/messages', {
          params: { path: { threadId } },
          body,
        }),
      ),
    onSuccess(data) {
      qc.setQueryData(['wedding-thread', threadId], data);
      void qc.invalidateQueries({ queryKey: ['wedding-threads'] });
    },
    onError: fail('No se pudo enviar el mensaje'),
  });
}

export const ROLE_LABEL: Record<PartyRole, string> = {
  PLANNER: 'Organización',
  VENUE: 'Finca',
  COUPLE: 'Novios',
  CATERER: 'Catering',
};

export const DAY_STATUS: Record<
  CalendarDay['status'],
  { label: string; tone: 'plum' | 'amber' | 'neutral'; cell: string }
> = {
  BOOKED: { label: 'Boda', tone: 'plum', cell: 'bg-primary text-white' },
  HOLD: {
    label: 'Pre-reserva',
    tone: 'amber',
    cell: 'bg-warning-soft text-warning',
  },
  BLOCKED: {
    label: 'Bloqueado',
    tone: 'neutral',
    cell: 'bg-secondary text-muted-foreground',
  },
};
