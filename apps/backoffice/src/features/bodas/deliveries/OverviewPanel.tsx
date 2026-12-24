import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { EmptyState, Panel, Pill } from '../components/kit';
import { daysUntil, formatDay } from '../format';
import {
  byPriority,
  alertPill,
  KIND_LABEL,
  statusMeta,
  useDeliveriesOverview,
  type DeliverySummary,
} from './api';

/** Panel de la finca: qué han entregado, qué falta y qué ha cambiado. */
export function DeliveriesOverviewPanel() {
  const { data, isLoading, isError, refetch } = useDeliveriesOverview('VENUE');
  return (
    <Panel title="Entregas de los novios" padded={false}>
      {isLoading ? (
        <div className="px-6 pb-6">
          <Skeleton className="h-28 w-full" />
        </div>
      ) : isError ? (
        <EmptyState
          title="No se han podido cargar"
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : !data?.length ? (
        <EmptyState title="No hay bodas en los próximos cuatro meses" />
      ) : (
        <ul className="divide-y border-t">
          {data.map(({ wedding, items }) => (
            <li key={wedding.id}>
              <Link
                to={`/bodas/${wedding.id}/entregas`}
                className="hover:bg-background flex flex-col gap-3 px-6 py-4 md:flex-row md:items-center"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{wedding.title}</span>
                  <span className="text-muted-foreground block text-sm">
                    {formatDay(wedding.date)} · {inDays(wedding.date)}
                  </span>
                </span>
                <span className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                  {byPriority(items).map((i) => (
                    <Cell key={i.kind} i={i} />
                  ))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Lo que pide atención en una boda, en una línea para la lista. */
export function DeliveriesFlag({ items }: { items?: DeliverySummary[] }) {
  if (!items) return null;
  const late = items.filter((i) => i.status === 'LATE').length;
  const changes = items.reduce((n, i) => n + i.changes, 0);
  const allergies = items.some((i) => i.kind === 'ALLERGIES' && i.changes);
  const parts = [
    late && `${late} ${late === 1 ? 'entrega' : 'entregas'} fuera de plazo`,
    changes &&
      `${changes} ${changes === 1 ? 'cambio' : 'cambios'} sin ver por la finca${allergies ? ' (alergias)' : ''}`,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <span className="text-destructive block text-xs font-semibold">
      {parts.join(' · ')}
    </span>
  );
}

function inDays(date: string | null): string {
  const n = daysUntil(date);
  if (n === null) return 'sin fecha';
  if (n === 0) return 'hoy';
  return n === 1 ? 'mañana' : `en ${n} días`;
}

function Cell({ i }: { i: DeliverySummary }) {
  const meta = statusMeta(i);
  return (
    <span className="flex min-w-24 flex-col items-start gap-1">
      <span className="text-muted-foreground text-xs font-semibold">
        {KIND_LABEL[i.kind]}
      </span>
      <Pill tone={meta.tone} className={cn(meta.alert && alertPill)}>
        {meta.label}
      </Pill>
    </span>
  );
}
