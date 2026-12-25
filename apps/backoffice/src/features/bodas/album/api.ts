import type { components } from '@core/api-client';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';

type S = components['schemas'];
export type Album = S['AlbumDto'];
export type AlbumPhoto = S['AlbumPhotoDto'];

const key = (weddingId: string) => ['weddings', 'album', weddingId] as const;

export function useAlbum(weddingId: string) {
  return useQuery({
    queryKey: key(weddingId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}/album', {
        params: { path: { id: weddingId } },
      });
      if (error || !data) throw error;
      return data;
    },
  });
}

/** Solo si los novios dejan ver las fotos. */
export function useAlbumGuests(weddingId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...key(weddingId), 'guests'],
    enabled,
    queryFn: async () => {
      const { data, error } = await apiClient.GET(
        '/weddings/{id}/album/guests',
        { params: { path: { id: weddingId } } },
      );
      if (error || !data) throw error;
      return data;
    },
  });
}

export function useAlbumPhotos(
  weddingId: string,
  guestId: string,
  enabled: boolean,
) {
  return useInfiniteQuery({
    queryKey: [...key(weddingId), 'photos', guestId],
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await apiClient.GET(
        '/weddings/{id}/album/photos',
        {
          params: {
            path: { id: weddingId },
            query: {
              limit: 40,
              cursor: pageParam,
              guestId: guestId || undefined,
            },
          },
        },
      );
      if (error || !data) throw error;
      return data;
    },
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
}

/** El enlace llega por email a quien lo pide. */
export function useAlbumDownload(weddingId: string) {
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/album/download',
        { params: { path: { id: weddingId } } },
      );
      if (error || !data) throw error;
      return data;
    },
    onSuccess: (d) =>
      toast.success(`Enlace de descarga enviado a ${d.email}. Vale 7 días.`),
    onError: (e) =>
      toast.error(getApiErrorMessage(e, 'No se pudo preparar la descarga')),
  });
}
