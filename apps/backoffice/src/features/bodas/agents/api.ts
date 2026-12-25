import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import type { AiAgent, AiModel, SaveAgent } from '@/features/ai/hooks';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';

type S = components['schemas'];
export type Catalog = S['AiCatalogDto'];
export type Connector = S['AiConnectorDto'];
export type TestResult = S['TestAiAgentResponseDto'];
export type TestTurn = S['TestTurnDto'];

/** Quién puede usar un agente, dónde sale y qué se le puede dar. */
export function useAgentCatalog() {
  return useQuery({
    queryKey: ['ai', 'catalog'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await apiClient.GET('/admin/ai/agents/catalog');
      if (error) throw error;
      return data;
    },
  });
}

export function useToggleAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: { id: string; name: string; enabled: boolean }) => {
      const { error } = await apiClient.PATCH('/admin/ai/agents/{id}', {
        params: { path: { id: a.id } },
        body: { enabled: a.enabled },
      });
      if (error) throw error;
    },
    onSuccess(_, a) {
      void qc.invalidateQueries({ queryKey: ['ai'] });
      void qc.invalidateQueries({ queryKey: ['ai-agents-at'] });
      toast.success(
        a.enabled ? `${a.name}: activo` : `${a.name}: apagado en toda la app`,
      );
    },
    onError: (e) =>
      toast.error(getApiErrorMessage(e, 'No se ha podido cambiar.')),
  });
}

export function useTestAgent() {
  return useMutation({
    mutationFn: async (body: S['TestAiAgentDto']) => {
      const { data, error } = await apiClient.POST('/admin/ai/agents/test', {
        body,
      });
      if (error) throw error;
      return data!;
    },
  });
}

export const toSave = (a: AiAgent): SaveAgent => ({
  code: a.code,
  name: a.name,
  description: a.description,
  instructions: a.instructions,
  modelId: a.model.id,
  reasoningEffort: a.reasoningEffort,
  maxOutputTokens: a.maxOutputTokens,
  tools: a.tools,
  skillIds: a.skills.map((s) => s.id),
  audience: a.audience,
  placements: a.placements,
  enabled: a.enabled,
});

/** El código no lo ve nadie: sale del nombre y ya no cambia. */
export const codeFrom = (name: string) =>
  `unaly-${name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`.slice(0, 64);

export const audienceLabel = (c: Catalog | undefined, code: string | null) =>
  c?.audiences.find((a) => a.code === code)?.label ?? 'Sin asignar';

/** Conectores de los que tiene alguna acción marcada. */
export const connectorsOf = (c: Catalog | undefined, tools: string[]) =>
  (c?.connectors ?? []).filter((k) =>
    k.actions.some((a) => tools.includes(a.code)),
  );

/** Lo que cuesta un modelo frente al más barato, para elegir sin mirar tarifas. */
export function modelNote(m: AiModel, all: AiModel[]): string {
  const by = [...all].sort((a, b) => a.outputPricePerM - b.outputPricePerM);
  const cheap = by[0];
  if (m.id === cheap.id) return 'El más barato. Para preguntas sencillas.';
  if (!cheap.outputPricePerM) return '';
  const times = Math.round(m.outputPricePerM / cheap.outputPricePerM);
  const top = by[by.length - 1].id === m.id;
  return `${top ? 'El más caro de todos: cuesta' : 'Cuesta'} unas ${times.toLocaleString('es-ES')} veces lo que ${cheap.label}.`;
}

export const EFFORT_NOTE: Record<string, string> = {
  none: 'Contesta al momento, sin pararse a pensar.',
  low: 'Contesta antes y gasta menos.',
  medium: 'Piensa un poco antes de contestar.',
  high: 'Para dudas difíciles. Tarda y cuesta más.',
  xhigh: 'Para lo muy difícil. Tarda y cuesta bastante más.',
  max: 'Piensa todo lo que puede. El más lento y el más caro.',
};
