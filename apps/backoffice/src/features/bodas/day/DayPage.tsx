import {
  Check,
  ChevronDown,
  CloudOff,
  Copy,
  Link2,
  MapPin,
  MessageCircle,
  Phone,
  Play,
  RefreshCw,
  Timer,
  Undo2,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import type { WeddingDetail } from '../api';
import { EmptyState, Panel, Pill } from '../components/kit';
import { formatDateTime } from '../format';
import { WeddingShell } from '../guests/WeddingShell';
import type { BodasOutletContext } from '../layout/BodasLayout';
import {
  duration,
  relative,
  time,
  type Day,
  type DayAction,
  type DayEvent,
  type DayItem,
  type DaySupplier,
} from './model';
import { useDay } from './use-day';

const DELAYS = [5, 10, 15, 30, -5];
/** Botones para usar de pie, con prisa y con una mano. */
const big = 'h-12 min-w-12 rounded-xl px-5 text-base font-bold';

type Act = (type: DayAction['type'], itemId: string, minutes?: number) => void;

export function DayPage() {
  return (
    <WeddingShell section="En directo">{(w) => <Live w={w} />}</WeddingShell>
  );
}

function Live({ w }: { w: WeddingDetail }) {
  const { ctx } = useOutletContext<BodasOutletContext>();
  const d = useDay(w.id, ctx.user.id);
  const { day, items, now, act } = d;

  if (!day)
    return d.error || d.offline ? (
      <Panel>
        <EmptyState
          title={d.error ?? 'Sin conexión'}
          action={
            <Button variant="outline" onClick={() => void d.retry()}>
              <RefreshCw /> Reintentar
            </Button>
          }
        >
          {d.queued > 0 &&
            `${changes(d.queued)} en este dispositivo. Se enviarán al volver la conexión.`}
        </EmptyState>
      </Panel>
    ) : (
      <Skeleton className="h-96 w-full rounded-[18px]" />
    );

  const live = items.filter((i) => i.state === 'LIVE');
  const todo = items.filter((i) => i.state === 'PENDING' || i.state === 'LATE');
  const done = items.filter((i) => i.state === 'DONE');
  const late = todo.filter((i) => i.state === 'LATE');
  const canRun = day.canRun && day.open;

  return (
    <div className="flex flex-col gap-5">
      <Connection offline={d.offline} queued={d.queued} />
      {!day.open && items.length > 0 && (
        <Panel>
          <p className="text-body text-sm">
            {day.opensAt && Date.parse(day.opensAt) > now
              ? `Podrás marcar lo que va pasando desde el ${formatDateTime(day.opensAt)}. Mientras, prepara los enlaces de los proveedores.`
              : 'La boda ya ha pasado: aquí queda cómo fue el día.'}
          </p>
        </Panel>
      )}
      {items.length === 0 ? (
        <Panel>
          <EmptyState
            title="Aún no hay cronograma"
            action={
              <Button asChild variant="outline">
                <Link to={`/bodas/${w.id}/cronograma`}>Ir al cronograma</Link>
              </Button>
            }
          >
            Añade los momentos del día y aquí podrás seguirlos en directo.
          </EmptyState>
        </Panel>
      ) : (
        <>
          <p aria-live="polite" className="sr-only">
            {summary(live, late, todo)}
          </p>
          {day.open && live.length > 0 && (
            <Group title="Ahora">
              {live.map((i) => (
                <Moment key={i.id} i={i} now={now} act={act} canRun={canRun} />
              ))}
            </Group>
          )}
          {todo.length > 0 && (
            <Group title={day.open ? 'Lo siguiente' : 'Programa'}>
              {todo.map((i, k) => (
                <Moment
                  key={i.id}
                  i={i}
                  now={now}
                  act={act}
                  canRun={canRun}
                  canDelay={canRun && day.canDelay}
                  next={day.open && k === 0}
                />
              ))}
            </Group>
          )}
          {done.length > 0 && (
            <details className="group" open={!day.open || undefined}>
              <summary className="text-muted-foreground flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-bold">
                Hecho ({done.length})
                <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
              </summary>
              <ol className="flex flex-col gap-3">
                {done.map((i) => (
                  <Moment key={i.id} i={i} now={now} act={act} canRun={canRun} />
                ))}
              </ol>
            </details>
          )}
        </>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Suppliers w={w} day={day} onChange={d.receive} />
        {day.events.length > 0 && <Log events={day.events} />}
      </div>
    </div>
  );
}

const changes = (n: number) =>
  n === 1 ? 'Hay 1 cambio guardado' : `Hay ${n} cambios guardados`;

function summary(live: DayItem[], late: DayItem[], todo: DayItem[]): string {
  return [
    live.length && `Ahora: ${live.map((i) => i.title).join(', ')}.`,
    late.length && `Va tarde: ${late.map((i) => i.title).join(', ')}.`,
    todo[0] && `Siguiente: ${todo[0].title}, ${time(todo[0].expectedStartsAt)}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

function Connection({ offline, queued }: { offline: boolean; queued: number }) {
  return (
    <div role="status">
      {(offline || queued > 0) && (
        <div
          className={cn(
            'flex items-center gap-3 rounded-[14px] px-4 py-3 text-sm font-semibold',
            offline
              ? 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100'
              : 'bg-secondary',
          )}
        >
          {offline ? (
            <CloudOff className="size-5 flex-none" />
          ) : (
            <RefreshCw className="size-5 flex-none motion-safe:animate-spin" />
          )}
          {!offline
            ? 'Guardando…'
            : queued > 0
              ? `Sin conexión. ${changes(queued)} en este dispositivo: se enviarán solos. No cierres esta página.`
              : 'Sin conexión. Puedes seguir marcando: se guarda aquí y se envía al volver.'}
        </div>
      )}
    </div>
  );
}

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold tracking-[-0.01em]">{title}</h2>
      <ol className="flex flex-col gap-3">{children}</ol>
    </section>
  );
}

function Moment({
  i,
  now,
  act,
  canRun,
  canDelay = false,
  next = false,
}: {
  i: DayItem;
  now: number;
  act: Act;
  canRun: boolean;
  canDelay?: boolean;
  next?: boolean;
}) {
  const [moving, setMoving] = useState(false);
  const late = i.state === 'LATE';
  const live = i.state === 'LIVE';
  const done = i.state === 'DONE';
  const moved = !i.startedAt && i.delayMin !== 0;
  const over =
    live && i.expectedEndsAt && now > Date.parse(i.expectedEndsAt)
      ? Math.round((now - Date.parse(i.expectedEndsAt)) / 60_000)
      : 0;

  return (
    <li
      className={cn(
        'bg-card flex flex-col gap-3 rounded-[18px] border p-4 sm:p-5',
        live && 'border-primary bg-primary-soft/50 border-2',
        late && next && 'border-2 border-amber-500',
      )}
    >
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="w-20 flex-none">
          <div className="text-2xl leading-tight font-extrabold tabular-nums">
            {time(i.expectedStartsAt)}
          </div>
          {moved && (
            <div className="text-muted-foreground text-sm tabular-nums">
              <span className="sr-only">Antes a las </span>
              <s>{time(i.startsAt)}</s>
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg leading-snug font-bold break-words">
              {i.title}
            </h3>
            {late && <Pill tone="amber">Va tarde</Pill>}
            {moved && (
              <Pill tone={i.delayMin > 0 ? 'amber' : 'green'}>
                {i.delayMin > 0 ? '+' : '−'}
                {duration(Math.abs(i.delayMin))}
              </Pill>
            )}
          </div>
          <div className="text-body text-sm">
            {done
              ? `Terminó a las ${time(i.finishedAt!)}`
              : live
                ? i.expectedEndsAt
                  ? over > 0
                    ? `Debería haber acabado hace ${duration(over)}`
                    : `Acaba a las ${time(i.expectedEndsAt)}, ${relative(i.expectedEndsAt, now)}`
                  : `Empezó ${relative(i.startedAt!, now)}`
                : `${Date.parse(i.expectedStartsAt) < now - 30_000 ? 'Debía empezar' : 'Empieza'} ${relative(i.expectedStartsAt, now)}`}
          </div>
          {(i.space || i.location || i.supplier) && (
            <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 text-sm">
              {(i.space || i.location) && (
                <span className="flex items-center gap-1">
                  <MapPin className="size-3.5" />
                  {i.space?.name ?? i.location}
                </span>
              )}
              {i.supplier && <span>{i.supplier.name}</span>}
            </div>
          )}
          {i.description && !done && (
            <p className="text-body mt-1 text-sm break-words">
              {i.description}
            </p>
          )}
        </div>
      </div>

      {canRun && (
        <div className="flex flex-wrap gap-2">
          {live && (
            <Button className={big} onClick={() => act('FINISH', i.id)}>
              <Check /> Terminar
            </Button>
          )}
          {!live && !done && (
            <Button
              className={big}
              variant={next ? 'default' : 'outline'}
              onClick={() => act('START', i.id)}
              aria-label={`Empezar ${i.title}`}
            >
              <Play /> Empezar
            </Button>
          )}
          {canDelay && (
            <Button
              className={big}
              variant="outline"
              aria-expanded={moving}
              aria-label={`Mover la hora de ${i.title}`}
              onClick={() => setMoving(!moving)}
            >
              <Timer /> Mover hora
            </Button>
          )}
          {(live || done) && (
            <Button
              className={big}
              variant="ghost"
              aria-label={`Deshacer: ${i.title}`}
              onClick={() => act('REOPEN', i.id)}
            >
              <Undo2 /> Deshacer
            </Button>
          )}
        </div>
      )}
      {moving && canDelay && (
        <div className="bg-secondary/60 flex flex-col gap-2 rounded-xl p-3">
          <p className="text-sm">
            Se mueven <strong>{i.title}</strong> y todo lo que viene después.
          </p>
          <div className="flex flex-wrap gap-2">
            {DELAYS.map((m) => (
              <Button
                key={m}
                variant="outline"
                className={cn(big, 'bg-card')}
                aria-label={
                  m > 0 ? `Retrasar ${m} minutos` : `Adelantar ${-m} minutos`
                }
                onClick={() => act('DELAY', i.id, m)}
              >
                {m > 0 ? `+${m}` : `−${-m}`} min
              </Button>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}

function Suppliers({
  w,
  day,
  onChange,
}: {
  w: WeddingDetail;
  day: Day;
  onChange: (d: Day) => void;
}) {
  const [creating, setCreating] = useState<string | null>(null);
  if (!day.suppliers.length)
    return day.canShare ? (
      <Panel title="Proveedores">
        <p className="text-muted-foreground text-sm">
          Asigna un proveedor a cada momento en el{' '}
          <Link
            to={`/bodas/${w.id}/cronograma`}
            className="text-primary underline"
          >
            cronograma
          </Link>{' '}
          y podrás darle un enlace con sus horas al día, sin que tenga cuenta.
        </p>
      </Panel>
    ) : null;

  async function create(s: DaySupplier) {
    setCreating(s.id);
    try {
      const { data, error } = await apiClient.POST(
        '/weddings/{id}/day/suppliers/{supplierId}/link',
        { params: { path: { id: w.id, supplierId: s.id } } },
      );
      if (data) onChange(data);
      else toast.error(getApiErrorMessage(error, 'No se pudo crear el enlace'));
    } catch {
      toast.error('Sin conexión: no se pudo crear el enlace');
    } finally {
      setCreating(null);
    }
  }

  return (
    <Panel title="Proveedores">
      <ul className="flex flex-col">
        {day.suppliers.map((s) => (
          <li
            key={s.id}
            className="dark:border-border flex flex-col gap-2 border-t border-[#F1EEEA] py-3 first:border-t-0 first:pt-0"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 font-bold break-words">
                {s.name}
              </span>
              {s.arrivedAt ? (
                <Pill tone="green">Llegó a las {time(s.arrivedAt)}</Pill>
              ) : (
                <Pill>Sin llegar</Pill>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {s.phone && (
                <Button asChild variant="outline" className="h-11">
                  <a href={`tel:${s.phone.replace(/[^\d+]/g, '')}`}>
                    <Phone /> Llamar
                  </a>
                </Button>
              )}
              {day.canShare && !s.url && (
                <Button
                  variant="outline"
                  className="h-11"
                  disabled={creating === s.id}
                  onClick={() => void create(s)}
                >
                  <Link2 /> Crear enlace
                </Button>
              )}
              {s.url && (
                <>
                  <Button asChild variant="outline" className="h-11">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(shareText(w, s))}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle /> WhatsApp
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    className="h-11"
                    onClick={() =>
                      void navigator.clipboard.writeText(s.url!).then(
                        () => toast.success('Enlace copiado'),
                        () => toast.error('No se pudo copiar'),
                      )
                    }
                  >
                    <Copy /> Copiar enlace
                  </Button>
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" className="h-11">
                        <RefreshCw /> Cambiar enlace
                      </Button>
                    }
                    title={`¿Cambiar el enlace de ${s.name}?`}
                    description="El enlace actual dejará de funcionar y tendrás que enviarle el nuevo."
                    destructiveLabel="Cambiar enlace"
                    isPending={creating === s.id}
                    onConfirm={() => void create(s)}
                  />
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const shareText = (w: WeddingDetail, s: DaySupplier) =>
  `Hola, ${s.name}. Aquí tienes tus horas para la boda de ${w.title}, siempre al día. Avísanos desde ahí cuando llegues: ${s.url}`;

function Log({ events }: { events: DayEvent[] }) {
  return (
    <Panel title="Últimos cambios">
      <ul className="flex flex-col gap-2 text-sm">
        {events.map((e) => (
          <li key={e.id} className="flex gap-3">
            <span className="text-muted-foreground w-12 flex-none tabular-nums">
              {time(e.at)}
            </span>
            <span className="min-w-0 break-words">
              {eventText(e)}
              {e.by && <span className="text-muted-foreground"> · {e.by}</span>}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function eventText(e: DayEvent): string {
  switch (e.type) {
    case 'START':
      return `Empezó ${e.label}`;
    case 'FINISH':
      return `Terminó ${e.label}`;
    case 'REOPEN':
      return `Se deshizo ${e.label}`;
    case 'SUPPLIER_ARRIVED':
      return `Llegó ${e.label}`;
    case 'DELAY': {
      const m = e.minutes ?? 0;
      return `${m > 0 ? 'Retraso' : 'Adelanto'} de ${duration(Math.abs(m))} desde ${e.label}`;
    }
  }
}
