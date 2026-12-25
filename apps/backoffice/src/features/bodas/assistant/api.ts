import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import type { BodasView, WorkView } from '../layout/view-store';

type S = components['schemas'];
export type Reminder = S['ReminderDto'];
export type AutoReminder = S['AutoReminderDto'];
export type ReminderList = S['ReminderListDto'];
export type NewReminder = S['NewReminderDto'];
export type ParsedReminder = S['ParsedReminderDto'];
export type ReminderGroup = Reminder['group'];
export type AiMessage = S['AiMessageDto'];
export type AiConversation = S['AiConversationDto'];
export type AssistantDraft = S['AssistantDraftDto'];
export type AvailableAgent = S['AvailableAgentDto'];

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid';

const fail = (fallback: string) => (error: unknown) =>
  toast.error(getApiErrorMessage(error, fallback));

function unwrap<T>(res: { data?: T; error?: unknown }): T {
  if (res.error) throw res.error;
  return res.data as T;
}

// ── Recordatorios ────────────────────────────────────────────────────────

export function useReminders(view: WorkView | null) {
  return useQuery({
    enabled: view !== null,
    queryKey: ['wedding-reminders', view],
    staleTime: 30_000,
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/wedding-reminders', {
          params: { query: { view: view! } },
        }),
      ),
  });
}

/** Pendientes de hoy o atrasados, para el número de la pestaña. */
export function dueCount(list: ReminderList | undefined): number {
  if (!list) return 0;
  const urgent = (g: ReminderGroup) => g === 'LATE' || g === 'TODAY';
  return (
    list.reminders.filter((r) => !r.done && urgent(r.group)).length +
    list.auto.filter((a) => urgent(a.group)).length
  );
}

export function useParseReminder(view: WorkView) {
  return useMutation({
    mutationFn: async (text: string) =>
      unwrap(
        await apiClient.POST('/wedding-reminders/parse', {
          params: { query: { view } },
          body: { text },
        }),
      ),
    onError: fail('No hemos podido entender el recordatorio.'),
  });
}

export function useCreateReminder(view: WorkView) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: NewReminder) =>
      unwrap(
        await apiClient.POST('/wedding-reminders', {
          params: { query: { view } },
          body,
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['wedding-reminders'] });
      toast.success('Recordatorio guardado');
    },
    onError: fail('No se ha podido guardar el recordatorio.'),
  });
}

export function useToggleReminder(view: WorkView) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, done }: { id: string; done: boolean }) =>
      unwrap(
        await apiClient.PUT('/wedding-reminders/{id}/done', {
          params: { path: { id }, query: { view } },
          body: { done },
        }),
      ),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ['wedding-reminders'] }),
    onError: fail('No se ha podido actualizar.'),
  });
}

export function useDeleteReminder(view: WorkView) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE('/wedding-reminders/{id}', {
        params: { path: { id }, query: { view } },
      });
      if (error) throw error;
    },
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ['wedding-reminders'] }),
    onError: fail('No se ha podido borrar.'),
  });
}

// ── Asistente ────────────────────────────────────────────────────────────

/** Agentes encendidos para esta persona en un sitio de la app. */
export function useAgentsAt(audience: BodasView, placement: string) {
  return useQuery({
    queryKey: ['ai-agents-at', audience, placement],
    staleTime: 60_000,
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/ai/agents', {
          params: { query: { audience, placement } },
        }),
      ),
  });
}

export function useConversations(code: string) {
  return useQuery({
    enabled: !!code,
    queryKey: ['ai-conversations', code],
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/ai/agents/{code}/conversations', {
          params: { path: { code } },
        }),
      ),
    retry: false,
  });
}

export function useConversation(code: string, id: string | null) {
  return useQuery({
    queryKey: ['ai-conversation', id],
    enabled: !!id,
    queryFn: async () => {
      const [messages, drafts] = await Promise.all([
        apiClient.GET('/ai/agents/{code}/conversations/{id}/messages', {
          params: { path: { code, id: id! } },
        }),
        apiClient.GET('/wedding-assistant/drafts', {
          params: { query: { conversationId: id! } },
        }),
      ]);
      return { messages: unwrap(messages), drafts: unwrap(drafts) };
    },
  });
}

export function useAsk(code: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      message,
      conversationId,
    }: {
      message: string;
      conversationId: string | null;
    }) =>
      unwrap(
        await apiClient.POST('/ai/agents/{code}/chat', {
          params: { path: { code } },
          body: {
            message,
            conversationId: conversationId ?? undefined,
            timeZone: TZ,
          },
        }),
      ),
    onSuccess: (out) => {
      void qc.invalidateQueries({
        queryKey: ['ai-conversation', out.conversationId],
      });
      void qc.invalidateQueries({ queryKey: ['ai-conversations', code] });
    },
  });
}

export function useDeleteConversation(code: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await apiClient.DELETE(
        '/ai/agents/{code}/conversations/{id}',
        { params: { path: { code, id } } },
      );
      if (error) throw error;
    },
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ['ai-conversations', code] }),
    onError: fail('No se ha podido borrar la conversación.'),
  });
}

const DONE: Record<AssistantDraft['kind'], { key?: string; text: string }> = {
  MESSAGE: { key: 'wedding-threads', text: 'Mensaje enviado' },
  REMINDER: { key: 'wedding-reminders', text: 'Recordatorio guardado' },
  APPOINTMENT: { key: 'wedding-appointments', text: 'Cita guardada' },
  QUOTE: { text: 'Petición enviada' },
  CONTACT: { text: 'Datos guardados' },
};

export function useResolveDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      action,
      body,
      title,
      startsAt,
    }: {
      id: string;
      action: 'confirm' | 'discard';
      body?: string;
      title?: string;
      startsAt?: string;
    }) =>
      action === 'confirm'
        ? unwrap(
            await apiClient.POST('/wedding-assistant/drafts/{id}/confirm', {
              params: { path: { id } },
              body: { body, title, startsAt },
            }),
          )
        : unwrap(
            await apiClient.POST('/wedding-assistant/drafts/{id}/discard', {
              params: { path: { id } },
            }),
          ),
    onSuccess: (d) => {
      void qc.invalidateQueries({
        queryKey: ['ai-conversation', d.conversationId],
      });
      if (d.status !== 'DONE') return;
      const { key, text } = DONE[d.kind];
      if (key) void qc.invalidateQueries({ queryKey: [key] });
      toast.success(text);
    },
    onError: fail('No se ha podido completar.'),
  });
}
