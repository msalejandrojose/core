import type { components } from '@core/api-client';
import { create } from 'zustand';
import { apiClient } from '@/api/client';
import { useLoad } from './use-load';

type S = components['schemas'];
export type Notice = S['NoticeDto'];
export type NoticePreferences = S['NoticePreferencesDto'];
export type VenueNote = S['VenueNoteDto'];
type Topic = Notice['topic'];

/** Avisos de la boda sin leer, para la campana de Inicio. */
export const useUnreadNotices = create<{
  count: number;
  refresh: () => Promise<void>;
}>((set) => ({
  count: 0,
  async refresh() {
    try {
      const { data } = await apiClient.GET('/wedding-notices/unread');
      if (data) set({ count: data.count });
    } catch {
      // Sin conexión: se queda el número que había.
    }
  },
}));

export const useVenueNote = (weddingId: string | undefined) =>
  useLoad<VenueNote>(weddingId, () =>
    apiClient.GET('/weddings/{id}/venue-note', {
      params: { path: { id: weddingId! } },
    }),
  );

export const useNoticePreferences = () =>
  useLoad<NoticePreferences>('preferencias', () =>
    apiClient.GET('/wedding-notices/preferences'),
  );

// ── Los tres interruptores ───────────────────────────────────────────────
// En la app los novios eligen por bloques, no tema a tema.

export type NoticeSwitch = 'app' | 'email' | 'deadlines';

const BY_EMAIL: Topic[] = [
  'DELIVERED',
  'CHANGED',
  'VENUE_NOTE',
  'APPOINTMENT',
  'OFFER',
  'TASK',
];

function channelsOf(sw: NoticeSwitch, topic: Topic): ('inApp' | 'email')[] {
  if (sw === 'deadlines') return topic === 'DEADLINE' ? ['inApp', 'email'] : [];
  if (topic === 'DEADLINE') return [];
  if (sw === 'app') return ['inApp'];
  return BY_EMAIL.includes(topic) ? ['email'] : [];
}

/** Encendido si algo de su bloque lo está. */
export const isOn = (p: NoticePreferences, sw: NoticeSwitch): boolean =>
  p.topics.some((t) => channelsOf(sw, t.topic).some((c) => t[c]));

export function withSwitch(
  p: NoticePreferences,
  sw: NoticeSwitch,
  on: boolean,
): NoticePreferences {
  return {
    ...p,
    topics: p.topics.map((t) => ({
      ...t,
      ...Object.fromEntries(channelsOf(sw, t.topic).map((c) => [c, on])),
    })),
  };
}

export const LEAD_TEXT: Record<NoticePreferences['deadlineLead'], string> = {
  SEVEN_AND_TWO: '7 y 2 días antes de cada entrega, y el mismo día',
  TWO: '2 días antes de cada entrega, y el mismo día',
  SAME_DAY: 'El mismo día de cada entrega',
};

/** "Hoy, 08:00", "Ayer", "9 dic" */
export function noticeWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString())
    return `Hoy, ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Ayer';
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}
