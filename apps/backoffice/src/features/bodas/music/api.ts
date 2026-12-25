import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';

type S = components['schemas'];
export type Music = S['TeamMusicDto'];
export type MusicMoment = S['MusicMomentDto'];
export type MusicSong = S['SongDto'];

const key = (weddingId: string) => ['weddings', 'music', weddingId] as const;

export function useMusic(weddingId: string) {
  return useQuery({
    queryKey: key(weddingId),
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/weddings/{id}/music/team', {
        params: { path: { id: weddingId } },
      });
      if (error || !data) throw error;
      return data;
    },
  });
}

/** Crea el enlace del DJ y lo devuelve. */
export function useDjLink(weddingId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (supplierId: string) => {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/day/suppliers/{supplierId}/link',
        { params: { path: { id: weddingId, supplierId } } },
      );
      const url = data?.suppliers.find((s) => s.id === supplierId)?.url;
      if (error || !url) throw error;
      return url;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: key(weddingId) }),
    onError: (e) =>
      toast.error(getApiErrorMessage(e, 'No se pudo crear el enlace')),
  });
}

export function useRemindMusic(weddingId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/music/remind',
        { params: { path: { id: weddingId } } },
      );
      if (error || !data) throw error;
      return data;
    },
    onSuccess: (data) => {
      client.setQueryData(key(weddingId), data);
      toast.success('Les ha llegado un aviso a su app y a su email');
    },
    onError: (e) =>
      toast.error(getApiErrorMessage(e, 'No se pudo enviar el recordatorio')),
  });
}
