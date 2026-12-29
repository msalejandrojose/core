import { useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import type { WhatsappConversation, WhatsappMessage } from '../api/types';
import {
  useWhatsappMessages,
  useSendWhatsappMessage,
} from '../hooks/use-whatsapp-queries';
import { MessageComposer } from './MessageComposer';

interface Props {
  conversation: WhatsappConversation | null;
  /** Vuelve a la lista, en el móvil. */
  onBack: () => void;
}

function StatusIcon({ status }: { status: string }) {
  switch (status) {
    case 'read':
      return <CheckCheck className="h-3.5 w-3.5 " />;
    case 'delivered':
      return <CheckCheck className="h-3.5 w-3.5 opacity-70" />;
    case 'sent':
      return <Check className="h-3.5 w-3.5 opacity-70" />;
    case 'failed':
      return <AlertCircle className="h-3.5 w-3.5 text-primary-foreground" />;
    default:
      return <Clock className="h-3.5 w-3.5 opacity-70" />;
  }
}

function Bubble({ message }: { message: WhatsappMessage }) {
  const outbound = message.direction === 'OUTBOUND';
  const time = new Date(message.timestamp).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <div className={cn('flex', outbound ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[75%] rounded-2xl px-3.5 py-2 text-[15px]',
          outbound
            ? 'rounded-br-sm bg-primary text-primary-foreground'
            : 'rounded-bl-sm bg-muted text-foreground',
        )}
      >
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
        <div
          className={cn(
            'mt-1 flex items-center justify-end gap-1 text-xs',
            outbound ? 'opacity-85' : 'text-muted-foreground',
          )}
        >
          <span>{time}</span>
          {outbound && <StatusIcon status={message.status} />}
        </div>
      </div>
    </div>
  );
}

export function ChatView({ conversation, onBack }: Props) {
  const { data: messages, isLoading } = useWhatsappMessages(
    conversation?.id ?? null,
  );
  const send = useSendWhatsappMessage(conversation?.id ?? '');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Solo la lista: scrollIntoView movería también la página.
    const list = listRef.current;
    list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  if (!conversation) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Selecciona una conversación para ver el chat.
      </div>
    );
  }

  const title = conversation.contactName ?? `+${conversation.contactPhone}`;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Volver a las conversaciones"
          className="-ml-2 size-11 md:hidden"
          onClick={onBack}
        >
          <ArrowLeft />
        </Button>
        <div className="min-w-0">
          <h2 className="truncate font-bold">{title}</h2>
          <p className="text-muted-foreground text-[13px]">
            +{conversation.contactPhone}
          </p>
        </div>
      </header>

      <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto p-4">
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Skeleton
              key={i}
              className={cn('h-10 w-1/2 rounded-2xl', i % 2 && 'ml-auto')}
            />
          ))
        ) : messages && messages.length > 0 ? (
          messages.map((m) => <Bubble key={m.id} message={m} />)
        ) : (
          <p className="pt-8 text-center text-sm text-muted-foreground">
            No hay mensajes en esta conversación.
          </p>
        )}
      </div>

      <MessageComposer
        sending={send.isPending}
        onSend={(body) => send.mutate(body)}
      />
    </div>
  );
}
