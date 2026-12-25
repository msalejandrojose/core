import { Bot, Send, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAiAgents } from '@/features/ai/hooks';
import { cn } from '@/lib/utils';
import {
  EmptyState,
  PageTitle,
  Panel,
  Pill,
  Segmented,
} from '../components/kit';
import { formatDateTime, type Tone } from '../format';
import {
  useAssign,
  useConversation,
  useConversations,
  useInstagramAccount,
  useMarkRead,
  useRemoveConversation,
  useReply,
  type Account,
  type Conversation,
  type ConversationDetail,
  type Message,
  type Status,
} from './api';
import { ConnectDialog } from './ConnectDialog';

const AGENT_CODE = 'unaly-instagram';

const STATUS: Record<Status, { label: string; tone: Tone }> = {
  WAITING: { label: 'Te espera', tone: 'amber' },
  HUMAN: { label: 'La llevas tú', tone: 'blue' },
  AGENT: { label: 'Agente', tone: 'neutral' },
};

const who = (c: Conversation) =>
  c.username ? `@${c.username}` : (c.name ?? 'Alguien de Instagram');

/** Lo que escriben al Instagram de Unaly: el agente contesta y tú lo delicado. */
export function InstagramPage() {
  const account = useInstagramAccount();
  const [connecting, setConnecting] = useState(false);
  const connected = !!account.data?.username;

  return (
    <>
      <PageTitle
        title="Instagram"
        subtitle="El agente contesta las dudas. Lo delicado te lo pasa y espera a que contestes tú."
        actions={
          connected && (
            <Button
              variant="outline"
              className="h-11 rounded-[10px]"
              onClick={() => setConnecting(true)}
            >
              @{account.data!.username}
            </Button>
          )
        }
      />
      {account.isLoading ? (
        <Skeleton className="h-96 w-full rounded-[18px]" />
      ) : account.isError || !account.data ? (
        <Panel>
          <EmptyState
            title="No se ha podido cargar Instagram"
            action={
              <Button variant="outline" onClick={() => void account.refetch()}>
                Reintentar
              </Button>
            }
          />
        </Panel>
      ) : (
        <>
          <Notes account={account.data} onConnect={() => setConnecting(true)} />
          <Inbox connected={connected} onConnect={() => setConnecting(true)} />
          {connecting && (
            <ConnectDialog
              account={account.data}
              onClose={() => setConnecting(false)}
            />
          )}
        </>
      )}
    </>
  );
}

/** Por qué el agente no está contestando, si es que algo falta. */
function Notes({
  account,
  onConnect,
}: {
  account: Account;
  onConnect: () => void;
}) {
  const agents = useAiAgents();
  const agent = agents.data?.find((a) => a.code === AGENT_CODE);
  if (!account.username) return null;
  if (account.lastError)
    return (
      <Note
        action={
          <Button variant="outline" onClick={onConnect}>
            Revisar la conexión
          </Button>
        }
      >
        {account.lastError}
      </Note>
    );
  if (!account.aiReady)
    return (
      <Note>
        Falta la clave de OpenAI en el servidor. Mientras tanto, todo lo que
        escriban te llega a ti.
      </Note>
    );
  if (agents.data && !agent?.enabled)
    return (
      <Note
        action={
          agent && (
            <Button asChild variant="outline">
              <Link to={`/agentes/${agent.id}`}>Probarlo y activarlo</Link>
            </Button>
          )
        }
      >
        El agente está apagado: todo lo que escriban te llega a ti.
      </Note>
    );
  return null;
}

function Note({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className="bg-card flex flex-wrap items-center justify-between gap-3 rounded-[14px] border px-5 py-3.5 text-[15px] font-semibold"
    >
      <span className="min-w-0 flex-1 basis-64">{children}</span>
      {action}
    </div>
  );
}

function Inbox({
  connected,
  onConnect,
}: {
  connected: boolean;
  onConnect: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const selected = params.get('c');
  const [filter, setFilter] = useState<'ALL' | 'WAITING'>('ALL');
  const list = useConversations(filter === 'ALL' ? undefined : filter);
  const rows = list.data ?? [];

  if (!connected && !list.isLoading && !rows.length && filter === 'ALL')
    return (
      <Panel>
        <EmptyState
          title="Conecta la cuenta de Unaly"
          action={
            <Button className="h-11 rounded-[10px]" onClick={onConnect}>
              Conectar Instagram
            </Button>
          }
        >
          Verás aquí los mensajes privados y los comentarios, con lo que ha
          contestado el agente y lo que espera por ti.
        </EmptyState>
      </Panel>
    );

  return (
    <div className="bg-card grid min-h-[560px] grid-cols-1 overflow-hidden rounded-[18px] border md:h-[calc(100svh-290px)] md:grid-cols-[340px_1fr]">
      <aside
        className={cn(
          'flex min-h-0 min-w-0 flex-col md:border-r',
          selected && 'hidden md:flex',
        )}
      >
        <div className="border-b px-4 py-3">
          <Segmented
            label="Qué conversaciones ver"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ALL', label: 'Todas' },
              { value: 'WAITING', label: 'Te esperan' },
            ]}
          />
        </div>
        {list.isLoading ? (
          <Skeleton className="m-4 h-40" />
        ) : list.isError ? (
          <EmptyState
            title="No se han podido cargar"
            action={
              <Button variant="outline" onClick={() => void list.refetch()}>
                Reintentar
              </Button>
            }
          />
        ) : !rows.length ? (
          <EmptyState
            title={
              filter === 'WAITING'
                ? 'Nadie te espera'
                : 'Aún no ha escrito nadie'
            }
          />
        ) : (
          <ul className="flex-1 overflow-y-auto">
            {rows.map((c) => (
              <li key={c.id}>
                <Row
                  c={c}
                  on={c.id === selected}
                  onClick={() => setParams({ c: c.id })}
                />
              </li>
            ))}
          </ul>
        )}
      </aside>
      <section
        aria-label="Conversación"
        className={cn(
          'flex min-h-0 min-w-0 flex-col',
          !selected && 'hidden md:flex',
        )}
      >
        {selected ? (
          <Talk key={selected} id={selected} onBack={() => setParams({})} />
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState title="Elige una conversación" />
          </div>
        )}
      </section>
    </div>
  );
}

function Row({
  c,
  on,
  onClick,
}: {
  c: Conversation;
  on: boolean;
  onClick: () => void;
}) {
  const last = c.lastMessage;
  const unread = c.unread > 0 && c.status !== 'AGENT';
  return (
    <button
      type="button"
      aria-current={on || undefined}
      onClick={onClick}
      className={cn(
        'hover:bg-secondary/60 flex w-full flex-col gap-1 border-b px-4 py-3 text-left',
        on && 'bg-secondary',
      )}
    >
      <span className="flex items-center gap-2">
        <span
          className={cn(
            'min-w-0 flex-1 truncate text-[15px]',
            unread ? 'font-extrabold' : 'font-semibold',
          )}
        >
          {who(c)}
        </span>
        <Pill tone={STATUS[c.status].tone}>{STATUS[c.status].label}</Pill>
      </span>
      {last && (
        <span className="text-body truncate text-sm">
          {last.author === 'AGENT' && 'Agente: '}
          {last.author === 'PERSON' && 'Tú: '}
          {last.body}
        </span>
      )}
      <span className="text-muted-foreground text-[13px]">
        {formatDateTime(c.lastMessageAt)}
      </span>
    </button>
  );
}

function Talk({ id, onBack }: { id: string; onBack: () => void }) {
  const { data: c, isLoading, isError } = useConversation(id);
  const { mutate: markRead } = useMarkRead();
  const assign = useAssign(id);
  const remove = useRemoveConversation();
  const [removing, setRemoving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const count = c?.messages.length ?? 0;
  const unread = c?.unread ?? 0;

  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [count]);
  useEffect(() => {
    if (unread) markRead(id);
  }, [id, unread, markRead]);

  if (isLoading) return <Skeleton className="m-6 h-64" />;
  if (isError || !c)
    return (
      <EmptyState
        title="No encontramos esta conversación"
        action={
          <Button variant="outline" onClick={onBack}>
            Volver
          </Button>
        }
      />
    );

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-5 py-3">
        <Button
          variant="ghost"
          className="-ml-3 h-11 md:hidden"
          onClick={onBack}
        >
          Volver
        </Button>
        <div className="min-w-[60%] flex-1 md:min-w-0">
          <h2 className="truncate font-extrabold">
            {c.username ? (
              <a
                href={`https://www.instagram.com/${encodeURIComponent(c.username)}/`}
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
              >
                @{c.username}
              </a>
            ) : (
              who(c)
            )}
          </h2>
          {c.username && c.name && (
            <p className="text-muted-foreground truncate text-sm">{c.name}</p>
          )}
        </div>
        <Button
          variant="outline"
          className="h-11 rounded-[10px]"
          disabled={assign.isPending}
          onClick={() =>
            assign.mutate(c.status === 'AGENT' ? 'HUMAN' : 'AGENT')
          }
        >
          {c.status === 'AGENT' ? 'Contesto yo' : 'Que siga el agente'}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Borrar la conversación"
          onClick={() => setRemoving(true)}
        >
          <Trash2 />
        </Button>
      </header>
      {c.status === 'WAITING' && c.reason && (
        <p className="bg-warning-soft text-warning border-b px-5 py-2.5 text-[15px] font-semibold">
          Por qué te espera: {c.reason}
        </p>
      )}
      <div
        ref={box}
        className="flex min-h-64 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4"
      >
        {c.messages.map((m) => (
          <Bubble key={m.id} m={m} />
        ))}
      </div>
      <Reply c={c} />
      <AlertDialog open={removing} onOpenChange={setRemoving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              ¿Borrar la conversación con {who(c)}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Se borra de Unaly y no se puede recuperar. En Instagram sigue
              estando.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => remove.mutate(id, { onSuccess: onBack })}
            >
              Borrar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Bubble({ m }: { m: Message }) {
  const theirs = m.author === 'CONTACT';
  return (
    <div
      className={cn(
        'flex max-w-[85%] flex-col gap-1 sm:max-w-[75%]',
        theirs ? 'items-start' : 'items-end self-end',
      )}
    >
      <span className="text-muted-foreground flex items-center gap-1.5 text-[13px]">
        {m.author === 'AGENT' && (
          <>
            <Bot size={14} aria-hidden="true" /> Agente ·
          </>
        )}
        {m.author === 'PERSON' && 'Equipo ·'}
        {m.kind === 'COMMENT' && 'Comentario público ·'}{' '}
        {formatDateTime(m.sentAt)}
      </span>
      <div
        className={cn(
          'max-w-full rounded-2xl px-3.5 py-2.5 text-[15px] leading-normal break-words whitespace-pre-wrap',
          theirs
            ? 'bg-secondary'
            : m.author === 'AGENT'
              ? 'bg-primary-soft'
              : 'bg-primary text-white',
          m.status === 'FAILED' && 'opacity-60',
        )}
      >
        {m.body}
      </div>
      {m.status === 'FAILED' && (
        <span className="text-destructive text-[13px] font-semibold">
          No se ha enviado
        </span>
      )}
    </div>
  );
}

function Reply({ c }: { c: ConversationDetail }) {
  const reply = useReply(c.id);
  const [body, setBody] = useState('');

  if (!c.canReply)
    return (
      <p className="text-body border-t px-5 py-4 text-[15px]">
        Instagram solo deja contestar desde aquí durante las 24 horas siguientes
        a su último mensaje. Escríbele desde la app de Instagram.
      </p>
    );

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (text && !reply.isPending)
      reply.mutate(text, { onSuccess: () => setBody('') });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 border-t px-5 py-3">
      <div className="flex items-end gap-2">
        <Textarea
          rows={2}
          aria-label="Tu respuesta"
          aria-describedby="plazo"
          className="min-h-0 flex-1 resize-none text-base md:text-[15px]"
          placeholder="Escribe tu respuesta"
          maxLength={1000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey))
              e.currentTarget.form?.requestSubmit();
          }}
        />
        <Button
          type="submit"
          className="size-11 rounded-[10px]"
          aria-label="Enviar"
          disabled={!body.trim() || reply.isPending}
        >
          <Send />
        </Button>
      </div>
      <p id="plazo" className="text-muted-foreground text-[13px]">
        {c.canReply === 'comment'
          ? `Le llegará por privado. Solo puedes mandarle un mensaje hasta que conteste, antes del ${formatDateTime(c.replyUntil)}.`
          : `Puedes contestar hasta el ${formatDateTime(c.replyUntil)}.`}
        {c.status === 'AGENT' && ' Si contestas, el agente deja de escribir.'}
      </p>
    </form>
  );
}
