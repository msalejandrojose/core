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

type S = components['schemas'];
export type Notice = S['NoticeDto'];
export type NoticeTopic = Notice['topic'];
export type NoticePreferences = S['NoticePreferencesDto'];
export type VenueNote = S['VenueNoteDto'];

export const noticesKey = ['wedding-notices'] as const;
const listKey = [...noticesKey, 'list'] as const;
const unreadKey = [...noticesKey, 'unread'] as const;
const preferencesKey = [...noticesKey, 'preferences'] as const;

export function useNotices(unread: boolean) {
  return useInfiniteQuery({
    queryKey: [...listKey, { unread }],
    refetchOnMount: 'always',
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await apiClient.GET('/wedding-notices', {
        params: { query: { unread, cursor: pageParam } },
      });
      if (error) throw error;
      return data!;
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** Número de la campana. */
export function useUnreadNotices() {
  return useQuery({
    queryKey: unreadKey,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-notices/unread');
      if (error) throw error;
      return data!;
    },
  });
}

/** Sin `id`, todos. */
export function useReadNotice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id?: string) => {
      const { error } = id
        ? await apiClient.POST('/wedding-notices/{id}/read', {
            params: { path: { id } },
          })
        : await apiClient.POST('/wedding-notices/read-all');
      if (error) throw error;
    },
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: listKey }),
        qc.invalidateQueries({ queryKey: unreadKey }),
      ]),
    onError: (error) =>
      toast.error(getApiErrorMessage(error, 'No se pudo marcar como leído')),
  });
}

export function useNoticePreferences() {
  return useQuery({
    queryKey: preferencesKey,
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/wedding-notices/preferences',
      );
      if (error) throw error;
      return data!;
    },
  });
}

export function useSaveNoticePreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: NoticePreferences) => {
      const { data, error } = await apiClient.PUT(
        '/wedding-notices/preferences',
        { body },
      );
      if (error) throw error;
      return data!;
    },
    onSuccess(data) {
      qc.setQueryData(preferencesKey, data);
      toast.success('Preferencias guardadas');
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, 'No se pudieron guardar')),
  });
}

// ── Aviso fijado de la finca ─────────────────────────────────────────────

const noteKey = (weddingId: string) =>
  ['weddings', 'venue-note', weddingId] as const;

export function useVenueNote(weddingId: string) {
  return useQuery({
    queryKey: noteKey(weddingId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}/venue-note', {
        params: { path: { id: weddingId } },
      });
      if (error) throw error;
      return data!;
    },
  });
}

/** Con `null` se quita. */
export function useSaveVenueNote(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: string | null) => {
      const params = { path: { id: weddingId } };
      const { data, error } =
        body === null
          ? await apiClient.DELETE('/weddings/{id}/venue-note', { params })
          : await apiClient.PUT('/weddings/{id}/venue-note', {
              params,
              body: { body },
            });
      if (error) throw error;
      return data!;
    },
    onSuccess(data) {
      qc.setQueryData(noteKey(weddingId), data);
      toast.success(data.body ? 'Aviso publicado' : 'Aviso quitado');
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, 'No se pudo guardar el aviso')),
  });
}
