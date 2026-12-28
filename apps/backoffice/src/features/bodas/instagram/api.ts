import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';

type S = components['schemas'];
export type Account = S['InstagramAccountDto'];
export type Conversation = S['InstagramConversationDto'];
export type ConversationDetail = S['InstagramConversationDetailDto'];
export type Message = S['InstagramMessageDto'];
export type Status = Conversation['status'];

/** El agente contesta mientras se mira: se refresca solo. */
const LIVE_MS = 10_000;
const KEY = ['instagram'];

function unwrap<T>(res: { data?: T; error?: unknown }): T {
  if (res.error) throw res.error;
  return res.data as T;
}
const fail = (fallback: string) => (e: unknown) =>
  toast.error(getApiErrorMessage(e, fallback));
const path = (id: string) => ({ params: { path: { id } } });

export const useInstagramAccount = () =>
  useQuery({
    queryKey: [...KEY, 'account'],
    queryFn: async () =>
      unwrap(await apiClient.GET('/admin/instagram/account')),
  });

export const useWaiting = (enabled: boolean) =>
  useQuery({
    queryKey: [...KEY, 'waiting'],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () =>
      unwrap(await apiClient.GET('/admin/instagram/waiting')),
  });

export const useConversations = (status?: Status) =>
  useQuery({
    queryKey: [...KEY, 'list', status ?? 'all'],
    refetchInterval: LIVE_MS,
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/admin/instagram/conversations', {
          params: { query: { status } },
        }),
      ),
  });

export const useConversation = (id: string) =>
  useQuery({
    queryKey: [...KEY, 'one', id],
    refetchInterval: LIVE_MS,
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/admin/instagram/conversations/{id}', path(id)),
      ),
  });

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(
        await apiClient.POST(
          '/admin/instagram/conversations/{id}/read',
          path(id),
        ),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: [...KEY, 'list'] }),
  });
}

/** Contestar o cambiar quién la lleva devuelven la conversación como queda. */
function useChange<T>(
  id: string,
  run: (v: T) => Promise<ConversationDetail>,
  fallback: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (c) => qc.setQueryData([...KEY, 'one', id], c),
    onError: fail(fallback),
    // También si falla: el mensaje que no ha salido se queda a la vista.
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export const useReply = (id: string) =>
  useChange(
    id,
    async (body: string) =>
      unwrap(
        await apiClient.POST('/admin/instagram/conversations/{id}/reply', {
          ...path(id),
          body: { body },
        }),
      ),
    'No se ha podido enviar.',
  );

export const useAssign = (id: string) =>
  useChange(
    id,
    async (to: 'AGENT' | 'HUMAN') =>
      unwrap(
        await apiClient.PUT('/admin/instagram/conversations/{id}/assignee', {
          ...path(id),
          body: { to },
        }),
      ),
    'No se ha podido cambiar.',
  );

export function useRemoveConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(
        await apiClient.DELETE('/admin/instagram/conversations/{id}', path(id)),
      ),
    onSuccess() {
      // La abierta no: ya no existe.
      void qc.invalidateQueries({ queryKey: [...KEY, 'list'] });
      void qc.invalidateQueries({ queryKey: [...KEY, 'waiting'] });
      toast.success('Conversación borrada');
    },
    onError: fail('No se ha podido borrar.'),
  });
}

export function useConnect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: S['ConnectInstagramDto']) =>
      unwrap(await apiClient.PUT('/admin/instagram/account', { body })),
    onSuccess(a) {
      qc.setQueryData([...KEY, 'account'], a);
      toast.success(`@${a.username} conectada`);
    },
  });
}

export function useDisconnect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      unwrap(await apiClient.DELETE('/admin/instagram/account')),
    onSuccess(a) {
      qc.setQueryData([...KEY, 'account'], a);
      toast.success('Cuenta desconectada');
    },
    onError: fail('No se ha podido desconectar.'),
  });
}
