import { useCallback, useEffect, useRef, useState } from 'react';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { API_BASE_URL } from '@/api/config';
import { parseDay } from './format';
import { useLoad } from './use-load';

type S = components['schemas'];
export type Album = S['AlbumDto'];
export type AlbumPatch = S['UpdateAlbumDto'];
export type AlbumPhoto = S['AlbumPhotoDto'];
export type AlbumView = 'ALL' | 'FAVORITES' | 'HIDDEN' | 'REVIEW';

const PAGE = 60;

export function useAlbum(weddingId: string | undefined) {
  return useLoad<Album>(weddingId, () =>
    apiClient.GET('/weddings/{id}/album', {
      params: { path: { id: weddingId! } },
    }),
  );
}

export function saveAlbum(weddingId: string, body: AlbumPatch) {
  return apiClient.PATCH('/weddings/{id}/album', {
    params: { path: { id: weddingId } },
    body,
  });
}

/** El enlace de antes, y el QR ya impreso, dejan de valer. */
export function changeAlbumLink(weddingId: string) {
  return apiClient.POST('/weddings/{id}/album/link', {
    params: { path: { id: weddingId } },
  });
}

export function requestAlbumDownload(weddingId: string) {
  return apiClient.POST('/weddings/{id}/album/download', {
    params: { path: { id: weddingId } },
  });
}

const photoPath = (weddingId: string, photoId: string) => ({
  params: { path: { id: weddingId, photoId } },
});

export function updatePhoto(
  weddingId: string,
  photoId: string,
  body: S['UpdateAlbumPhotoDto'],
) {
  return apiClient.PATCH('/weddings/{id}/album/photos/{photoId}', {
    ...photoPath(weddingId, photoId),
    body,
  });
}

export function deletePhoto(weddingId: string, photoId: string) {
  return apiClient.DELETE(
    '/weddings/{id}/album/photos/{photoId}',
    photoPath(weddingId, photoId),
  );
}

export async function photoBlob(
  weddingId: string,
  photoId: string,
): Promise<Blob | null> {
  const { data } = await apiClient.GET(
    '/weddings/{id}/album/photos/{photoId}/file',
    { ...photoPath(weddingId, photoId), parseAs: 'blob' },
  );
  return (data as Blob | undefined) ?? null;
}

/** En local la API da direcciones suyas, sin el dominio. */
export const photoUrl = (url: string) =>
  url.startsWith('http') ? url : `${API_BASE_URL}${url}`;

/** Las fotos de una vista, página a página. */
export function useAlbumPhotos(weddingId: string | undefined, view: AlbumView) {
  const [list, setList] = useState<AlbumPhoto[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState(false);
  // Si se cambia de vista a mitad, la respuesta de la anterior no cuenta.
  const turn = useRef(0);

  const get = useCallback(
    async (from?: string) => {
      if (!weddingId) return;
      const mine = ++turn.current;
      try {
        const { data } = await apiClient.GET('/weddings/{id}/album/photos', {
          params: {
            path: { id: weddingId },
            query: { view, limit: PAGE, cursor: from },
          },
        });
        if (mine !== turn.current) return;
        setError(!data);
        if (!data) return;
        setCursor(data.meta.nextCursor);
        setList((old) => (from ? [...(old ?? []), ...data.data] : data.data));
      } catch {
        if (mine === turn.current) setError(true);
      }
    },
    [weddingId, view],
  );

  useEffect(() => {
    setList(null);
    setCursor(null);
    void get();
  }, [get]);

  const reload = useCallback(() => get(), [get]);
  return {
    list,
    setList,
    error,
    reload,
    more: cursor ? () => get(cursor) : undefined,
  };
}

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString('es-ES', { useGrouping: true })} ${n === 1 ? one : many}`;

export const photosWord = (n: number) => plural(n, 'foto', 'fotos');

export function albumSummary(a: Album): string {
  if (!a.photos) return 'Todavía no hay fotos';
  return `${photosWord(a.photos)} de ${plural(a.guests, 'invitado', 'invitados')}`;
}

/** "12 de junio de 2027" */
export const longDay = (value: string) =>
  parseDay(value).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

/** Resumen para la portada. */
export function albumHint(a: Album | null): { text: string; hot: boolean } {
  if (!a) return { text: 'Con un QR', hot: false };
  if (a.purgedAt) return { text: 'Ya se ha borrado', hot: false };
  if (a.review) return { text: `${a.review} por revisar`, hot: true };
  if (a.photos) return { text: photosWord(a.photos), hot: false };
  return { text: 'Vuestro QR ya está listo', hot: false };
}
