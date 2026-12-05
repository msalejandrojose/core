import { useEffect } from 'react';
import type { components } from '@core/api-client';
import { create } from 'zustand';
import { apiClient } from '@/api/client';

export type MyWedding = components['schemas']['WeddingDetailDto'];

type State =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'error' }
  | { status: 'ok'; wedding: MyWedding };

interface WeddingStore {
  state: State;
  loading: Promise<void> | null;
  load: (force?: boolean) => Promise<void>;
}

/**
 * La boda de los novios, compartida por todas las pantallas: `GET /weddings/me`
 * dice de qué bodas es pareja el usuario y `GET /weddings/{id}` trae la ficha
 * de la primera. Se carga una vez y se refresca a mano (tirar para recargar).
 */
export const useWeddingStore = create<WeddingStore>((set, get) => ({
  state: { status: 'loading' },
  loading: null,
  load(force = false) {
    const current = get();
    if (current.loading) return current.loading;
    if (!force && current.state.status === 'ok') return Promise.resolve();
    const run = (async () => {
      try {
        const ctx = await apiClient.GET('/weddings/me');
        if (!ctx.data) return set({ state: { status: 'error' } });
        const id = ctx.data.profiles.includes('COUPLE')
          ? ctx.data.weddings[0]?.id
          : undefined;
        if (!id) return set({ state: { status: 'none' } });
        const { data } = await apiClient.GET('/weddings/{id}', {
          params: { path: { id } },
        });
        set({
          state: data ? { status: 'ok', wedding: data } : { status: 'error' },
        });
      } catch {
        set({ state: { status: 'error' } });
      } finally {
        set({ loading: null });
      }
    })();
    set({ loading: run });
    return run;
  },
}));

export function useMyWedding(): State {
  const state = useWeddingStore((s) => s.state);
  const load = useWeddingStore((s) => s.load);
  useEffect(() => {
    void load();
  }, [load]);
  return state;
}

/** Id de la boda de los novios, o `undefined` mientras carga o si no hay. */
export function useWeddingId(): string | undefined {
  const s = useMyWedding();
  return s.status === 'ok' ? s.wedding.id : undefined;
}
