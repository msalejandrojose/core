import {
  CalendarHeart,
  Check,
  Clock,
  FileText,
  Lock,
  Gift,
  ListChecks,
  MailOpen,
  MapPin,
  MessageCircle,
  Music,
  TriangleAlert,
  Wallet,
  MessagesSquare,
  type LucideIcon,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { selectClass } from '../catering/dialogs';
import {
  EmptyState,
  PageTitle,
  Panel,
  Pill,
  Segmented,
} from '../components/kit';
import { TONE_CLASSES, type Tone } from '../format';
import { Field } from '../pages/NewWeddingPage';
import {
  useNoticePreferences,
  useNotices,
  useReadNotice,
  useSaveNoticePreferences,
  useUnreadNotices,
  type Notice,
  type NoticePreferences,
  type NoticeTopic,
} from './api';

const TOPIC: Record<
  NoticeTopic,
  { icon: LucideIcon; tone: Tone; label: string; when: string; hint?: string }
> = {
  DELIVERED: {
    icon: Check,
    tone: 'green',
    label: 'Entregas',
    when: 'Se entrega una sección',
    hint: 'Invitados, menús, alergias, mesas',
  },
  CHANGED: {
    icon: TriangleAlert,
    tone: 'amber',
    label: 'Entregas',
    when: 'Algo cambia después de entregarlo',
  },
  DEADLINE: {
    icon: Clock,
    tone: 'plum',
    label: 'Plazos',
    when: 'Se acerca un plazo',
    hint: 'Solo si la sección no está entregada',
  },
  MESSAGE: {
    icon: MessageCircle,
    tone: 'blue',
    label: 'Mensajes',
    when: 'Mensaje nuevo',
  },
  APPOINTMENT: {
    icon: CalendarHeart,
    tone: 'plum',
    label: 'Citas',
    when: 'Se pide, confirma o cambia una cita',
    hint: 'Pruebas de menú y visitas',
  },
  VENUE_NOTE: {
    icon: MapPin,
    tone: 'blue',
    label: 'Finca',
    when: 'Aviso de la finca',
  },
  PAYMENT: {
    icon: Wallet,
    tone: 'neutral',
    label: 'Pagos',
    when: 'Pago vencido',
    hint: 'Solo organización',
  },
  RSVP: {
    icon: MailOpen,
    tone: 'green',
    label: 'Respuestas',
    when: 'Un invitado responde',
  },
  // Solo les llega a los novios, en su app.
  GIFT: {
    icon: Gift,
    tone: 'plum',
    label: 'Regalos',
    when: 'Un invitado hace un regalo',
  },
  // También es solo para los novios.
  MUSIC: {
    icon: Music,
    tone: 'plum',
    label: 'Música',
    when: 'Faltan canciones por elegir',
  },
  OFFER: {
    icon: FileText,
    tone: 'blue',
    label: 'Presupuestos',
    when: 'Una pareja contesta o firma un presupuesto',
  },
  INSTAGRAM: {
    icon: MessagesSquare,
    tone: 'amber',
    label: 'Instagram',
    when: 'Alguien espera tu respuesta en Instagram',
    hint: 'Solo administración',
  },
  // Solo les llega a los novios, en su app.
  TASK: {
    icon: ListChecks,
    tone: 'plum',
    label: 'Tareas',
    when: 'Le pasan una tarea a uno de los dos',
  },
};

/** Lo que ha pasado en todas sus bodas y cómo quiere enterarse cada persona. */
export function NoticesPage() {
  return (
    <>
      <PageTitle
        title="Avisos"
        subtitle="Lo importante de todas tus bodas, y cómo quieres enterarte."
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Inbox />
        <Preferences />
      </div>
    </>
  );
}

function Inbox() {
  const [tab, setTab] = useState<'unread' | 'all'>('unread');
  const list = useNotices(tab === 'unread');
  const unread = useUnreadNotices().data?.count ?? 0;
  const read = useReadNotice();
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <section
      aria-label="Bandeja de avisos"
      className="bg-card min-w-0 overflow-hidden rounded-[18px] border"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b px-4.5 py-3.5">
        <Segmented
          label="Filtro"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'unread', label: 'Sin leer', count: unread },
            { value: 'all', label: 'Todos' },
          ]}
        />
        {unread > 0 && (
          <Button
            variant="ghost"
            className="text-primary font-semibold"
            disabled={read.isPending}
            onClick={() => read.mutate(undefined)}
          >
            Marcar todos como leídos
          </Button>
        )}
      </div>
      {list.isLoading ? (
        <Skeleton className="m-4 h-64 rounded-xl" />
      ) : list.isError ? (
        <EmptyState
          title="No se han podido cargar los avisos"
          action={
            <Button variant="outline" onClick={() => void list.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={
            tab === 'unread'
              ? 'No tienes avisos sin leer'
              : 'Aún no tienes avisos'
          }
        >
          Aquí saldrá lo que pase en tus bodas: entregas, cambios, plazos y
          mensajes.
        </EmptyState>
      ) : (
        <ul className="divide-border divide-y">
          {items.map((n) => (
            <li key={n.id}>
              <Row n={n} onRead={() => !n.read && read.mutate(n.id)} />
            </li>
          ))}
        </ul>
      )}
      {list.hasNextPage && (
        <div className="flex justify-center border-t p-3">
          <Button
            variant="outline"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            {list.isFetchingNextPage ? 'Cargando…' : 'Ver más antiguos'}
          </Button>
        </div>
      )}
    </section>
  );
}

function Row({ n, onRead }: { n: Notice; onRead: () => void }) {
  const topic = TOPIC[n.topic];
  const Icon = topic.icon;
  // Quien además es uno de los novios de otra boda tiene avisos que solo se
  // abren en la app.
  const here = !n.path.startsWith('/tabs/');
  const className = cn(
    'flex w-full items-start gap-3.5 px-4.5 py-4 text-left',
    here && 'hover:bg-secondary/50',
    !n.read && 'bg-primary-soft/30',
  );
  const content = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-[38px] flex-none items-center justify-center rounded-xl',
          TONE_CLASSES[topic.tone],
        )}
      >
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1 break-words">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-bold">{n.title}</span>
          {n.important && (
            <Pill tone="amber" className="px-2 py-0.5 text-[12px]">
              Importante
            </Pill>
          )}
        </span>
        <span className="text-body mt-0.5 block text-sm">{n.body}</span>
        <span className="text-muted-foreground mt-1 block text-xs">
          {when(n.happenedAt)} · {topic.label}
        </span>
      </span>
      {!n.read && (
        <span className="bg-primary mt-1.5 size-2.5 flex-none rounded-full">
          <span className="sr-only">Sin leer</span>
        </span>
      )}
    </>
  );
  return here ? (
    <Link to={n.path} onClick={onRead} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onRead} className={className}>
      {content}
    </button>
  );
}

function Preferences() {
  const { data, isLoading } = useNoticePreferences();
  if (isLoading) return <Skeleton className="h-96 w-full rounded-[18px]" />;
  if (!data) return null;
  return <PreferencesForm key={JSON.stringify(data)} initial={data} />;
}

function PreferencesForm({ initial }: { initial: NoticePreferences }) {
  const [p, setP] = useState(initial);
  const save = useSaveNoticePreferences();
  const dirty = JSON.stringify(p) !== JSON.stringify(initial);
  const deadlines = p.topics.some((t) => t.topic === 'DEADLINE');

  function toggle(topic: NoticeTopic, channel: 'inApp' | 'email') {
    setP({
      ...p,
      topics: p.topics.map((t) =>
        t.topic === topic ? { ...t, [channel]: !t[channel] } : t,
      ),
    });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(p);
  }

  return (
    <Panel title="Preferencias de avisos">
      <p className="text-muted-foreground -mt-2 text-[13px]">
        Son solo tuyas: cada persona del equipo, de la finca o del catering y
        los novios elige las suyas.
      </p>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <table className="w-full overflow-hidden rounded-xl border text-sm">
          <thead className="bg-background text-muted-foreground text-xs">
            <tr>
              <th scope="col" className="px-3 py-2.5 text-left font-semibold">
                Cuando…
              </th>
              <th scope="col" className="w-20 px-1 py-2.5 font-semibold">
                En la app
              </th>
              <th scope="col" className="w-20 px-1 py-2.5 font-semibold">
                Email
              </th>
            </tr>
          </thead>
          <tbody>
            {p.topics.map((t) => (
              <tr key={t.topic} className="border-t">
                <th scope="row" className="px-3 py-2.5 text-left font-semibold">
                  {TOPIC[t.topic].when}
                  {TOPIC[t.topic].hint && (
                    <span className="text-muted-foreground block text-xs font-normal">
                      {TOPIC[t.topic].hint}
                    </span>
                  )}
                </th>
                {(['inApp', 'email'] as const).map((channel) => (
                  <td key={channel} className="text-center">
                    <label className="inline-flex size-11 cursor-pointer items-center justify-center">
                      <input
                        type="checkbox"
                        aria-label={`${TOPIC[t.topic].when}, ${channel === 'inApp' ? 'en la app' : 'por email'}`}
                        className="accent-primary size-5"
                        checked={t[channel]}
                        onChange={() => toggle(t.topic, channel)}
                      />
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid gap-3 sm:grid-cols-2">
          {deadlines && (
            <Field label="Recordar plazos">
              <select
                className={selectClass}
                value={p.deadlineLead}
                onChange={(e) =>
                  setP({
                    ...p,
                    deadlineLead: e.target
                      .value as NoticePreferences['deadlineLead'],
                  })
                }
              >
                <option value="SEVEN_AND_TWO">7 y 2 días antes</option>
                <option value="TWO">Solo 2 días antes</option>
                <option value="SAME_DAY">El mismo día</option>
              </select>
            </Field>
          )}
          <Field label="Emails">
            <select
              className={selectClass}
              value={p.emailMode}
              onChange={(e) =>
                setP({
                  ...p,
                  emailMode: e.target.value as NoticePreferences['emailMode'],
                })
              }
            >
              <option value="NOW">Al momento</option>
              <option value="DAILY">Resumen diario, 8:00</option>
            </select>
          </Field>
        </div>
        <div className="bg-background text-body flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13px]">
          <Lock
            aria-hidden="true"
            className="text-success mt-0.5 size-4 flex-none"
          />
          Por privacidad, el email solo dice que hay algo nuevo y en qué boda.
          El detalle se ve al entrar.
        </div>
        <Button
          type="submit"
          className="h-11"
          disabled={!dirty || save.isPending}
        >
          {save.isPending ? 'Guardando…' : 'Guardar preferencias'}
        </Button>
      </form>
    </Panel>
  );
}

/** "Hoy, 08:00", "Ayer, 17:22", "7 dic" */
function when(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const time = d.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
  if (d.toDateString() === now.toDateString()) return `Hoy, ${time}`;
  if (d.toDateString() === yesterday.toDateString()) return `Ayer, ${time}`;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}
