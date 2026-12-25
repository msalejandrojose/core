import { Building2, Plus, Search } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Link,
  useNavigate,
  useOutletContext,
  useSearchParams,
} from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useCreateVenue, useVenues, type Venue } from '../api';
import {
  EmptyState,
  PageTitle,
  Panel,
  Pill,
  Segmented,
} from '../components/kit';
import { formatDay } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { VenueFormDialog } from './VenueFormDialog';

type Filter = 'all' | 'active' | 'inactive';

const COVERS = [
  'bg-primary-soft text-primary',
  'bg-success-soft text-success',
  'bg-info-soft text-info',
  'bg-warning-soft text-warning',
];

export function VenuesPage() {
  const { ctx } = useOutletContext<BodasOutletContext>();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('active');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [params] = useSearchParams();
  // Desde los primeros pasos se llega con el alta ya abierta.
  const [creating, setCreating] = useState(params.has('nueva'));
  const create = useCreateVenue();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const all = useVenues({ q: debounced });
  const venues = (all.data ?? []).filter((v) =>
    filter === 'all' ? true : filter === 'active' ? v.isActive : !v.isActive,
  );
  const count = (f: Filter) =>
    all.data?.filter((v) =>
      f === 'all' ? true : f === 'active' ? v.isActive : !v.isActive,
    ).length;

  return (
    <>
      <PageTitle
        title="Fincas"
        subtitle="Las fincas con las que trabajas. Cada una tiene su propio acceso para ver sus bodas."
        actions={
          ctx.canManage ? (
            <Button
              className="h-11 rounded-[10px] px-4 font-semibold"
              onClick={() => setCreating(true)}
            >
              <Plus /> Nueva finca
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Filtrar fincas"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'active', label: 'Activas', count: count('active') },
            { value: 'inactive', label: 'De baja', count: count('inactive') },
            { value: 'all', label: 'Todas', count: count('all') },
          ]}
        />
        <label className="relative w-full max-w-xs">
          <span className="sr-only">Buscar finca</span>
          <Search className="text-muted-foreground absolute top-1/2 left-3.5 size-4 -translate-y-1/2" />
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre o localidad"
            className="bg-card h-11 rounded-[10px] pl-10"
          />
        </label>
      </div>

      {all.isLoading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-[18px]" />
          ))}
        </div>
      ) : venues.length === 0 ? (
        <Panel>
          <EmptyState
            title={
              debounced
                ? 'No hay fincas con esa búsqueda'
                : 'Todavía no hay fincas aquí'
            }
            action={
              ctx.canManage && !debounced ? (
                <Button variant="outline" onClick={() => setCreating(true)}>
                  Dar de alta una finca
                </Button>
              ) : undefined
            }
          >
            {!debounced &&
              'Da de alta las fincas con las que trabajas para poder asignarles bodas.'}
          </EmptyState>
        </Panel>
      ) : (
        <section
          aria-label="Listado de fincas"
          className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4"
        >
          {venues.map((v, i) => (
            <VenueCard key={v.id} venue={v} cover={COVERS[i % COVERS.length]} />
          ))}
        </section>
      )}

      <VenueFormDialog
        open={creating}
        onOpenChange={setCreating}
        isPending={create.isPending}
        canEditCommission={ctx.permissions.specials.commission}
        onSave={(body) =>
          create.mutate(body, {
            onSuccess: (v) => {
              setCreating(false);
              if (v) navigate(`/fincas/${v.id}`);
            },
          })
        }
      />
    </>
  );
}

function VenueCard({ venue: v, cover }: { venue: Venue; cover: string }) {
  const status = !v.isActive
    ? { label: 'De baja', tone: 'neutral' as const }
    : v.membersCount === 0
      ? { label: 'Sin acceso aún', tone: 'amber' as const }
      : { label: 'Activa', tone: 'green' as const };
  return (
    <article className="bg-card flex flex-col overflow-hidden rounded-[18px] border">
      <div className={cn('flex h-24 items-center justify-center', cover)}>
        <Building2 size={40} strokeWidth={1.4} />
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-extrabold tracking-[-0.02em]">
              {v.name}
            </h2>
            <div className="text-muted-foreground text-sm">
              {v.city ?? 'Sin localidad'}
            </div>
          </div>
          <Pill tone={status.tone}>{status.label}</Pill>
        </div>
        <div className="grid grid-cols-3 gap-2 text-sm">
          <Metric label="Aforo" value={v.maxCapacity ?? '—'} />
          <Metric label="Próximas" value={v.upcomingWeddings} />
          <Metric
            label="Siguiente"
            value={v.nextWeddingDate ? formatDay(v.nextWeddingDate) : '—'}
          />
        </div>
        <div className="mt-auto flex items-center justify-between gap-3 border-t pt-3.5 text-sm">
          <span className="text-muted-foreground truncate">
            {v.contactName ?? `${v.spacesCount} espacios`}
          </span>
          <Link
            to={`/fincas/${v.id}`}
            className="text-primary font-semibold whitespace-nowrap hover:underline"
          >
            Ver ficha
          </Link>
        </div>
      </div>
    </article>
  );
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-muted-foreground text-xs font-semibold">{label}</div>
      <div className="truncate font-bold">{value}</div>
    </div>
  );
}
