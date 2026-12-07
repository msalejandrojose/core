import {
  ArrowUp,
  Bell,
  Check,
  History,
  Loader2,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Textarea } from '@/components/ui/textarea';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { useWeddings } from '../api';
import { personName } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import type { BodasView } from '../layout/view-store';
import {
  AGENT,
  useAsk,
  useConversation,
  useConversations,
  useDeleteConversation,
  useReminders,
  useResolveDraft,
  useToggleReminder,
  type AiMessage,
  type AssistantDraft,
} from './api';
import { RichText } from './RichText';
import { when } from './when';

const CHIPS: Record<BodasView, string[]> = {
  PLANNER: [
    '¿Qué pagos vencen este mes?',
    '¿Qué finca tiene libre el 19 de junio para 150 personas?',
    'Resúmeme los mensajes sin leer',
    '¿Qué queda pendiente para la próxima boda?',
  ],
  VENUE: [
    '¿Qué eventos tenemos este mes?',
    '¿Qué menús especiales hay en la próxima boda?',
    '¿Tenemos libre el 19 de junio para unas 150 personas?',
    'Resúmeme los mensajes sin leer',
  ],
};

const CAN: Record<BodasView, { sees: string; not?: string }> = {
  PLANNER: {
    sees: 'Consulta todas las bodas, fincas, pagos, tareas y mensajes. Redacta mensajes a novios y fincas y prepara recordatorios.',
  },
  VENUE: {
    sees: 'Ve vuestros eventos, horarios, espacios, invitados confirmados, menús especiales, tareas de la finca y mensajes con la organización.',
    not: 'No ve presupuestos ni pagos de los novios, ni datos de otras fincas.',
  },
};

/** Línea que añade el selector de boda al principio de la pregunta. */
const SCOPE_RE = /^\[Boda: (.+?) · id ([0-9a-f-]{36})\]\n/;

function greeting(): string {
  const h = new Date().getHours();
  return h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
}

/**
 * Asistente de IA del organizador y de la finca: conversaciones a la
 * izquierda, chat en el centro y recordatorios a la derecha (en el móvil,
 * solo el chat a todo el ancho). Lo que propone enviar o guardar aparece como
 * tarjeta y no se hace hasta que se confirma.
 */
export function AssistantPage() {
  const { ctx, view } = useOutletContext<BodasOutletContext>();
  const code = AGENT[view];
  const [convId, setConvId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [scope, setScope] = useState<{ id: string; title: string } | null>(
    null,
  );
  const [showConvs, setShowConvs] = useState(false);
  const conversations = useConversations(code);
  const conv = useConversation(code, convId);
  const ask = useAsk(code);
  const remove = useDeleteConversation(code);
  const endRef = useRef<HTMLDivElement>(null);
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = useWeddings({ page: 1, limit: 50, from: today });

  const notConfigured =
    conversations.isError &&
    getApiErrorMessage(conversations.error, '').includes('AGENT_NOT_FOUND');

  const items = useMemo(
    () => interleave(conv.data?.messages ?? [], conv.data?.drafts ?? []),
    [conv.data],
  );
  const empty = !convId && !pending;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [items.length, pending]);

  function send(text: string) {
    const t = text.trim();
    if (!t || ask.isPending) return;
    const message = scope ? `[Boda: ${scope.title} · id ${scope.id}]\n${t}` : t;
    setPending(message);
    setDraft('');
    ask.mutate(
      { message, conversationId: convId },
      {
        onSuccess: (out) => {
          setConvId(out.conversationId);
          setPending(null);
        },
        onError: (e) => {
          setPending(null);
          setDraft(t);
          const msg = getApiErrorMessage(e, '');
          toast.error(
            !msg || msg === 'AI_PROVIDER_ERROR'
              ? 'El asistente no ha podido contestar. Prueba otra vez en un momento.'
              : msg,
          );
        },
      },
    );
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(draft);
  }

  function newChat() {
    setConvId(null);
    setPending(null);
    setShowConvs(false);
  }

  const name =
    view === 'VENUE'
      ? `equipo de ${ctx.venues[0]?.name ?? 'la finca'}`
      : (ctx.user.firstName ?? personName(ctx.user));

  const convList = (
    <nav
      aria-label="Conversaciones con el asistente"
      className="flex flex-col gap-1"
    >
      <button
        type="button"
        onClick={newChat}
        className="bg-card mb-2 flex min-h-11 items-center justify-center gap-2 rounded-xl border text-sm font-semibold"
      >
        <Plus size={16} /> Nueva conversación
      </button>
      <div className="text-muted-foreground px-2 pb-1 text-[11px] font-bold tracking-[0.08em] uppercase">
        Recientes
      </div>
      {(conversations.data ?? []).map((c) => (
        <div key={c.id} className="group flex items-stretch">
          <button
            type="button"
            aria-current={c.id === convId}
            onClick={() => {
              setConvId(c.id);
              setShowConvs(false);
            }}
            className={cn(
              'flex min-w-0 flex-1 flex-col rounded-xl border px-3 py-2.5 text-left',
              c.id === convId
                ? 'bg-card shadow-[inset_3px_0_0_var(--primary)]'
                : 'hover:bg-card border-transparent',
            )}
          >
            <span className="truncate text-sm font-semibold">
              {c.title.replace(SCOPE_RE, '')}
            </span>
            <span className="text-muted-foreground text-xs">
              {when(c.updatedAt)}
            </span>
          </button>
          <button
            type="button"
            aria-label="Borrar conversación"
            onClick={() =>
              remove.mutate(c.id, {
                onSuccess: () => c.id === convId && newChat(),
              })
            }
            className="text-muted-foreground hover:text-foreground flex w-9 items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100"
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      {conversations.data?.length === 0 && (
        <div className="text-muted-foreground px-2 text-sm">
          Aún no hay conversaciones.
        </div>
      )}
    </nav>
  );

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3 pb-2.5 lg:px-0 lg:pt-0 lg:pb-0">
        <div className="min-w-0">
          <h1 className="text-[22px] leading-tight font-extrabold tracking-[-0.025em] lg:text-[32px]">
            Asistente
          </h1>
          <div className="text-muted-foreground hidden text-[15px] lg:block">
            {view === 'PLANNER'
              ? 'Pregunta lo que quieras sobre tus bodas, fincas, pagos y mensajes. Responde con tus datos y te propone el siguiente paso.'
              : 'Pregunta por vuestros eventos, montajes, menús y disponibilidad. Responde con los datos de la finca.'}
          </div>
        </div>
        <div className="flex max-w-full items-center gap-2">
          <select
            aria-label="Sobre qué pregunto"
            value={scope?.id ?? ''}
            onChange={(e) => {
              const w = upcoming.data?.data.find(
                (x) => x.id === e.target.value,
              );
              setScope(w ? { id: w.id, title: w.title } : null);
            }}
            className="bg-card h-10 max-w-[220px] rounded-[10px] border px-3 text-[13px] font-medium"
          >
            <option value="">
              {view === 'PLANNER' ? 'Todas las bodas' : 'Todos los eventos'}
            </option>
            {(upcoming.data?.data ?? []).map((w) => (
              <option key={w.id} value={w.id}>
                {w.title}
                {w.date ? ` · ${shortDay(w.date)}` : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Conversaciones"
            aria-expanded={showConvs}
            onClick={() => setShowConvs((v) => !v)}
            className="bg-card flex size-10 items-center justify-center rounded-[10px] border xl:hidden"
          >
            <History size={17} />
          </button>
        </div>
      </header>

      {showConvs && (
        <div className="bg-background border-y px-4 py-3 xl:hidden">
          {convList}
        </div>
      )}

      <div className="flex flex-1 items-start gap-5">
        <aside className="sticky top-[132px] hidden w-[240px] flex-none xl:block">
          {convList}
        </aside>

        <section
          aria-label="Conversación"
          className="bg-card flex min-h-[calc(100svh-128px)] min-w-0 flex-1 flex-col border-t lg:min-h-[640px] lg:rounded-[18px] lg:border"
        >
          <div className="flex flex-1 flex-col gap-5 p-4 lg:p-6">
            {notConfigured ? (
              <div className="m-auto flex max-w-md flex-col items-center gap-2 text-center">
                <Sparkles className="text-primary" size={28} />
                <h2 className="text-lg font-extrabold">
                  El asistente aún no está activado
                </h2>
                <p className="text-muted-foreground text-sm">
                  Falta el agente «{code}». Se crea con el seed de bodas una vez
                  haya modelos de IA (Ajustes avanzados › Agentes de IA).
                </p>
              </div>
            ) : empty ? (
              <div className="m-auto flex w-full max-w-xl flex-col items-center gap-4 py-6 text-center">
                <span className="bg-primary-soft text-primary flex size-12 items-center justify-center rounded-2xl">
                  <Sparkles size={22} />
                </span>
                <h2 className="text-[22px] font-extrabold tracking-[-0.02em]">
                  {greeting()}, {name}
                </h2>
                <p className="text-muted-foreground text-[15px]">
                  ¿Por dónde empezamos?
                </p>
                <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                  {CHIPS[view].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => send(c)}
                      className="bg-background hover:border-primary min-h-12 rounded-xl border px-4 py-3 text-left text-sm font-medium"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {conv.isLoading && (
                  <Loader2 className="text-muted-foreground m-auto animate-spin" />
                )}
                {items.map((it) =>
                  it.kind === 'message' ? (
                    <Bubble key={it.message.id} message={it.message} />
                  ) : (
                    <DraftCard key={it.draft.id} draft={it.draft} />
                  ),
                )}
                {pending && (
                  <>
                    <Bubble
                      message={{
                        id: 'pending',
                        role: 'USER',
                        content: pending,
                        toolsUsed: [],
                        imageCount: 0,
                        createdAt: new Date().toISOString(),
                      }}
                    />
                    <div className="text-muted-foreground flex items-center gap-2 text-sm">
                      <Loader2 size={16} className="animate-spin" />
                      Mirando tus datos…
                    </div>
                  </>
                )}
              </>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={onSubmit}
            className="bg-card sticky bottom-0 flex flex-col gap-2 border-t px-3 pt-2.5 pb-3.5 lg:rounded-b-[18px] lg:px-5"
          >
            {!empty && (
              <div className="flex gap-2 overflow-x-auto pb-0.5">
                {CHIPS[view].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => send(c)}
                    className="bg-background flex-none rounded-full border px-3 py-1.5 text-[13px] font-medium whitespace-nowrap"
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
            <div className="bg-background flex items-end gap-2 rounded-2xl border p-1.5 pl-3">
              <Textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send(draft);
                  }
                }}
                rows={1}
                aria-label="Pregunta al asistente"
                placeholder={
                  scope
                    ? `Pregunta sobre la boda de ${scope.title}…`
                    : view === 'PLANNER'
                      ? 'Pregunta sobre cualquier boda, finca o pago…'
                      : 'Pregunta por un evento, un montaje o una fecha…'
                }
                className="max-h-40 min-h-10 flex-1 resize-none border-0 bg-transparent px-0 py-2 text-[15px] shadow-none focus-visible:ring-0"
                disabled={notConfigured}
              />
              <button
                type="submit"
                aria-label="Preguntar"
                disabled={!draft.trim() || ask.isPending || notConfigured}
                className="bg-primary flex size-10 flex-none items-center justify-center rounded-xl text-white disabled:opacity-40"
              >
                <ArrowUp size={18} />
              </button>
            </div>
            <div className="text-muted-foreground hidden text-center text-xs lg:block">
              El asistente nunca envía mensajes ni guarda nada sin que lo
              confirmes.
            </div>
          </form>
        </section>

        <aside
          aria-label="Recordatorios"
          className="sticky top-[132px] hidden w-[300px] flex-none flex-col gap-4 xl:flex"
        >
          <TodayReminders view={view} />
          <div className="bg-card flex flex-col gap-2 rounded-[18px] border p-5">
            <h2 className="text-sm font-extrabold">Qué puede hacer aquí</h2>
            <p className="text-body text-[13px] leading-relaxed">
              {CAN[view].sees}
            </p>
            {CAN[view].not && (
              <p className="text-body text-[13px] leading-relaxed">
                {CAN[view].not}
              </p>
            )}
            <p className="text-muted-foreground text-[13px]">
              Lo que envía o guarda, siempre con tu visto bueno.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}

type Item =
  | { kind: 'message'; message: AiMessage }
  | { kind: 'draft'; draft: AssistantDraft };

/** Cada borrador va justo después de la respuesta en la que se propuso. */
function interleave(messages: AiMessage[], drafts: AssistantDraft[]): Item[] {
  const out: Item[] = [];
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

function Bubble({ message }: { message: AiMessage }) {
  if (message.role === 'USER') {
    const m = message.content.match(SCOPE_RE);
    const text = message.content.replace(SCOPE_RE, '');
    return (
      <div className="flex flex-col items-end gap-1">
        {m && (
          <span className="text-muted-foreground text-xs font-semibold">
            Sobre {m[1]}
          </span>
        )}
        <div className="bg-foreground text-background max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-[15px] whitespace-pre-wrap lg:max-w-[75%]">
          {text}
        </div>
      </div>
    );
  }
  return (
    <div className="flex max-w-full gap-3 lg:max-w-[88%]">
      <span
        aria-hidden="true"
        className="bg-primary-soft text-primary mt-0.5 flex size-8 flex-none items-center justify-center rounded-xl"
      >
        <Sparkles size={15} />
      </span>
      <div className="text-foreground min-w-0 flex-1 text-[15px] leading-relaxed">
        <RichText text={message.content} />
        {message.toolsUsed.length > 0 && (
          <div className="text-muted-foreground mt-2 text-xs">
            Según {sources(message.toolsUsed)}
          </div>
        )}
      </div>
    </div>
  );
}

const TOOL_SOURCE: Record<string, string> = {
  bodas_buscar: 'Bodas',
  bodas_resumen: 'la ficha de la boda',
  bodas_pagos_pendientes: 'Pagos',
  bodas_disponibilidad: 'Disponibilidad',
  bodas_mensajes: 'Mensajes',
  bodas_recordatorios: 'Recordatorios',
};

function sources(tools: string[]): string {
  const names = [...new Set(tools.map((t) => TOOL_SOURCE[t]).filter(Boolean))];
  return names.length ? names.join(', ') : 'tus datos';
}

/** Tarjeta de lo que el asistente propone: nada se hace sin confirmar. */
function DraftCard({ draft }: { draft: AssistantDraft }) {
  const resolve = useResolveDraft();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(
    draft.kind === 'MESSAGE' ? (draft.body ?? '') : (draft.title ?? ''),
  );
  const isMsg = draft.kind === 'MESSAGE';
  const busy = resolve.isPending;

  return (
    <div className="ml-0 flex max-w-full flex-col gap-3 rounded-2xl border border-[#E7D3D9] bg-[#FBF7F8] p-4 lg:ml-11 lg:max-w-[80%] dark:border-border dark:bg-card">
      <div className="text-primary flex items-center gap-2 text-xs font-bold tracking-[0.06em] uppercase">
        {isMsg ? <Send size={13} /> : <Bell size={13} />}
        {isMsg ? 'Mensaje para revisar' : 'Recordatorio para revisar'}
      </div>
      {isMsg ? (
        <div className="text-sm">
          <strong>Para:</strong> {draft.to} · Mensajes de Velada
        </div>
      ) : (
        <div className="text-muted-foreground text-sm">
          {draft.dueAt && when(draft.dueAt, true)}
          {draft.weddingTitle && ` · ${draft.weddingTitle}`}
          {' · Para: '}
          {draft.audience === 'COUPLE'
            ? 'los novios'
            : draft.audience === 'VENUE'
              ? 'la finca'
              : 'ti'}
        </div>
      )}
      {editing ? (
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={isMsg ? 5 : 2}
          className="bg-card text-[15px]"
          aria-label={isMsg ? 'Texto del mensaje' : 'Recordatorio'}
        />
      ) : (
        <div className="bg-card rounded-xl border px-3.5 py-3 text-[15px] whitespace-pre-wrap">
          {isMsg ? draft.body : draft.title}
        </div>
      )}
      {draft.status === 'PENDING' ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || !text.trim()}
            onClick={() =>
              resolve.mutate({
                id: draft.id,
                action: 'confirm',
                ...(editing ? (isMsg ? { body: text } : { title: text }) : {}),
              })
            }
            className="bg-primary flex min-h-10 items-center gap-1.5 rounded-[10px] px-4 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Check size={15} />
            )}
            {isMsg ? 'Enviar' : 'Guardar'}
          </button>
          {!editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="bg-card flex min-h-10 items-center gap-1.5 rounded-[10px] border px-4 text-sm font-semibold"
            >
              <Pencil size={14} /> Editar
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => resolve.mutate({ id: draft.id, action: 'discard' })}
            className="text-body flex min-h-10 items-center gap-1.5 rounded-[10px] px-3 text-sm font-semibold"
          >
            <X size={14} /> Descartar
          </button>
        </div>
      ) : (
        <div
          className={cn(
            'text-sm font-semibold',
            draft.status === 'DONE' ? 'text-success' : 'text-muted-foreground',
          )}
        >
          {draft.status === 'DONE'
            ? `${isMsg ? 'Enviado' : 'Guardado'} · ${when(draft.resolvedAt!)}`
            : 'Descartado'}
          {draft.status === 'DONE' && isMsg && draft.resultId && (
            <>
              {' · '}
              <Link to="/mensajes" className="text-primary underline">
                Ver en Mensajes
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function TodayReminders({ view }: { view: BodasView }) {
  const list = useReminders(view);
  const toggle = useToggleReminder(view);
  const today = (list.data?.reminders ?? []).filter(
    (r) => r.group === 'LATE' || r.group === 'TODAY',
  );
  const auto = (list.data?.auto ?? []).filter(
    (a) => a.group === 'LATE' || a.group === 'TODAY',
  );
  return (
    <div className="bg-card flex flex-col gap-3 rounded-[18px] border p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-extrabold">Recordatorios de hoy</h2>
        {view === 'PLANNER' && (
          <Link
            to="/recordatorios"
            className="text-primary text-[13px] font-semibold"
          >
            Ver todos
          </Link>
        )}
      </div>
      {today.map((r) => (
        <label key={r.id} className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={r.done}
            onChange={() => toggle.mutate({ id: r.id, done: !r.done })}
            className="accent-primary mt-0.5 size-5 flex-none"
          />
          <span className="min-w-0">
            <span
              className={cn(
                'block text-sm font-semibold',
                r.done && 'text-muted-foreground line-through',
              )}
            >
              {r.title}
            </span>
            <span className="text-muted-foreground block text-xs">
              {when(r.dueAt, true)}
              {r.wedding && ` · ${r.wedding.title}`}
            </span>
          </span>
        </label>
      ))}
      {auto.map((a) => (
        <div key={a.key} className="flex items-start gap-3">
          <Bell size={16} className="text-primary mt-0.5 flex-none" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{a.title}</span>
            <span className="text-muted-foreground block text-xs">
              {a.wedding.title} · automático
            </span>
          </span>
        </div>
      ))}
      {!list.isLoading && !today.length && !auto.length && (
        <div className="text-muted-foreground text-sm">
          Nada para hoy. Pídele al asistente que te recuerde algo.
        </div>
      )}
    </div>
  );
}

function shortDay(value: string): string {
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(value));
}
