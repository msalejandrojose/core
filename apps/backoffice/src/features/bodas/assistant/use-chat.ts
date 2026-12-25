import { useMemo, useState } from 'react';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import {
  useAsk,
  useConversation,
  type AiMessage,
  type AssistantDraft,
} from './api';

/** Boda sobre la que se pregunta. */
export interface ChatScope {
  id: string;
  title: string;
}

/** Línea que dice de qué boda se habla, al principio de la pregunta. */
export const SCOPE_RE = /^\[Boda: (.+?) · id ([0-9a-f-]{36})\]\n/;

export type ChatItem =
  | { kind: 'message'; message: AiMessage }
  | { kind: 'draft'; draft: AssistantDraft };

/** Cada borrador va justo después de la respuesta en la que se propuso. */
export function interleave(
  messages: AiMessage[],
  drafts: AssistantDraft[],
): ChatItem[] {
  const out: ChatItem[] = [];
  const rest = [...drafts];
  for (const m of messages) {
    out.push({ kind: 'message', message: m });
    if (m.role === 'ASSISTANT') {
      while (rest.length && rest[0].createdAt <= m.createdAt) {
        out.push({ kind: 'draft', draft: rest.shift()! });
      }
    }
  }
  for (const d of rest) out.push({ kind: 'draft', draft: d });
  return out;
}

/** Una conversación con un agente: lo dicho, lo que propone y preguntar más. */
export function useChat(code: string, scope: ChatScope | null) {
  const [convId, setConvId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const conv = useConversation(code, convId);
  const ask = useAsk(code);
  const items = useMemo(
    () => interleave(conv.data?.messages ?? [], conv.data?.drafts ?? []),
    [conv.data],
  );

  function send(value: string) {
    const t = value.trim();
    if (!t || ask.isPending) return;
    const message = scope ? `[Boda: ${scope.title} · id ${scope.id}]\n${t}` : t;
    setPending(message);
    setText('');
    ask.mutate(
      { message, conversationId: convId },
      {
        onSuccess: (out) => {
          setConvId(out.conversationId);
          setPending(null);
        },
        onError: (e) => {
          setPending(null);
          setText(t);
          const msg = getApiErrorMessage(e, '');
          toast.error(
            msg === 'AGENT_NOT_FOUND'
              ? 'Este asistente ya no está disponible.'
              : !msg || msg === 'AI_PROVIDER_ERROR'
                ? 'El asistente no ha podido contestar. Prueba otra vez en un momento.'
                : msg,
          );
        },
      },
    );
  }

  /** Abre otra conversación, o ninguna para empezar una nueva. */
  function open(id: string | null) {
    setConvId(id);
    setPending(null);
  }

  return {
    convId,
    open,
    text,
    setText,
    send,
    items,
    pending,
    asking: ask.isPending,
    loading: conv.isLoading,
    empty: !convId && !pending,
  };
}
