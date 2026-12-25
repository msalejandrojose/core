import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { useLoad } from './use-load';

export type Agent = components['schemas']['AvailableAgentDto'];
/** Dónde puede salir un agente en la app de los novios. */
export type Placement = 'assistant' | 'budget';

/** Los que la administración tiene encendidos en ese sitio. */
export const useAgents = (placement: Placement) =>
  useLoad<Agent[]>(placement, () =>
    apiClient.GET('/ai/agents', {
      params: { query: { audience: 'COUPLE', placement } },
    }),
  );
