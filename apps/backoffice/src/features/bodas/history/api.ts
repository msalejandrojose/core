import type { components } from '@core/api-client';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import type { Tone } from '../format';

type S = components['schemas'];
export type HistoryChange = S['HistoryChangeDto'];
export type ChangeRole = HistoryChange['role'];
export type ChangeSection = HistoryChange['section'];

export const ROLE_META: Record<ChangeRole, { label: string; tone: Tone }> = {
  COUPLE: { label: 'Novios', tone: 'plum' },
  PLANNER: { label: 'Organización', tone: 'neutral' },
  VENUE: { label: 'Finca', tone: 'blue' },
  CATERING: { label: 'Catering', tone: 'green' },
  GUEST: { label: 'Invitados', tone: 'amber' },
};

export const SECTION_LABEL: Record<ChangeSection, string> = {
  WEDDING: 'Datos de la boda',
  GUESTS: 'Invitados',
  DIET: 'Alergias y dietas',
  MENUS: 'Menús',
  SEATING: 'Plano de mesas',
  DELIVERIES: 'Entregas y plazos',
  ACCESS: 'Accesos',
};

const key = (weddingId: string) => ['weddings', 'history', weddingId] as const;

/** Cambia con casi todo lo que se toca en la boda: al entrar, siempre lo último. */
export function useHistory(
  weddingId: string,
  filter: { role?: ChangeRole; section?: ChangeSection },
) {
  return useInfiniteQuery({
    queryKey: [...key(weddingId), 'list', filter],
    refetchOnMount: 'always',
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await apiClient.GET('/weddings/{id}/history', {
        params: {
          path: { id: weddingId },
          query: { ...filter, cursor: pageParam },
        },
      });
      if (error) throw error;
      return data!;
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useHistorySummary(weddingId: string) {
  return useQuery({
    queryKey: [...key(weddingId), 'summary'],
    refetchOnMount: 'always',
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/weddings/{id}/history/summary',
        { params: { path: { id: weddingId } } },
      );
      if (error) throw error;
      return data!;
    },
  });
}

export function useExportHistory(weddingId: string, fileName: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/history/export',
        { params: { path: { id: weddingId } } },
      );
      if (error) throw error;
      return data!;
    },
    onSuccess({ csv }) {
      // Con BOM, Excel respeta los acentos.
      const url = URL.createObjectURL(
        new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      void qc.invalidateQueries({ queryKey: key(weddingId) });
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, 'No se pudo descargar')),
  });
}

/** El Excel ya está en el equipo: si esto falla, no se molesta a nadie. */
export async function logKitchenDownload(weddingId: string): Promise<void> {
  try {
    await apiClient.POST('/weddings/{id}/history/kitchen-download', {
      params: { path: { id: weddingId } },
    });
  } catch {
    // Sin conexión: la descarga se queda sin apuntar.
  }
}
