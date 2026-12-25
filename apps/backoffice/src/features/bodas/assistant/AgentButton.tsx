import { ArrowUp, Plus, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import type { BodasView } from '../layout/view-store';
import { useAgentsAt, type AvailableAgent } from './api';
import { Thread } from './chat';
import { useChat, type ChatScope } from './use-chat';

/**
 * Los agentes que administración ha puesto en esta pantalla. Si no hay
 * ninguno encendido, no sale nada.
 */
export function AgentButtons({
  audience,
  placement,
  wedding,
}: {
  audience: BodasView;
  placement: string;
  /** En la ficha de una boda, se habla de esa. */
  wedding?: ChatScope;
}) {
  const { data } = useAgentsAt(audience, placement);
  const [open, setOpen] = useState<AvailableAgent | null>(null);
  return (
    <>
      {(data ?? []).map((a) => (
        <Button key={a.code} variant="outline" onClick={() => setOpen(a)}>
          <Sparkles /> {a.name}
        </Button>
      ))}
      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        {open && <AgentChat agent={open} wedding={wedding ?? null} />}
      </Dialog>
    </>
  );
}

function AgentChat({
  agent,
  wedding,
}: {
  agent: AvailableAgent;
  wedding: ChatScope | null;
}) {
  const chat = useChat(agent.code, wedding);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [chat.items.length, chat.pending]);
  return (
    <DialogContent className="flex h-[min(720px,calc(100svh-2rem))] flex-col gap-0 p-0 sm:max-w-xl">
      <header className="flex items-start justify-between gap-3 border-b py-4 pr-14 pl-5">
        <div className="min-w-0">
          <DialogTitle className="text-lg font-extrabold">
            {agent.name}
          </DialogTitle>
          <DialogDescription>
            {wedding
              ? `Sobre la boda de ${wedding.title}`
              : 'Contesta con tus datos'}
          </DialogDescription>
        </div>
        {!chat.empty && (
          <Button variant="outline" size="sm" onClick={() => chat.open(null)}>
            <Plus /> Nueva
          </Button>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5">
        {chat.empty && (
          <p className="text-muted-foreground m-auto max-w-sm text-center text-[15px]">
            ¿Qué necesitas? Lo que proponga enviar o reservar, siempre con tu
            visto bueno.
          </p>
        )}
        <Thread chat={chat} />
        <div ref={endRef} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          chat.send(chat.text);
        }}
        className="flex items-end gap-2 border-t p-3"
      >
        <Textarea
          value={chat.text}
          onChange={(e) => chat.setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              chat.send(chat.text);
            }
          }}
          rows={1}
          aria-label="Escribe tu pregunta"
          placeholder="Escribe tu pregunta"
          className="bg-background max-h-32 min-h-11 flex-1 resize-none text-[15px]"
        />
        <button
          type="submit"
          aria-label="Preguntar"
          disabled={!chat.text.trim() || chat.asking}
          className="bg-primary flex size-11 flex-none items-center justify-center rounded-[10px] text-white disabled:opacity-40"
        >
          <ArrowUp size={18} />
        </button>
      </form>
    </DialogContent>
  );
}
