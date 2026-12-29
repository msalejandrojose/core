import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { hour } from './format';
import { useLoad } from './use-load';

type S = components['schemas'];
export type Music = S['CoupleMusicDto'];
export type Song = S['CoupleSongDto'];
export type Moment = S['MusicMomentDto'];
export type MusicPatch = S['UpdateMusicDto'];
export type MomentBody = S['SaveMomentDto'];

const wedding = (id: string) => ({ params: { path: { id } } });
const moment = (id: string, key: string) => ({
  params: { path: { id, key } },
});

export function useMusic(weddingId: string | undefined) {
  return useLoad<Music>(weddingId, () =>
    apiClient.GET('/weddings/{id}/music', wedding(weddingId!)),
  );
}

export const saveMusic = (weddingId: string, body: MusicPatch) =>
  apiClient.PATCH('/weddings/{id}/music', { ...wedding(weddingId), body });

export const markSong = (
  weddingId: string,
  songId: string,
  body: S['MarkSongDto'],
) =>
  apiClient.PATCH('/weddings/{id}/music/songs/{songId}', {
    params: { path: { id: weddingId, songId } },
    body,
  });

/** Pasa al DJ las que tienen delante. */
export const acceptSongs = (weddingId: string, songIds: string[]) =>
  apiClient.POST('/weddings/{id}/music/songs/accept', {
    ...wedding(weddingId),
    body: { songIds },
  });

export const addMoment = (weddingId: string, body: MomentBody) =>
  apiClient.POST('/weddings/{id}/music/moments', {
    ...wedding(weddingId),
    body,
  });

export const saveMoment = (weddingId: string, key: string, body: MomentBody) =>
  apiClient.PATCH('/weddings/{id}/music/moments/{key}', {
    ...moment(weddingId, key),
    body,
  });

export const removeMoment = (weddingId: string, key: string) =>
  apiClient.DELETE(
    '/weddings/{id}/music/moments/{key}',
    moment(weddingId, key),
  );

// ── Textos ───────────────────────────────────────────────────────────────

/** Resumen para la portada. */
export function musicHint(m: Music | null): { text: string; hot: boolean } {
  if (!m) return { text: 'Lo que tiene que sonar', hot: false };
  const waiting = m.waiting.length;
  if (waiting)
    return {
      text: `${waiting} ${waiting === 1 ? 'canción' : 'canciones'} por mirar`,
      hot: true,
    };
  const n = m.songs.length;
  const missing = m.moments.filter((x) => !x.song).length;
  if (n)
    return {
      text: `${n} ${n === 1 ? 'canción' : 'canciones'} para el DJ`,
      hot: false,
    };
  return missing
    ? {
        text: `${missing} ${missing === 1 ? 'momento' : 'momentos'} sin canción`,
        hot: false,
      }
    : { text: 'Todo elegido', hot: false };
}

export const djLine = (m: Music) =>
  m.dj
    ? `${m.dj.name}, a las ${hour(m.dj.from)}`
    : 'Aún no hay DJ en el programa. Cuando la organización lo ponga, le llegará todo esto.';

export const wanted = (votes: number) =>
  votes === 1 ? 'La quiere 1' : `La quieren ${votes}`;

const DAYS = [14, 7, 4, 2, 1];
const day = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** Hasta qué día pueden pedir, con la fecha si ya se sabe. */
export function deadlines(date: string | null) {
  return DAYS.map((days) => {
    if (days === 1) return { days, label: 'La víspera' };
    if (!date)
      return {
        days,
        label:
          days === 14
            ? 'Dos semanas antes'
            : days === 7
              ? 'Una semana antes'
              : `${days} días antes`,
      };
    const at = new Date(`${date}T00:00:00Z`);
    at.setUTCDate(at.getUTCDate() - days);
    return { days, label: day.format(at).replace(',', '') };
  });
}
