import { ArrowRight, Download } from 'lucide-react';
import { useState } from 'react';
import { useOutletContext, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { WeddingDetail } from '../api';
import { selectClass } from '../catering/dialogs';
import { useCatererWedding } from '../caterer/api';
import { Avatar, EmptyState, PageTitle, Panel, Pill } from '../components/kit';
import { initials, TONE_CLASSES } from '../format';
import { WeddingShell } from '../guests/WeddingShell';
import type { BodasOutletContext } from '../layout/BodasLayout';
import {
  ROLE_META,
  SECTION_LABEL,
  useExportHistory,
  useHistory,
  useHistorySummary,
  type ChangeRole,
  type ChangeSection,
  type HistoryChange,
} from './api';

/** Quién ha cambiado qué en la boda, con el valor de antes y el de después. */
export function HistoryPage() {
  const { ctx, view } = useOutletContext<BodasOutletContext>();
  const blocked = view === 'PLANNER' && !ctx.permissions.specials.history;
  return (
    <WeddingShell section="Historial">
      {(w) =>
        blocked ? (
          <Panel>
            <EmptyState title="Tu rol no permite ver el historial">
              Pídeselo a quien lleva los permisos de tu equipo.
            </EmptyState>
          </Panel>
        ) : (
          <HistoryView w={w} />
        )
      }
    </WeddingShell>
  );
}

/** Para el catering: los cambios de lo que ya le han entregado. */
export function CatererHistoryPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { data, isLoading, isError, refetch } = useCatererWedding(id);
  if (isLoading) return <Skeleton className="h-96 w-full rounded-[18px]" />;
  if (isError || !data)
    return (
      <Panel>
        <EmptyState
          title="No encontramos esta boda"
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              Reintentar
            </Button>
          }
        />
      </Panel>
    );
  const { wedding } = data;
  return (
    <>
      <PageTitle
        title="Historial"
        subtitle="Los cambios de cada cosa, desde que te la entregaron."
        crumbs={[
          { label: 'Panel', to: '/catering' },
          { label: wedding.title, to: `/catering/bodas/${wedding.id}` },
          { label: 'Historial' },
        ]}
      />
      <HistoryView w={wedding} />
    </>
  );
}

const ROLE_ORDER: ChangeRole[] = [
  'COUPLE',
  'PLANNER',
  'VENUE',
  'CATERING',
  'GUEST',
];

function HistoryView({ w }: { w: Pick<WeddingDetail, 'id' | 'title'> }) {
  const [role, setRole] = useState<ChangeRole | undefined>();
  const [section, setSection] = useState<ChangeSection | undefined>();
  const summary = useHistorySummary(w.id);
  const list = useHistory(w.id, { role, section });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const filtered = !!role || !!section;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-label="Cambios" className="flex min-w-0 flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Quién"
            className="flex flex-wrap gap-1.5"
          >
            <Chip on={!role} onClick={() => setRole(undefined)}>
              Todos
            </Chip>
            {ROLE_ORDER.filter((r) => summary.data?.roles.includes(r)).map(
              (r) => (
                <Chip key={r} on={role === r} onClick={() => setRole(r)}>
                  {ROLE_META[r].label}
                </Chip>
              ),
            )}
          </div>
          <label className="text-body flex items-center gap-2 text-[13px]">
            Sección
            <select
              className={cn(selectClass, 'h-10 w-auto text-sm')}
              value={section ?? ''}
              onChange={(e) =>
                setSection((e.target.value || undefined) as ChangeSection)
              }
            >
              <option value="">Todas</option>
              {summary.data?.sections.map((s) => (
                <option key={s} value={s}>
                  {SECTION_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {list.isLoading ? (
          <Skeleton className="h-96 w-full rounded-[18px]" />
        ) : list.isError ? (
          <Panel>
            <EmptyState
              title="No se ha podido cargar el historial"
              action={
                <Button variant="outline" onClick={() => void list.refetch()}>
                  Reintentar
                </Button>
              }
            />
          </Panel>
        ) : items.length === 0 ? (
          <Panel>
            <EmptyState
              title={filtered ? 'Nada con este filtro' : 'Sin cambios todavía'}
            >
              {!filtered &&
                'Lo que se cambie a partir de ahora en la boda irá saliendo aquí.'}
            </EmptyState>
          </Panel>
        ) : (
          byDay(items).map(([day, changes]) => (
            <div key={day} className="flex flex-col gap-2">
              <h2 className="text-muted-foreground mt-1.5 text-[13px] font-bold tracking-[0.06em] uppercase">
                {day}
              </h2>
              <ul className="bg-card divide-border divide-y rounded-2xl border px-4.5 py-1">
                {changes.map((c) => (
                  <Change key={c.id} c={c} />
                ))}
              </ul>
            </div>
          ))
        )}
        {list.hasNextPage && (
          <Button
            variant="outline"
            className="self-center"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            {list.isFetchingNextPage ? 'Cargando…' : 'Ver más antiguos'}
          </Button>
        )}
      </section>

      <Aside w={w} summary={summary.data} />
    </div>
  );
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'min-h-10 rounded-full border px-3.5 text-[13px]',
        on
          ? 'bg-foreground text-background border-foreground font-bold'
          : 'bg-card text-body font-medium',
      )}
    >
      {children}
    </button>
  );
}

function Change({ c }: { c: HistoryChange }) {
  const role = ROLE_META[c.role];
  return (
    <li className="flex items-start gap-3 py-3.5">
      <time
        dateTime={c.createdAt}
        className="w-11 flex-none pt-0.5 text-[13px] font-bold tabular-nums"
      >
        {new Date(c.createdAt).toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
        })}
      </time>
      <Avatar
        text={initials(c.actorName)}
        className={cn('hidden sm:inline-flex', TONE_CLASSES[role.tone])}
      />
      <div className="min-w-0 flex-1 text-sm leading-normal break-words">
        <strong className="font-bold">{c.actorName}</strong>{' '}
        <Pill tone={role.tone} className="px-2 py-0.5 text-[12px]">
          {c.role === 'GUEST' ? 'Invitado' : role.label}
        </Pill>{' '}
        {c.action}
        {(c.before || c.after) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
            {c.before && (
              <span className="bg-secondary text-muted-foreground rounded-lg px-2.5 py-1 line-through">
                <span className="sr-only">Antes: </span>
                {c.before}
              </span>
            )}
            {c.before && c.after && (
              <ArrowRight
                aria-hidden="true"
                className="text-muted-foreground size-4 flex-none"
              />
            )}
            {c.after && (
              <span className="bg-success-soft text-success rounded-lg px-2.5 py-1 font-semibold">
                <span className="sr-only">Después: </span>
                {c.after}
              </span>
            )}
          </div>
        )}
        <div className="text-muted-foreground mt-1.5 text-xs">
          {SECTION_LABEL[c.section]}
        </div>
      </div>
    </li>
  );
}

function Aside({
  w,
  summary,
}: {
  w: Pick<WeddingDetail, 'id' | 'title'>;
  summary: ReturnType<typeof useHistorySummary>['data'];
}) {
  const download = useExportHistory(w.id, `Historial - ${w.title}.csv`);
  const t = summary?.totals;
  const tiles: [number | undefined, string][] = [
    [t?.changes, t?.changes === 1 ? 'cambio' : 'cambios'],
    [t?.deliveries, t?.deliveries === 1 ? 'entrega' : 'entregas'],
    [
      t?.downloads,
      t?.downloads === 1 ? 'descarga de datos' : 'descargas de datos',
    ],
    [t?.people, t?.people === 1 ? 'persona' : 'personas'],
  ];
  return (
    <aside className="flex min-w-0 flex-col gap-3.5">
      <Panel title="Qué se guarda" className="gap-2 p-5">
        <p className="text-body text-sm leading-relaxed">
          Cada cambio en los datos de la boda, invitados, menús, alergias,
          mesas, entregas, plazos y accesos: quién, cuándo, con qué perfil, y el
          valor de antes y de después.
        </p>
        <p className="text-body text-sm leading-relaxed">
          La finca y el catering solo ven los cambios de lo que reciben. Los
          importes, los teléfonos y los emails no se copian aquí.
        </p>
      </Panel>
      <Panel title="Últimos 30 días" className="p-5">
        <div className="grid grid-cols-2 gap-2.5">
          {tiles.map(([n, label], i) => (
            <div key={i} className="bg-background rounded-xl p-3">
              <div className="text-[22px] font-extrabold">{n ?? '–'}</div>
              <div className="text-muted-foreground text-xs">{label}</div>
            </div>
          ))}
        </div>
        <Button
          variant="outline"
          className="h-11 w-full"
          disabled={download.isPending}
          onClick={() => download.mutate()}
        >
          <Download />{' '}
          {download.isPending ? 'Preparando…' : 'Descargar historial (CSV)'}
        </Button>
      </Panel>
    </aside>
  );
}

function byDay(items: HistoryChange[]): [string, HistoryChange[]][] {
  const days = new Map<string, HistoryChange[]>();
  for (const c of items) {
    const label = dayLabel(new Date(c.createdAt));
    days.set(label, [...(days.get(label) ?? []), c]);
  }
  return [...days];
}

/** "Hoy, 10 de diciembre", "Martes, 9 de diciembre" (con año si no es este). */
function dayLabel(d: Date): string {
  const now = new Date();
  const text = d.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const first =
    d.toDateString() === now.toDateString()
      ? 'Hoy'
      : d.toDateString() === yesterday.toDateString()
        ? 'Ayer'
        : d.toLocaleDateString('es-ES', { weekday: 'long' });
  return `${first}, ${text}`;
}
