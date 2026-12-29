import { useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useVenue } from '../api';
import {
  EmptyState,
  PageTitle,
  Panel,
  Pill,
  Segmented,
} from '../components/kit';
import { formatDateTime, formatDay, formatEuros } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { managesOne } from '../layout/nav';
import {
  eventLabel,
  STATE,
  useOffers,
  useOfferVenue,
  type OfferListItem,
  type OfferState,
} from './api';

const FILTERS: { label: string; states: OfferState[] | null }[] = [
  { label: 'Todos', states: null },
  { label: 'Les interesa', states: ['INTERESTED'] },
  { label: 'Aceptados', states: ['ACCEPTED'] },
  { label: 'Esperando', states: ['SENT', 'VIEWED'] },
  { label: 'Firmados', states: ['SIGNED'] },
  { label: 'No siguen', states: ['DECLINED'] },
  {
    label: 'Caducados y borradores',
    states: ['EXPIRED', 'DRAFT', 'CANCELLED'],
  },
];
const matches = (states: OfferState[] | null) => (o: OfferListItem) =>
  !states || states.includes(o.state);

/** Los presupuestos de la finca a parejas que aún no tienen boda aquí. */
export function OffersPage() {
  const { ctx, main } = useOutletContext<BodasOutletContext>();
  const { venueId, managed, canManage } = useOfferVenue(ctx);
  const [, setParams] = useSearchParams();
  const { data, isLoading, isError, refetch } = useOffers(venueId);
  const venue = useVenue(venueId || undefined).data;
  const [filter, setFilter] = useState(0);
  const rows = (data ?? []).filter(matches(FILTERS[filter].states));
  const q = `?finca=${venueId}`;

  if (!venueId)
    return (
      <Panel>
        <EmptyState title="No tienes presupuestos de finca">
          Los hace la gerencia de cada finca.
        </EmptyState>
      </Panel>
    );

  return (
    <>
      <PageTitle
        title="Presupuestos"
        subtitle={managed.length === 1 ? undefined : venue?.name}
        actions={
          canManage && (
            <>
              {!(main === 'VENUE' && managesOne(ctx)) && (
                <Button asChild variant="outline" className="h-11 rounded-xl">
                  <Link to={`/presupuestos/precios${q}`}>
                    Precios y condiciones
                  </Link>
                </Button>
              )}
              <Button asChild className="h-11 rounded-xl">
                <Link to={`/presupuestos/nuevo${q}`}>Nuevo presupuesto</Link>
              </Button>
            </>
          )
        }
      />
      {managed.length > 1 && (
        <Segmented
          label="Finca"
          value={venueId}
          onChange={(finca) => setParams({ finca }, { replace: true })}
          options={managed.map((v) => ({ value: v.id, label: v.name }))}
        />
      )}
      <div role="group" aria-label="Filtrar" className="flex flex-wrap gap-2">
        {FILTERS.map((f, i) => (
          <button
            key={f.label}
            type="button"
            aria-pressed={i === filter}
            onClick={() => setFilter(i)}
            className={cn(
              'min-h-11 rounded-full border px-4 text-sm',
              i === filter
                ? 'bg-primary-soft border-primary text-primary font-extrabold'
                : 'bg-card text-body font-semibold',
            )}
          >
            {f.label} ({(data ?? []).filter(matches(f.states)).length})
          </button>
        ))}
      </div>
      <Panel padded={false} className="overflow-hidden">
        {isLoading ? (
          <Skeleton className="m-6 h-40" />
        ) : isError ? (
          <EmptyState
            title="No hemos podido cargar los presupuestos"
            action={
              <Button variant="outline" onClick={() => void refetch()}>
                Reintentar
              </Button>
            }
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title={
              data?.length ? 'Ninguno por aquí' : 'Aún no hay presupuestos'
            }
          >
            {!data?.length &&
              (canManage
                ? 'Haz el primero en un minuto y mándalo por WhatsApp o por correo.'
                : 'Aquí salen los firmados que la finca os pasa para crear la boda.')}
          </EmptyState>
        ) : (
          <>
            <table className="hidden w-full text-left text-[15px] md:table">
              <thead className="text-muted-foreground text-[13px]">
                <tr>
                  {[
                    'Pareja',
                    'Fecha',
                    'Invitados',
                    'Total',
                    'Estado',
                    'Último movimiento',
                  ].map((h) => (
                    <th key={h} className="px-5 py-3.5 font-bold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} className="hover:bg-background border-t">
                    <td className="px-5 py-1.5">
                      <Link
                        to={`/presupuestos/${o.id}`}
                        className="inline-flex min-h-11 items-center font-bold hover:underline"
                      >
                        {o.coupleNames}
                      </Link>
                    </td>
                    <td className="px-5 whitespace-nowrap">
                      {formatDay(o.date)}
                    </td>
                    <td className="px-5">{o.guests}</td>
                    <td className="px-5 font-bold whitespace-nowrap">
                      {formatEuros(o.totalCents)}
                    </td>
                    <td className="px-5">
                      <Pill tone={STATE[o.state].tone}>
                        {STATE[o.state].label}
                      </Pill>
                    </td>
                    <td className="text-muted-foreground px-5">
                      <Last offer={o} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y md:hidden">
              {rows.map((o) => (
                <li key={o.id}>
                  <Link
                    to={`/presupuestos/${o.id}`}
                    className="flex flex-col gap-1.5 px-5 py-4"
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="font-bold">{o.coupleNames}</span>
                      <Pill tone={STATE[o.state].tone}>
                        {STATE[o.state].label}
                      </Pill>
                    </span>
                    <span className="text-body text-sm">
                      {formatDay(o.date)} · {o.guests} invitados ·{' '}
                      <b>{formatEuros(o.totalCents)}</b>
                    </span>
                    <span className="text-muted-foreground text-[13px]">
                      <Last offer={o} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </>
  );
}

function Last({ offer: o }: { offer: OfferListItem }) {
  if (o.state === 'EXPIRED') return `Caducó el ${formatDay(o.validUntil)}`;
  return o.lastEvent
    ? `${eventLabel(o.lastEvent)}, ${formatDateTime(o.lastEvent.at)}`
    : '';
}
