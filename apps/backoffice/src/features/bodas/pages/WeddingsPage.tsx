import { Plus, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Link,
  Navigate,
  useNavigate,
  useOutletContext,
} from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useWeddingStatusCounts,
  useWeddings,
  type WeddingListItem,
  type WeddingStatus,
} from '../api';
import {
  Avatar,
  EmptyState,
  PageTitle,
  Panel,
  Progress,
  Segmented,
  StatusPill,
} from '../components/kit';
import { useDeliveriesOverview } from '../deliveries/api';
import { DeliveriesFlag } from '../deliveries/OverviewPanel';
import {
  daysUntil,
  formatDay,
  formatEuros,
  initials,
  personName,
} from '../format';
import type {
  BodasOutletContext,
  SharedOutletContext,
} from '../layout/BodasLayout';
import { HOME } from '../layout/views';
import { StepsGuide } from '../onboarding/StepsGuide';

type Filter = 'active' | 'INQUIRY' | 'BOOKED' | 'past' | 'CANCELLED' | 'all';

const FILTERS: Record<Filter, { label: string; status?: WeddingStatus[] }> = {
  active: { label: 'En curso', status: ['INQUIRY', 'BOOKED'] },
  INQUIRY: { label: 'Solicitudes', status: ['INQUIRY'] },
  BOOKED: { label: 'Confirmadas', status: ['BOOKED'] },
  past: { label: 'Celebradas', status: ['CELEBRATED', 'CLOSED'] },
  CANCELLED: { label: 'Canceladas', status: ['CANCELLED'] },
  all: { label: 'Todas' },
};

/** "/" del backoffice de bodas: cada perfil a su pantalla de inicio. */
export function BodasHome() {
  const { view } = useOutletContext<SharedOutletContext>();
  return <Navigate to={HOME[view]} replace />;
}

/** A partir de aquí, una boda sin confirmar pide una decisión. */
const UNCONFIRMED_DAYS = 30;

/** Lo que se está quedando atrás en una boda en curso, en una línea. */
function WeddingFlag({ w }: { w: WeddingListItem }) {
  if (w.status !== 'INQUIRY' && w.status !== 'BOOKED') return null;
  const left = daysUntil(w.date);
  const parts = [
    left !== null && left < 0
      ? w.status === 'BOOKED'
        ? 'Ya ha pasado: márcala como celebrada'
        : 'La fecha ha pasado y sigue en Solicitud'
      : left !== null &&
        w.status === 'INQUIRY' &&
        left <= UNCONFIRMED_DAYS &&
        `${left === 0 ? 'Es hoy' : left === 1 ? 'Es mañana' : `Es en ${left} días`} y sigue en Solicitud`,
    w.tasksLate > 0 &&
      `${w.tasksLate} ${w.tasksLate === 1 ? 'tarea con retraso' : 'tareas con retraso'}`,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <span className="text-destructive block text-xs font-semibold">
      {parts.join(' · ')}
    </span>
  );
}

export function WeddingsPage() {
  const { ctx, view } = useOutletContext<BodasOutletContext>();
  const isPlanner = view === 'PLANNER';
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('active');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(q.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const deliveries = useDeliveriesOverview(
    isPlanner ? 'PLANNER' : 'VENUE',
    !isPlanner || ctx.permissions.areas.guests !== 'NONE',
  );
  const counts = useWeddingStatusCounts();
  const list = useWeddings({
    page,
    status: FILTERS[filter].status,
    q: debounced,
  });

  const options = useMemo(() => {
    const c = counts.data;
    const sum = (s?: WeddingStatus[]) =>
      c
        ? (s ?? (Object.keys(c) as WeddingStatus[])).reduce(
            (n, k) => n + c[k],
            0,
          )
        : undefined;
    return (Object.keys(FILTERS) as Filter[]).map((k) => ({
      value: k,
      label: FILTERS[k].label,
      count: sum(FILTERS[k].status),
    }));
  }, [counts.data]);

  const active = counts.data ? counts.data.INQUIRY + counts.data.BOOKED : null;
  const rows = list.data?.data ?? [];
  const meta = list.data?.meta;

  return (
    <>
      <PageTitle
        title="Bodas"
        subtitle={
          active === null
            ? ' '
            : isPlanner
              ? `${active} en curso`
              : `${active} en curso en ${ctx.venues.length === 1 ? ctx.venues[0].name : 'tus fincas'}`
        }
        actions={
          isPlanner && ctx.canManage ? (
            <Button asChild className="h-11 rounded-[10px] px-4 font-semibold">
              <Link to="/bodas/nueva">
                <Plus /> Nueva boda
              </Link>
            </Button>
          ) : undefined
        }
      />

      {isPlanner && <StepsGuide view="PLANNER" />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Filtrar por estado"
          value={filter}
          onChange={(f) => {
            setFilter(f);
            setPage(1);
          }}
          options={options}
        />
        <label className="relative w-full sm:max-w-xs">
          <span className="sr-only">Buscar pareja</span>
          <Search className="text-muted-foreground absolute top-1/2 left-3.5 size-4 -translate-y-1/2" />
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar pareja o finca"
            className="bg-card h-11 rounded-[10px] pl-10"
          />
        </label>
      </div>

      <Panel padded={false} className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm md:min-w-[860px]">
            <thead>
              <tr className="text-muted-foreground border-b text-left text-xs font-semibold max-md:[&>th:not(:first-child)]:hidden">
                <th className="px-6 py-3.5">Pareja</th>
                <th className="px-3 py-3.5">Fecha</th>
                <th className="px-3 py-3.5">Finca</th>
                <th className="px-3 py-3.5">Invitados</th>
                {isPlanner && <th className="px-3 py-3.5">Presupuesto</th>}
                <th className="px-3 py-3.5">Preparación</th>
                <th className="px-3 py-3.5">Coordina</th>
                <th className="px-6 py-3.5">Estado</th>
              </tr>
            </thead>
            <tbody>
              {list.isLoading &&
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td colSpan={isPlanner ? 8 : 7} className="px-6 py-4">
                      <Skeleton className="h-6 w-full" />
                    </td>
                  </tr>
                ))}
              {rows.map((w) => {
                const prog = w.tasksTotal
                  ? Math.round((w.tasksDone / w.tasksTotal) * 100)
                  : null;
                return (
                  <tr
                    key={w.id}
                    onClick={() => navigate(`/bodas/${w.id}`)}
                    className="hover:bg-background cursor-pointer border-b transition-colors last:border-0 max-md:[&>td:not(:first-child)]:hidden"
                  >
                    <td className="px-6 py-3">
                      <Link
                        to={`/bodas/${w.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-3 font-semibold"
                      >
                        <Avatar text={initials(w.title)} />
                        <span>
                          {w.title}
                          {isPlanner && <WeddingFlag w={w} />}
                          <DeliveriesFlag
                            items={
                              deliveries.data?.find(
                                (d) => d.wedding.id === w.id,
                              )?.items
                            }
                          />
                          {/* En el móvil la fila es una tarjeta con lo esencial. */}
                          <span className="text-muted-foreground mt-0.5 block text-[13px] font-normal md:hidden">
                            {[formatDay(w.date), w.venue?.name]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                          <span className="mt-1.5 block md:hidden">
                            <StatusPill status={w.status} />
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {formatDay(w.date)}
                    </td>
                    <td className="text-body px-3 py-3">
                      {w.venue ? (
                        <>
                          {w.venue.name}
                          {w.venue.city && (
                            <span className="text-muted-foreground">
                              , {w.venue.city}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-muted-foreground">Sin finca</span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {w.guestsTotal ? (
                        <>
                          <strong>{w.guestsAttending}</strong>
                          <span className="text-muted-foreground">
                            {' '}
                            / {w.guestsTotal}
                          </span>
                        </>
                      ) : w.estimatedGuests ? (
                        <span className="text-muted-foreground">
                          ~{w.estimatedGuests}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    {isPlanner && (
                      <td className="px-3 py-3 whitespace-nowrap">
                        {formatEuros(w.budgetTargetCents)}
                      </td>
                    )}
                    <td className="px-3 py-3">
                      {prog === null ? (
                        <span className="text-muted-foreground text-xs">
                          Sin tareas
                        </span>
                      ) : (
                        <Progress value={prog} />
                      )}
                    </td>
                    <td className="text-body px-3 py-3 whitespace-nowrap">
                      {w.coordinator ? personName(w.coordinator) : '—'}
                    </td>
                    <td className="px-6 py-3">
                      <StatusPill status={w.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!list.isLoading && rows.length === 0 && (
          <EmptyState
            title={
              debounced
                ? 'No hay bodas con esa búsqueda'
                : 'No hay bodas con este filtro'
            }
            action={
              isPlanner && ctx.canManage && !debounced ? (
                <Button asChild variant="outline">
                  <Link to="/bodas/nueva">Dar de alta una boda</Link>
                </Button>
              ) : undefined
            }
          />
        )}
        {meta && meta.totalPages > 1 && (
          <div className="flex items-center justify-between border-t px-6 py-3 text-sm">
            <span className="text-muted-foreground">
              Página {meta.page} de {meta.totalPages} · {meta.total} bodas
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= meta.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Siguiente
              </Button>
            </div>
          </div>
        )}
      </Panel>
    </>
  );
}
