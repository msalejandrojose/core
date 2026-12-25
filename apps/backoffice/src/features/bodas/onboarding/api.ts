import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { create } from 'zustand';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import type { BodasView } from '../layout/view-store';

type S = components['schemas'];
export type Guide = S['OnboardingGuideDto'];
export type GuideStep = S['OnboardingStepDto'];
type Change = Omit<S['ChangeOnboardingDto'], 'view' | 'scopeId'>;

const KEY = 'wedding-onboarding';

/** Primeros pasos de la vista, o `null` si no hay nada que enseñar. */
export function useGuide(view: BodasView) {
  return useQuery({
    queryKey: [KEY, view],
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/wedding-onboarding', {
        params: { query: { view } },
      });
      if (error) throw error;
      return data?.guide ?? null;
    },
  });
}

export function useChangeGuide(view: BodasView) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: [KEY],
    mutationFn: async ({
      scopeId,
      ...change
    }: Change & { scopeId: string }) => {
      const { data, error } = await apiClient.PATCH('/wedding-onboarding', {
        body: { view, scopeId, ...change },
      });
      if (error) throw error;
      return data?.guide ?? null;
    },
    onSuccess: (guide) => qc.setQueryData([KEY, view], guide),
    onError: (e) => toast.error(getApiErrorMessage(e, 'No se pudo guardar')),
  });
}

/**
 * Los pasos se marcan con los datos: mientras los haya, cada cosa que se
 * guarda en cualquier pantalla puede haber terminado uno.
 */
export function useGuideRefresh(view: BodasView, active: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!active) return;
    return qc.getMutationCache().subscribe((event) => {
      if (
        event.type === 'updated' &&
        event.action.type === 'success' &&
        event.mutation.options.mutationKey?.[0] !== KEY
      )
        void qc.invalidateQueries({ queryKey: [KEY, view] });
    });
  }, [qc, view, active]);
}

interface GuideState {
  /** Paso que se ha abierto desde la guía, para acompañarlo en su pantalla. */
  open: { view: BodasView; key: string } | null;
  setOpen: (open: GuideState['open']) => void;
  /** «Ver todos» cuando ya van en una tira. */
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
}

export const useGuideStore = create<GuideState>((set) => ({
  open: null,
  setOpen: (open) => set({ open }),
  expanded: false,
  setExpanded: (expanded) => set({ expanded }),
}));
