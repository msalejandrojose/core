import type { components } from '@core/api-client';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { formatDay } from './format';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';

type S = components['schemas'];
export type WeddingContext = S['WeddingContextDto'];
export type WeddingProfile = WeddingContext['profiles'][number];
export type WeddingListItem = S['WeddingListItemDto'];
export type WeddingDetail = S['WeddingDetailDto'];
export type WeddingStatus = WeddingListItem['status'];
export type WeddingStatusCounts = S['WeddingStatusCountsDto'];
export type WeddingPack = S['WeddingPackDto'];
export type WeddingPerson = S['WeddingPersonDto'];
export type CreateWeddingBody = S['CreateWeddingDto'];
export type UpdateWeddingBody = S['UpdateWeddingDto'];
export type Venue = S['VenueDto'];
export type VenueDetail = S['VenueDetailDto'];
export type VenueInput = S['VenueInputDto'];
export type VenueSpace = S['VenueSpaceDto'];
export type VenueSpaceInput = S['VenueSpaceInputDto'];
export type VenueMember = S['VenueMemberDto'];
export type InviteVenueMemberBody = S['InviteVenueMemberDto'];
export type VenueAvailability = S['VenueAvailabilityDto'];

const fail = (fallback: string) => (error: unknown) =>
  toast.error(getApiErrorMessage(error, fallback));

// ── Perfil ───────────────────────────────────────────────────────────────

/** Perfil del usuario en bodas (organizador, finca, novios). */
export function useWeddingContext(enabled = true) {
  return useQuery({
    queryKey: ['weddings', 'me'],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/me');
      if (error) throw error;
      return data;
    },
  });
}

// ── Bodas ────────────────────────────────────────────────────────────────

export interface WeddingsQuery {
  page: number;
  limit?: number;
  status?: WeddingStatus[];
  venueId?: string;
  q?: string;
  from?: string;
  to?: string;
}

export function useWeddings(query: WeddingsQuery, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['weddings', 'list', query],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings', {
        params: {
          query: {
            page: query.page,
            limit: query.limit ?? 25,
            status: query.status?.length ? query.status : undefined,
            venueId: query.venueId,
            q: query.q || undefined,
            from: query.from,
            to: query.to,
          },
        },
      });
      if (error) throw error;
      return data as unknown as {
        data: WeddingListItem[];
        meta: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
        };
      };
    },
  });
}

export function useWeddingStatusCounts() {
  return useQuery({
    queryKey: ['weddings', 'status-counts'],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/status-counts');
      if (error) throw error;
      return data;
    },
  });
}

export function useWedding(id: string | undefined) {
  return useQuery({
    queryKey: ['weddings', 'detail', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}', {
        params: { path: { id: id! } },
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useWeddingPacks() {
  return useQuery({
    queryKey: ['weddings', 'packs'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/packs');
      if (error) throw error;
      return data;
    },
  });
}

export function useWeddingPlanners(enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['weddings', 'planners'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/planners');
      if (error) throw error;
      return data;
    },
  });
}

export function useCreateWedding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateWeddingBody) => {
      const { data, error } = await apiClient.POST('/weddings', { body });
      if (error) throw error;
      return data;
    },
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['weddings'] });
      void qc.invalidateQueries({ queryKey: ['wedding-venues'] });
    },
  });
}

export function useUpdateWedding(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateWeddingBody) => {
      const { data, error } = await apiClient.PATCH('/weddings/{id}', {
        params: { path: { id } },
        body,
      });
      if (error) throw error;
      return data;
    },
    onSuccess(data, body) {
      qc.setQueryData(['weddings', 'detail', id], data);
      void qc.invalidateQueries({ queryKey: ['weddings', 'list'] });
      void qc.invalidateQueries({ queryKey: ['weddings', 'status-counts'] });
      void qc.invalidateQueries({ queryKey: ['wedding-venues'] });
      const onlyDeadline =
        Object.keys(body).length === 1 && 'rsvpDeadline' in body;
      toast.success(
        !onlyDeadline
          ? 'Boda actualizada'
          : body.rsvpDeadline
            ? `Fecha límite guardada: ${formatDay(body.rsvpDeadline)}`
            : 'Fecha límite quitada',
      );
    },
    onError: fail('No se pudo guardar la boda'),
  });
}

export function useInviteCouple(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (email: string | null) => {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/invite-couple',
        {
          params: { path: { id } },
          body: { email },
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      qc.setQueryData(['weddings', 'detail', id], data);
      toast.success('Invitación enviada a la pareja');
    },
    onError: fail('No se pudo enviar la invitación'),
  });
}

// ── Fincas ───────────────────────────────────────────────────────────────

export function useVenues(query: { q?: string; isActive?: boolean } = {}) {
  return useQuery({
    queryKey: ['wedding-venues', 'list', query],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-venues', {
        params: {
          query: { q: query.q || undefined, isActive: query.isActive },
        },
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useVenue(id: string | undefined) {
  return useQuery({
    queryKey: ['wedding-venues', 'detail', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-venues/{id}', {
        params: { path: { id: id! } },
      });
      if (error) throw error;
      return data;
    },
  });
}

export function useVenueAvailability(date: string | null) {
  return useQuery({
    queryKey: ['wedding-venues', 'availability', date],
    enabled: Boolean(date),
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-venues/availability',
        {
          params: { query: { date: date! } },
        },
      );
      if (error) throw error;
      return data;
    },
  });
}

export function useCreateVenue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: VenueInput) => {
      const { data, error } = await apiClient.POST('/wedding-venues', { body });
      if (error) throw error;
      return data;
    },
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['wedding-venues'] });
      toast.success('Finca dada de alta');
    },
    onError: fail('No se pudo dar de alta la finca'),
  });
}

export function useUpdateVenue(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Partial<VenueInput>) => {
      const { data, error } = await apiClient.PATCH('/wedding-venues/{id}', {
        params: { path: { id } },
        body,
      });
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      qc.setQueryData(['wedding-venues', 'detail', id], data);
      void qc.invalidateQueries({ queryKey: ['wedding-venues', 'list'] });
      toast.success('Ficha guardada');
    },
    onError: fail('No se pudo guardar la finca'),
  });
}

// ── Espacios ─────────────────────────────────────────────────────────────

export function useVenueSpaces(venueId: string | undefined) {
  return useQuery({
    queryKey: ['wedding-venues', 'spaces', venueId],
    enabled: Boolean(venueId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-venues/{id}/spaces',
        {
          params: { path: { id: venueId! } },
        },
      );
      if (error) throw error;
      return data;
    },
  });
}

function useSpacesInvalidation(venueId: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({
      queryKey: ['wedding-venues', 'spaces', venueId],
    });
    void qc.invalidateQueries({
      queryKey: ['wedding-venues', 'detail', venueId],
    });
    void qc.invalidateQueries({ queryKey: ['wedding-venues', 'list'] });
  };
}

export function useSaveVenueSpace(venueId: string) {
  const invalidate = useSpacesInvalidation(venueId);
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id?: string;
      body: VenueSpaceInput;
    }) => {
      const { data, error } = id
        ? await apiClient.PATCH('/wedding-venues/{id}/spaces/{spaceId}', {
            params: { path: { id: venueId, spaceId: id } },
            body,
          })
        : await apiClient.POST('/wedding-venues/{id}/spaces', {
            params: { path: { id: venueId } },
            body,
          });
      if (error) throw error;
      return data;
    },
    onSuccess(_d, vars) {
      invalidate();
      toast.success(vars.id ? 'Espacio guardado' : 'Espacio añadido');
    },
    onError: fail('No se pudo guardar el espacio'),
  });
}

export function useDeleteVenueSpace(venueId: string) {
  const invalidate = useSpacesInvalidation(venueId);
  return useMutation({
    mutationFn: async (spaceId: string) => {
      const { data, error } = await apiClient.DELETE(
        '/wedding-venues/{id}/spaces/{spaceId}',
        { params: { path: { id: venueId, spaceId } } },
      );
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      invalidate();
      toast.success(
        data?.result === 'deactivated'
          ? 'El espacio ya se usó en alguna boda: lo hemos desactivado'
          : 'Espacio eliminado',
      );
    },
    onError: fail('No se pudo quitar el espacio'),
  });
}

// ── Equipo de la finca ───────────────────────────────────────────────────

export function useVenueMembers(venueId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['wedding-venues', 'members', venueId],
    enabled: Boolean(venueId) && enabled,
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-venues/{id}/members',
        {
          params: { path: { id: venueId! } },
        },
      );
      if (error) throw error;
      return data;
    },
  });
}

export function useInviteVenueMember(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: InviteVenueMemberBody) => {
      const { data, error } = await apiClient.POST(
        '/wedding-venues/{id}/members',
        {
          params: { path: { id: venueId } },
          body,
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      qc.setQueryData(['wedding-venues', 'members', venueId], data);
      void qc.invalidateQueries({ queryKey: ['wedding-venues', 'list'] });
      void qc.invalidateQueries({
        queryKey: ['wedding-venues', 'detail', venueId],
      });
      toast.success('Acceso enviado por email');
    },
    onError: fail('No se pudo dar acceso'),
  });
}

export function useRemoveVenueMember(venueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await apiClient.DELETE(
        '/wedding-venues/{id}/members/{userId}',
        {
          params: { path: { id: venueId, userId } },
        },
      );
      if (error) throw error;
    },
    onSuccess() {
      void qc.invalidateQueries({
        queryKey: ['wedding-venues', 'members', venueId],
      });
      void qc.invalidateQueries({ queryKey: ['wedding-venues', 'list'] });
      toast.success('Acceso retirado');
    },
    onError: fail('No se pudo quitar el acceso'),
  });
}
