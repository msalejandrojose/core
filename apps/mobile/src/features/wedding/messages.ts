import type { components } from '@core/api-client';
import { create } from 'zustand';
import { apiClient } from '@/api/client';

export type Thread = components['schemas']['ThreadDto'];
export type ThreadDetail = components['schemas']['ThreadDetailDto'];
export type Message = components['schemas']['MessageDto'];

export const ROLE_LABEL: Record<Message['authorRole'], string> = {
  PLANNER: 'Organización',
  VENUE: 'Finca',
  CATERER: 'Catering',
  COUPLE: 'Vosotros',
};

/** Conversaciones con mensajes sin leer, para el número de la pestaña. */
export const useUnreadMessages = create<{
  count: number;
  refresh: () => Promise<void>;
}>((set) => ({
  count: 0,
  async refresh() {
    const { data } = await apiClient.GET('/wedding-threads/unread');
    if (data) set({ count: data.threads });
  },
}));
