import { useEffect } from 'react';
import type { components } from '@core/api-client';
import { create } from 'zustand';
import { apiClient, onLegalPending } from '@/api/client';
import { useAuthStore } from '@/store/auth.store';
import type { LegalGate } from './legal';

export type MyWedding = components['schemas']['WeddingDetailDto'];

type State =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'error' }
  | { status: 'ok'; wedding: MyWedding };

interface WeddingStore {
  state: State;
  /** Textos legales por aceptar: tapan la app hasta que se aceptan. */
  legal: LegalGate | null;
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
  legal: null,
  loading: null,
  load(force = false) {
    const current = get();
    if (current.loading) return current.loading;
    if (!force && current.state.status === 'ok') return Promise.resolve();
    const userId = useAuthStore.getState().user?.id;
    // Si se cambia de cuenta con la carga en marcha, su resultado no vale.
    const store = (state: State) => {
      if (useAuthStore.getState().user?.id === userId) set({ state });
    };
    const run = (async () => {
      try {
        const ctx = await apiClient.GET('/weddings/me');
        if (!ctx.data) return store({ status: 'error' });
        const { legal, profiles } = ctx.data;
        const blocked = profiles.length > 0 && legal.pending.length > 0;
        if (useAuthStore.getState().user?.id === userId)
          set({ legal: blocked ? legal : null });
        // Hasta que se acepten, la API no da nada más.
        if (blocked) return;
        const id = ctx.data.profiles.includes('COUPLE')
          ? ctx.data.weddings[0]?.id
          : undefined;
        if (!id) return store({ status: 'none' });
        const { data } = await apiClient.GET('/weddings/{id}', {
          params: { path: { id } },
        });
        store(data ? { status: 'ok', wedding: data } : { status: 'error' });
      } catch {
        store({ status: 'error' });
      } finally {
        if (useAuthStore.getState().user?.id === userId) set({ loading: null });
      }
    })();
    set({ loading: run });
    return run;
  },
}));

/** Al salir o cambiar de cuenta no queda nada de la boda anterior. */
useAuthStore.subscribe((now, before) => {
  if (before.user && now.user?.id !== before.user.id)
    useWeddingStore.setState({
      state: { status: 'loading' },
      legal: null,
      loading: null,
    });
});

// Se han publicado textos nuevos con la app abierta.
onLegalPending(() => {
  if (!useWeddingStore.getState().legal)
    void useWeddingStore.getState().load(true);
});

export function useMyWedding(): State {
  const state = useWeddingStore((s) => s.state);
  const load = useWeddingStore((s) => s.load);
  const userId = useAuthStore((s) => s.user?.id);
  useEffect(() => {
    void load();
  }, [load, userId]);
  return state;
}

/** Id de la boda de los novios, o `undefined` mientras carga o si no hay. */
export function useWeddingId(): string | undefined {
  const s = useMyWedding();
  return s.status === 'ok' ? s.wedding.id : undefined;
}
