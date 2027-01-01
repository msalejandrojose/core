import {
  ArrowUp,
  Bell,
  History,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useWeddings } from '../api';
import { personName } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import type { WorkView } from '../layout/views';
import {
  useAgentsAt,
  useConversations,
  useDeleteConversation,
  useReminders,
  useToggleReminder,
} from './api';
import { Thread } from './chat';
import { SCOPE_RE, useChat, type ChatScope } from './use-chat';
import { when } from './when';

const CHIPS: Record<WorkView, string[]> = {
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

const CAN: Record<WorkView, { sees: string; not?: string }> = {
  PLANNER: {
    sees: 'Consulta todas las bodas, fincas, pagos, tareas y mensajes. Redacta mensajes a novios y fincas y prepara recordatorios.',
  },
  VENUE: {
    sees: 'Ve vuestros eventos, horarios, espacios, invitados confirmados, menús especiales, tareas de la finca y mensajes con la organización.',
    not: 'No ve presupuestos ni pagos de los novios, ni datos de otras fincas.',
  },
};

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
  const agents = useAgentsAt(view, 'assistant');
  const [chosen, setChosen] = useState<string | null>(null);
  const agent =
    agents.data?.find((a) => a.code === chosen) ?? agents.data?.[0] ?? null;
  const code = agent?.code ?? '';
  const [scope, setScope] = useState<ChatScope | null>(null);
  const [showConvs, setShowConvs] = useState(false);
  const conversations = useConversations(code);
  const chat = useChat(code, scope);
  const { send } = chat;
  const remove = useDeleteConversation(code);
  const endRef = useRef<HTMLDivElement>(null);
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = useWeddings({ page: 1, limit: 50, from: today });
  const off = !agent;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [chat.items.length, chat.pending]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(chat.text);
  }

  function newChat() {
    chat.open(null);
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
      <div className="text-muted-foreground px-2 pb-1 text-xs font-bold tracking-[0.08em] uppercase">
        Recientes
      </div>
      {(conversations.data ?? []).map((c) => (
        <div key={c.id} className="group flex items-stretch">
          <button
            type="button"
            aria-current={c.id === chat.convId}
            onClick={() => {
              chat.open(c.id);
              setShowConvs(false);
            }}
            className={cn(
              'flex min-w-0 flex-1 flex-col rounded-xl border px-3 py-2.5 text-left',
              c.id === chat.convId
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
                onSuccess: () => c.id === chat.convId && newChat(),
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
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {(agents.data?.length ?? 0) > 1 && (
            <select
              aria-label="A quién pregunto"
              value={code}
              onChange={(e) => {
                setChosen(e.target.value);
                newChat();
              }}
              className="bg-card h-10 max-w-[220px] rounded-[10px] border px-3 text-[13px] font-medium"
            >
              {agents.data!.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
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
            {agents.isLoading ? (
              <Loader2 className="text-muted-foreground m-auto animate-spin" />
            ) : off ? (
              <div className="m-auto flex max-w-md flex-col items-center gap-2 text-center">
                <Sparkles className="text-primary" size={28} />
                <h2 className="text-lg font-extrabold">
                  El asistente está apagado
                </h2>
                <p className="text-muted-foreground text-sm">
                  {ctx.canManageAgents ? (
                    <>
                      Enciéndelo en{' '}
                      <Link to="/agentes" className="text-primary underline">
                        Agentes
                      </Link>{' '}
                      y marca que aparezca en Asistente.
                    </>
                  ) : (
                    'Vuelve a mirar más tarde o escribe a la organización.'
                  )}
                </p>
              </div>
            ) : chat.empty ? (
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
              <Thread chat={chat} />
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={onSubmit}
            className="bg-card sticky bottom-0 flex flex-col gap-2 border-t px-3 pt-2.5 pb-3.5 lg:rounded-b-[18px] lg:px-5"
          >
            {!chat.empty && !off && (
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
                value={chat.text}
                onChange={(e) => chat.setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send(chat.text);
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
                disabled={off}
              />
              <button
                type="submit"
                aria-label="Preguntar"
                disabled={!chat.text.trim() || chat.asking || off}
                className="bg-primary flex size-10 flex-none items-center justify-center rounded-xl text-white disabled:opacity-40"
              >
                <ArrowUp size={18} />
              </button>
            </div>
            <div className="text-muted-foreground text-center text-xs">
              Te contesta una inteligencia artificial, no una persona. Puede
              equivocarse. El asistente nunca envía mensajes ni guarda nada sin
              que lo confirmes.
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

function TodayReminders({ view }: { view: WorkView }) {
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
