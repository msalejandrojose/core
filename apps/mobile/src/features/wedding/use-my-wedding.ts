import { useEffect, useState } from 'react';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';

export type MyWedding = components['schemas']['WeddingDetailDto'];

type State =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'error' }
  | { status: 'ok'; wedding: MyWedding };

/**
 * La boda de los novios: `GET /weddings/me` dice de qué bodas es pareja el
 * usuario y `GET /weddings/{id}` trae la ficha de la primera.
 */
export function useMyWedding(): State {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    (async () => {
      const ctx = await apiClient.GET('/weddings/me');
      const id = ctx.data?.profiles.includes('COUPLE')
        ? ctx.data.weddings[0]?.id
        : undefined;
      if (!ctx.data) return setState({ status: 'error' });
      if (!id) return setState({ status: 'none' });
      const { data } = await apiClient.GET('/weddings/{id}', {
        params: { path: { id } },
      });
      if (!active) return;
      setState(data ? { status: 'ok', wedding: data } : { status: 'error' });
    })().catch(() => active && setState({ status: 'error' }));
    return () => {
      active = false;
    };
  }, []);

  return state;
}
