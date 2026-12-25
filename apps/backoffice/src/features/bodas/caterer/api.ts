import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import { downloadKitchenExcel } from '../catering/kitchen-excel';
import { logKitchenDownload } from '../history/api';
import { noticesKey } from '../notices/api';
import type { DeliveryKind } from '../deliveries/api';
import type { Tone } from '../format';

type S = components['schemas'];
export type CatererOverview = S['CatererOverviewDto'];
export type CatererWedding = S['CatererWeddingDto'];
export type CatererSection = S['CatererSectionDto'];
type CatererMemberBody = S['InviteCatererMemberDto'];

const fail = (fallback: string) => (error: unknown) =>
  toast.error(getApiErrorMessage(error, fallback));

export function sectionMeta(s: CatererSection): { tone: Tone; label: string } {
  if (s.status === 'DRAFT') return { tone: 'neutral', label: 'En borrador' };
  if (s.status === 'NEW') return { tone: 'blue', label: 'Nueva' };
  if (s.status === 'CHANGED')
    return {
      tone: 'amber',
      label:
        s.changes.length === 1 ? '1 cambio' : `${s.changes.length} cambios`,
    };
  return { tone: 'green', label: 'Vista' };
}

export const sectionOf = (w: CatererOverview, kind: DeliveryKind) =>
  w.sections.find((s) => s.kind === kind)!;

// ── Sus bodas ────────────────────────────────────────────────────────────

const OVERVIEW = ['wedding-caterer', 'overview'] as const;
const detail = (id: string) => ['wedding-caterer', 'wedding', id] as const;

/** Se deja abierto en cocina: lo nuevo tiene que salir sin recargar. */
const LIVE = { refetchOnMount: 'always', refetchInterval: 60_000 } as const;

export function useCatererWeddings(enabled = true) {
  return useQuery({
    queryKey: OVERVIEW,
    enabled,
    ...LIVE,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-caterer/weddings');
      if (error) throw error;
      return data;
    },
  });
}

async function fetchWedding(id: string) {
  const { data, error } = await apiClient.GET(
    '/wedding-caterer/weddings/{id}',
    {
      params: { path: { id } },
    },
  );
  if (error) throw error;
  return data!;
}

export function useCatererWedding(id: string) {
  return useQuery({
    queryKey: detail(id),
    ...LIVE,
    queryFn: () => fetchWedding(id),
  });
}

export function useAcknowledge(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (s: CatererSection) => {
      const { data, error } = await apiClient.POST(
        '/wedding-caterer/weddings/{id}/{kind}/acknowledge',
        {
          params: { path: { id: weddingId, kind: s.kind } },
          body: { revision: s.revision },
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      qc.setQueryData(detail(weddingId), data);
      void qc.invalidateQueries({ queryKey: OVERVIEW });
      void qc.invalidateQueries({ queryKey: noticesKey });
      toast.success('Marcado como visto');
    },
    onError(error) {
      // Si ha cambiado algo mientras se miraba, que se vea lo nuevo.
      void qc.invalidateQueries({ queryKey: detail(weddingId) });
      toast.error(getApiErrorMessage(error, 'No se pudo guardar'));
    },
  });
}

/** Siempre con lo último: un Excel con una alergia de menos es peor que ninguno. */
export function useCatererExcel(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const w = await fetchWedding(weddingId);
      qc.setQueryData(detail(weddingId), w);
      if (!w.kitchen || !w.seating)
        throw new Error('Todavía no han entregado las alergias.');
      downloadKitchenExcel(w.kitchen, w.seating, false);
      void logKitchenDownload(weddingId);
    },
    onError: fail('No se pudo preparar el Excel'),
  });
}

// ── Quién entra (organización) ───────────────────────────────────────────

const members = (id: string) => ['wedding-suppliers', 'members', id] as const;

export function useCatererMembers(supplierId: string) {
  return useQuery({
    queryKey: members(supplierId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-suppliers/{supplierId}/members',
        { params: { path: { supplierId } } },
      );
      if (error) throw error;
      return data;
    },
  });
}

export function useInviteCatererMember(supplierId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: CatererMemberBody) => {
      const { data, error } = await apiClient.POST(
        '/wedding-suppliers/{supplierId}/members',
        { params: { path: { supplierId } }, body },
      );
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      qc.setQueryData(members(supplierId), data);
      toast.success('Acceso enviado por email');
    },
    onError: fail('No se pudo dar acceso'),
  });
}

export function useRemoveCatererMember(supplierId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await apiClient.DELETE(
        '/wedding-suppliers/{supplierId}/members/{userId}',
        { params: { path: { supplierId, userId } } },
      );
      if (error) throw error;
    },
    onSuccess() {
      void qc.invalidateQueries({ queryKey: members(supplierId) });
      toast.success('Acceso retirado');
    },
    onError: fail('No se pudo quitar el acceso'),
  });
}
