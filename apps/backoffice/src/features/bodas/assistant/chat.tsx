import {
  Bell,
  CalendarHeart,
  Check,
  Loader2,
  Pencil,
  Receipt,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { APPOINTMENT_LABEL, slotLabel } from '../appointments/api';
import { useResolveDraft, type AiMessage, type AssistantDraft } from './api';
import { RichText } from './RichText';
import { SCOPE_RE, type useChat } from './use-chat';
import { when } from './when';

/** Lo dicho en la conversación, con las tarjetas de lo que propone. */
export function Thread({ chat }: { chat: ReturnType<typeof useChat> }) {
  return (
    <>
      {chat.loading && (
        <Loader2 className="text-muted-foreground m-auto animate-spin" />
      )}
      {chat.items.map((it) =>
        it.kind === 'message' ? (
          <Bubble key={it.message.id} message={it.message} />
        ) : (
          <DraftCard key={it.draft.id} draft={it.draft} />
        ),
      )}
      {chat.pending && (
        <>
          <Bubble message={{ role: 'USER', content: chat.pending }} />
          <div
            role="status"
            className="text-muted-foreground flex items-center gap-2 text-sm"
          >
            <Loader2 size={16} className="animate-spin" />
            Mirando tus datos…
          </div>
        </>
      )}
    </>
  );
}

export function Bubble({
  message,
}: {
  message: Pick<AiMessage, 'role' | 'content'> & { toolsUsed?: string[] };
}) {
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
        {!!message.toolsUsed?.length && (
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
  precios_buscar: 'Presupuesto',
  precios_comparar: 'Presupuesto',
  agenda_huecos: 'Agenda',
  cocina_bodas: 'lo entregado a cocina',
  cocina_ficha: 'lo entregado a cocina',
};

function sources(tools: string[]): string {
  const names = [...new Set(tools.map((t) => TOOL_SOURCE[t]).filter(Boolean))];
  return names.length ? names.join(', ') : 'tus datos';
}

/** Tarjeta de lo que el asistente propone: nada se hace sin confirmar. */
export function DraftCard({ draft }: { draft: AssistantDraft }) {
  if (draft.appointment)
    return <AppointmentCard draft={draft} a={draft.appointment} />;
  return <TextCard draft={draft} />;
}

function Card({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="ml-0 flex max-w-full flex-col gap-3 rounded-2xl border border-[#E7D3D9] bg-[#FBF7F8] p-4 lg:ml-11 lg:max-w-[80%] dark:border-border dark:bg-card">
      <h3 className="text-primary flex items-center gap-2 text-xs font-bold tracking-[0.06em] uppercase">
        {icon}
        {title}
      </h3>
      {children}
    </section>
  );
}

function ConfirmButton({
  busy,
  disabled,
  onClick,
  children,
}: {
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={busy || disabled}
      onClick={onClick}
      className="bg-primary flex min-h-11 items-center gap-1.5 rounded-[10px] px-4 text-sm font-semibold text-white disabled:opacity-50"
    >
      {busy ? (
        <Loader2 size={15} className="animate-spin" />
      ) : (
        <Check size={15} />
      )}
      {children}
    </button>
  );
}

function DiscardButton({ busy, id }: { busy: boolean; id: string }) {
  const resolve = useResolveDraft();
  return (
    <button
      type="button"
      disabled={busy || resolve.isPending}
      onClick={() => resolve.mutate({ id, action: 'discard' })}
      className="text-body flex min-h-11 items-center gap-1.5 rounded-[10px] px-3 text-sm font-semibold"
    >
      <X size={14} /> Descartar
    </button>
  );
}

const TEXT_CARD = {
  MESSAGE: {
    icon: <Send size={13} />,
    title: 'Mensaje para revisar',
    confirm: 'Enviar',
    done: 'Enviado',
    field: 'Texto del mensaje',
  },
  QUOTE: {
    icon: <Receipt size={13} />,
    title: 'Petición de presupuesto para revisar',
    confirm: 'Enviar por email',
    done: 'Enviada',
    field: 'Texto de la petición',
  },
  REMINDER: {
    icon: <Bell size={13} />,
    title: 'Recordatorio para revisar',
    confirm: 'Guardar',
    done: 'Guardado',
    field: 'Recordatorio',
  },
};

function TextCard({ draft }: { draft: AssistantDraft }) {
  const resolve = useResolveDraft();
  const reminder = draft.kind === 'REMINDER';
  const text = (reminder ? draft.title : draft.body) ?? '';
  const [edited, setEdited] = useState<string | null>(null);
  const t =
    TEXT_CARD[
      reminder ? 'REMINDER' : draft.kind === 'QUOTE' ? 'QUOTE' : 'MESSAGE'
    ];
  const busy = resolve.isPending;

  return (
    <Card icon={t.icon} title={t.title}>
      {reminder ? (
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
      ) : (
        <div className="text-sm">
          <strong>Para:</strong> {draft.to} ·{' '}
          {draft.kind === 'QUOTE'
            ? 'por email. Te contesta a ti.'
            : 'Mensajes de Unaly'}
        </div>
      )}
      {edited !== null && draft.status === 'PENDING' ? (
        <Textarea
          value={edited}
          onChange={(e) => setEdited(e.target.value)}
          rows={reminder ? 2 : 5}
          className="bg-card text-[15px]"
          aria-label={t.field}
        />
      ) : (
        <div className="bg-card rounded-xl border px-3.5 py-3 text-[15px] whitespace-pre-wrap">
          {text}
        </div>
      )}
      {draft.status === 'PENDING' ? (
        <div className="flex flex-wrap gap-2">
          <ConfirmButton
            busy={busy}
            disabled={edited !== null && !edited.trim()}
            onClick={() =>
              resolve.mutate({
                id: draft.id,
                action: 'confirm',
                ...(edited === null
                  ? {}
                  : reminder
                    ? { title: edited }
                    : { body: edited }),
              })
            }
          >
            {t.confirm}
          </ConfirmButton>
          {edited === null && (
            <button
              type="button"
              onClick={() => setEdited(text)}
              className="bg-card flex min-h-11 items-center gap-1.5 rounded-[10px] border px-4 text-sm font-semibold"
            >
              <Pencil size={14} /> Editar
            </button>
          )}
          <DiscardButton busy={busy} id={draft.id} />
        </div>
      ) : (
        <Resolved done={draft.status === 'DONE'}>
          {draft.status === 'DONE'
            ? `${t.done} · ${when(draft.resolvedAt!)}`
            : 'Descartado'}
          {draft.status === 'DONE' &&
            draft.kind === 'MESSAGE' &&
            draft.resultId && (
              <>
                {' · '}
                <Link to="/mensajes" className="text-primary underline">
                  Ver en Mensajes
                </Link>
              </>
            )}
        </Resolved>
      )}
    </Card>
  );
}

function Resolved({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        'text-sm font-semibold',
        done ? 'text-success' : 'text-muted-foreground',
      )}
    >
      {children}
    </div>
  );
}

/** Una cita: se elige una de las horas y, hasta que se confirme, se cambia. */
function AppointmentCard({
  draft,
  a,
}: {
  draft: AssistantDraft;
  a: NonNullable<AssistantDraft['appointment']>;
}) {
  const resolve = useResolveDraft();
  const [picked, setPicked] = useState(a.startsAt ?? a.options[0]);
  const [changing, setChanging] = useState(false);
  const choosing = draft.status === 'PENDING' || changing;

  return (
    <Card icon={<CalendarHeart size={13} />} title={APPOINTMENT_LABEL[a.kind]}>
      <div className="text-sm">
        {[
          a.placeName,
          draft.weddingTitle,
          a.people && (a.people === 1 ? '1 persona' : `${a.people} personas`),
        ]
          .filter(Boolean)
          .join(' · ')}
      </div>
      {choosing ? (
        <>
          <div role="group" aria-label="Hora" className="flex flex-col gap-2">
            {a.options.map((o) => (
              <button
                key={o}
                type="button"
                aria-pressed={o === picked}
                onClick={() => setPicked(o)}
                className={cn(
                  'min-h-11 rounded-xl border px-3.5 text-left text-[15px]',
                  o === picked
                    ? 'border-primary bg-primary-soft font-bold'
                    : 'bg-card font-medium',
                )}
              >
                {slotLabel(o)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <ConfirmButton
              busy={resolve.isPending}
              disabled={changing && picked === a.startsAt}
              onClick={() =>
                resolve.mutate(
                  { id: draft.id, action: 'confirm', startsAt: picked },
                  { onSuccess: () => setChanging(false) },
                )
              }
            >
              {changing ? 'Cambiar a esta hora' : 'Pedir esta cita'}
            </ConfirmButton>
            {changing ? (
              <button
                type="button"
                onClick={() => setChanging(false)}
                className="text-body min-h-11 px-3 text-sm font-semibold"
              >
                Dejarla como estaba
              </button>
            ) : (
              <DiscardButton busy={resolve.isPending} id={draft.id} />
            )}
          </div>
        </>
      ) : draft.status === 'DISCARDED' || !a.status ? (
        <Resolved done={false}>Descartada</Resolved>
      ) : (
        <>
          {a.startsAt && (
            <div className="text-[15px] font-bold">{slotLabel(a.startsAt)}</div>
          )}
          <Resolved done={a.status === 'REQUESTED' || a.status === 'CONFIRMED'}>
            {a.status === 'REQUESTED'
              ? `Cita pedida. ${a.placeName} la confirma y te avisamos.`
              : a.status === 'CONFIRMED'
                ? 'Cita confirmada'
                : a.status === 'DECLINED'
                  ? `${a.placeName} no puede a esa hora. Pide otros huecos.`
                  : 'Cita cancelada'}
          </Resolved>
          <div className="flex flex-wrap gap-4 text-sm font-semibold">
            {a.status === 'REQUESTED' && a.options.length > 1 && (
              <button
                type="button"
                onClick={() => setChanging(true)}
                className="text-primary min-h-11"
              >
                Cambiar la hora
              </button>
            )}
            <Link
              to="/citas"
              className="text-primary inline-flex min-h-11 items-center"
            >
              Ver las citas
            </Link>
          </div>
        </>
      )}
    </Card>
  );
}
