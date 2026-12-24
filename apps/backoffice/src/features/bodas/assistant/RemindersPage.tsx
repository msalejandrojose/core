import { Bell, Loader2, Sparkles, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useOutletContext } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useWeddings } from '../api';
import {
  PageTitle,
  Panel,
  Pill,
  Segmented,
  fieldClass,
} from '../components/kit';
import type { BodasOutletContext } from '../layout/BodasLayout';
import {
  useCreateReminder,
  useDeleteReminder,
  useParseReminder,
  useReminders,
  useToggleReminder,
  type ParsedReminder,
  type Reminder,
  type ReminderGroup,
} from './api';
import { when } from './when';

type Filter = 'all' | 'me' | 'couple' | 'venue' | 'auto';
type Audience = Reminder['audience'];

const GROUPS: { id: ReminderGroup; label: string }[] = [
  { id: 'LATE', label: 'Atrasados' },
  { id: 'TODAY', label: 'Hoy' },
  { id: 'WEEK', label: 'Esta semana' },
  { id: 'LATER', label: 'Más adelante' },
  { id: 'DONE', label: 'Hechos' },
];

const TO: Record<Audience, string> = {
  ME: 'Tú',
  COUPLE: 'Novios',
  VENUE: 'Finca',
};

interface Row {
  key: string;
  title: string;
  dueAt: string;
  group: ReminderGroup;
  wedding: string | null;
  to: string;
  origin: 'MANUAL' | 'ASSISTANT' | 'AUTO';
  audience: Audience | null;
  reminder: Reminder | null;
  link: string | null;
}

/**
 * Recordatorios del organizador: escribir uno en una frase, la lista por
 * grupos (atrasados, hoy, esta semana…) y los avisos automáticos de pagos,
 * firmas y RSVP.
 */
export function RemindersPage() {
  const { view } = useOutletContext<BodasOutletContext>();
  const list = useReminders(view);
  const toggle = useToggleReminder(view);
  const del = useDeleteReminder(view);
  const [filter, setFilter] = useState<Filter>('all');

  if (view !== 'PLANNER') return <Navigate to="/finca" replace />;

  const rows: Row[] = [
    ...(list.data?.reminders ?? []).map((r) => ({
      key: r.id,
      title: r.title,
      dueAt: r.dueAt,
      group: r.group,
      wedding: r.wedding?.title ?? null,
      to:
        r.audience === 'COUPLE' && r.assignee
          ? (r.assignee.firstName ?? 'Novios')
          : r.audience === 'VENUE' && r.wedding?.venueName
            ? r.wedding.venueName
            : TO[r.audience],
      origin: r.origin,
      audience: r.audience,
      reminder: r,
      link: null as string | null,
    })),
    ...(list.data?.auto ?? []).map((a) => ({
      key: a.key,
      title: a.title,
      dueAt: a.dueAt,
      group: a.group,
      wedding: a.wedding.title,
      to: a.kind === 'RSVP' ? 'Invitados pendientes' : 'Novios',
      link: a.kind === 'DELIVERY' ? `/bodas/${a.wedding.id}/entregas` : null,
      origin: 'AUTO' as const,
      audience: null,
      reminder: null,
    })),
  ]
    .filter((r) =>
      filter === 'all'
        ? true
        : filter === 'auto'
          ? r.origin === 'AUTO'
          : filter === 'me'
            ? r.audience === 'ME'
            : filter === 'couple'
              ? r.audience === 'COUPLE'
              : r.audience === 'VENUE',
    )
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));

  return (
    <>
      <PageTitle
        title="Recordatorios"
        subtitle="Lo tuyo, lo que avisas a novios y fincas, y los avisos que salen solos."
        actions={
          <Link
            to="/asistente"
            className="bg-card flex min-h-11 items-center gap-2 rounded-[10px] border px-4 text-sm font-semibold"
          >
            <Sparkles size={16} className="text-primary" /> Pedírselo al
            asistente
          </Link>
        }
      />

      <QuickAdd />

      <div className="flex flex-col items-start gap-5 xl:flex-row">
        <section
          aria-label="Lista de recordatorios"
          className="flex w-full min-w-0 flex-1 flex-col gap-5"
        >
          <div className="max-w-full overflow-x-auto">
            <Segmented
              label="Filtrar"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'Todos' },
                { value: 'me', label: 'Míos' },
                { value: 'couple', label: 'A novios' },
                { value: 'venue', label: 'A fincas' },
                { value: 'auto', label: 'Automáticos' },
              ]}
            />
          </div>
          {list.isLoading && (
            <Loader2 className="text-muted-foreground animate-spin" />
          )}
          {!list.isLoading && rows.length === 0 && (
            <Panel>
              <div className="text-muted-foreground py-6 text-center text-sm">
                No hay recordatorios aquí. Escribe uno arriba, por ejemplo «el
                martes a las 10 llamar a la finca».
              </div>
            </Panel>
          )}
          {GROUPS.map((g) => {
            const items = rows.filter((r) => r.group === g.id);
            if (!items.length) return null;
            return (
              <Panel key={g.id} padded={false} className="gap-0 pb-2">
                <div className="flex items-center justify-between px-6 pt-5 pb-2">
                  <h2
                    className={cn(
                      'text-base font-extrabold',
                      g.id === 'LATE' && 'text-primary',
                      g.id === 'DONE' && 'text-muted-foreground',
                    )}
                  >
                    {g.label}
                  </h2>
                  <span className="text-muted-foreground text-xs font-semibold">
                    {items.length}{' '}
                    {items.length === 1 ? 'recordatorio' : 'recordatorios'}
                  </span>
                </div>
                {items.map((r) => {
                  const done = r.reminder?.done ?? false;
                  return (
                    <div
                      key={r.key}
                      className="flex items-start gap-3 border-t border-[#F1EEEA] px-6 py-3 first:border-t-0 dark:border-border"
                    >
                      {r.reminder ? (
                        <input
                          type="checkbox"
                          checked={done}
                          aria-label={`Hecho: ${r.title}`}
                          onChange={() =>
                            toggle.mutate({ id: r.reminder!.id, done: !done })
                          }
                          className="accent-primary mt-1 size-5 flex-none cursor-pointer"
                        />
                      ) : (
                        <Bell
                          size={18}
                          className="text-info mt-1 flex-none"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div
                          className={cn(
                            'text-[15px] font-semibold',
                            done && 'text-muted-foreground line-through',
                          )}
                        >
                          {r.link ? (
                            <Link to={r.link} className="hover:underline">
                              {r.title}
                            </Link>
                          ) : (
                            r.title
                          )}
                        </div>
                        <div className="text-muted-foreground mt-0.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                          <span
                            className={cn(
                              'font-bold',
                              !done && g.id === 'LATE' && 'text-primary',
                              !done && g.id === 'TODAY' && 'text-warning',
                            )}
                          >
                            {when(r.dueAt, true)}
                          </span>
                          {r.wedding && <span>{r.wedding}</span>}
                          <span>Para: {r.to}</span>
                        </div>
                      </div>
                      <Pill
                        tone={
                          r.origin === 'AUTO'
                            ? 'blue'
                            : r.origin === 'ASSISTANT'
                              ? 'plum'
                              : 'neutral'
                        }
                      >
                        {r.origin === 'AUTO'
                          ? 'Automático'
                          : r.origin === 'ASSISTANT'
                            ? 'Asistente'
                            : 'Manual'}
                      </Pill>
                      {r.reminder?.canEdit && (
                        <button
                          type="button"
                          aria-label={`Borrar ${r.title}`}
                          onClick={() => del.mutate(r.reminder!.id)}
                          className="text-muted-foreground hover:text-foreground flex size-8 flex-none items-center justify-center rounded-lg"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </Panel>
            );
          })}
        </section>

        <aside className="flex w-full flex-col gap-4 xl:sticky xl:top-[132px] xl:w-[340px]">
          <Panel title="Avisos automáticos">
            <p className="text-body text-sm">
              Salen solos de los datos de cada boda y desaparecen cuando se
              resuelven:
            </p>
            <ul className="text-body flex flex-col gap-2.5 text-sm">
              <li>
                <strong>Pagos de los novios</strong> que vencen en los próximos
                7 días o ya vencidos.
              </li>
              <li>
                <strong>Documentos por firmar</strong> hasta que los novios los
                firman.
              </li>
              <li>
                <strong>Invitados sin confirmar</strong> cuando la fecha límite
                del RSVP cae en los próximos 7 días.
              </li>
              <li>
                <strong>Entregas a la finca</strong> (invitados, menús, alergias
                y mesas) que vencen en los próximos 7 días o ya vencidas.
              </li>
            </ul>
          </Panel>
        </aside>
      </div>
    </>
  );
}

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Escribir un recordatorio en una frase, revisarlo y guardarlo. */
function QuickAdd() {
  const { view } = useOutletContext<BodasOutletContext>();
  const parse = useParseReminder(view);
  const create = useCreateReminder(view);
  const today = new Date().toISOString().slice(0, 10);
  const weddings = useWeddings({ page: 1, limit: 100, from: today });
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<
    (ParsedReminder & { local: string; weddingId: string }) | null
  >(null);
  const [audience, setAudience] = useState<Audience>('ME');

  function onParse(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    parse.mutate(text, {
      onSuccess: (p) => {
        setPreview({
          ...p,
          local: toLocalInput(p.dueAt),
          weddingId: p.wedding?.id ?? '',
        });
        setAudience('ME');
      },
    });
  }

  function save() {
    if (!preview) return;
    create.mutate(
      {
        title: preview.title,
        dueAt: new Date(preview.local).toISOString(),
        weddingId: preview.weddingId || null,
        audience,
      },
      {
        onSuccess: () => {
          setPreview(null);
          setText('');
        },
      },
    );
  }

  const needsWedding = audience !== 'ME' && !preview?.weddingId;

  return (
    <Panel>
      <form onSubmit={onParse} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="nuevo-recordatorio" className="sr-only">
          Nuevo recordatorio
        </label>
        <Input
          id="nuevo-recordatorio"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Recuérdame el martes a las 10 llamar a Javier por el plano de Carmen y Diego"
          className={cn(fieldClass, 'flex-1')}
        />
        <button
          type="submit"
          disabled={!text.trim() || parse.isPending}
          className="bg-primary flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {parse.isPending && <Loader2 size={15} className="animate-spin" />}
          Preparar
        </button>
      </form>
      {preview && (
        <div className="bg-background grid gap-4 rounded-2xl border p-4 md:grid-cols-2 xl:grid-cols-4">
          <label className="flex flex-col gap-1.5 text-xs font-bold tracking-[0.06em] uppercase">
            <span className="text-muted-foreground">Qué</span>
            <Input
              value={preview.title}
              onChange={(e) =>
                setPreview({ ...preview, title: e.target.value })
              }
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-bold tracking-[0.06em] uppercase">
            <span className="text-muted-foreground">Cuándo</span>
            <Input
              type="datetime-local"
              value={preview.local}
              onChange={(e) =>
                setPreview({ ...preview, local: e.target.value })
              }
              className={fieldClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-bold tracking-[0.06em] uppercase">
            <span className="text-muted-foreground">Boda</span>
            <select
              value={preview.weddingId}
              onChange={(e) =>
                setPreview({ ...preview, weddingId: e.target.value })
              }
              className="bg-card h-11 rounded-[10px] border px-3 text-[15px] font-normal tracking-normal normal-case"
            >
              <option value="">Ninguna</option>
              {(weddings.data?.data ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="text-muted-foreground text-xs font-bold tracking-[0.06em] uppercase">
              Para quién
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(['ME', 'COUPLE', 'VENUE'] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={audience === a}
                  onClick={() => setAudience(a)}
                  className={cn(
                    'min-h-9 rounded-full border px-3 text-[13px]',
                    audience === a
                      ? 'bg-primary border-primary font-semibold text-white'
                      : 'bg-card text-body font-medium',
                  )}
                >
                  {a === 'ME' ? 'Yo' : a === 'COUPLE' ? 'Novios' : 'Finca'}
                </button>
              ))}
            </div>
            {needsWedding && (
              <span className="text-warning text-xs">Elige la boda.</span>
            )}
          </div>
          <div className="flex gap-2 md:col-span-2 xl:col-span-4">
            <button
              type="button"
              onClick={save}
              disabled={
                create.isPending || needsWedding || !preview.title.trim()
              }
              className="bg-primary min-h-10 rounded-[10px] px-5 text-sm font-semibold text-white disabled:opacity-50"
            >
              Guardar
            </button>
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="text-body min-h-10 rounded-[10px] px-4 text-sm font-semibold"
            >
              Descartar
            </button>
          </div>
        </div>
      )}
    </Panel>
  );
}
