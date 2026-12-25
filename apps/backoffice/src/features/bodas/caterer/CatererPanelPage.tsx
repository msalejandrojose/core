import { FileSpreadsheet, MessageCircle } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { AppointmentsSummary } from '../appointments/AppointmentsPage';
import { AgentButtons } from '../assistant/AgentButton';
import { EmptyState, PageTitle, Panel, Stat } from '../components/kit';
import { byPriority, KIND_LABEL } from '../deliveries/api';
import { daysUntil, formatDay, personName } from '../format';
import { StepsGuide } from '../onboarding/StepsGuide';
import type { SharedOutletContext } from '../layout/BodasLayout';
import {
  sectionMeta,
  sectionOf,
  useCatererExcel,
  useCatererWeddings,
  type CatererOverview,
  type CatererSection,
} from './api';

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

const sum = (list: CatererOverview[], f: (w: CatererOverview) => number) =>
  list.reduce((n, w) => n + f(w), 0);

/** Inicio del catering: qué le han entregado, qué ha cambiado y las próximas bodas. */
export function CatererPanelPage() {
  const { ctx } = useOutletContext<SharedOutletContext>();
  const { data, isLoading, isError, refetch } = useCatererWeddings();
  const list = data ?? [];
  const week = list.filter((w) => {
    const d = daysUntil(w.wedding.date);
    return d !== null && d >= 0 && d < 7;
  });
  const count = (status: CatererSection['status']) =>
    sum(list, (w) => w.sections.filter((s) => s.status === status).length);
  const allergyChanges = sum(
    list,
    (w) => sectionOf(w, 'ALLERGIES').changes.length,
  );
  const shared = list.filter((w) => w.dietGuests !== null);
  const value = (n: number) => (isLoading || isError ? '…' : n);

  return (
    <>
      <PageTitle
        title={`Hola, ${ctx.user.firstName ?? personName(ctx.user)}`}
        subtitle={[
          ctx.caterers.map((c) => c.name).join(' · '),
          data && plural(list.length, 'boda próxima', 'bodas próximas'),
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={<AgentButtons audience="CATERER" placement="panel" />}
      />

      <StepsGuide view="CATERER" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Comensales en 7 días"
          value={value(
            sum(week, (w) => w.headcount.attending + w.headcount.pending),
          )}
          hint={
            week.length
              ? `${plural(week.length, 'boda', 'bodas')} · ${sum(week, (w) => w.headcount.pending)} sin responder`
              : 'Sin bodas esta semana'
          }
        />
        <Stat
          label="Entregas nuevas"
          value={value(count('NEW'))}
          hint="Sin marcar como vistas"
        />
        <Stat
          label="Cambios tras entregar"
          value={value(count('CHANGED'))}
          hint={
            allergyChanges
              ? `${plural(allergyChanges, 'es', 'son')} de alergias`
              : 'Ninguno de alergias'
          }
        />
        <Stat
          label="Alergias graves"
          value={value(sum(shared, (w) => w.severeGuests ?? 0))}
          hint={
            shared.length
              ? `${plural(
                  sum(shared, (w) => w.dietGuests ?? 0),
                  'persona',
                  'personas',
                )} con alergia o dieta en ${plural(shared.length, 'boda', 'bodas')}`
              : 'Aún sin alergias entregadas'
          }
        />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[2fr_1fr]">
        <Panel title="Próximas bodas" padded={false}>
          {isLoading ? (
            <div className="px-6 pb-6">
              <Skeleton className="h-40 w-full" />
            </div>
          ) : isError ? (
            <EmptyState
              title="No se han podido cargar tus bodas"
              action={
                <Button variant="outline" onClick={() => void refetch()}>
                  Reintentar
                </Button>
              }
            />
          ) : !list.length ? (
            <EmptyState title="Todavía no tienes bodas">
              Aparecerán aquí cuando la organización te asigne una y esté
              confirmada.
            </EmptyState>
          ) : (
            <ul className="divide-y border-t">
              {list.map((w) => (
                <WeddingRow key={w.wedding.id} w={w} />
              ))}
            </ul>
          )}
        </Panel>

        <div className="flex flex-col gap-5">
          <ToReview list={list} ready={!!data} />
          <AppointmentsSummary />
          <Panel title="Qué ves tú">
            <p className="text-body text-sm leading-relaxed">
              De las bodas que llevas, cuántos comensales hay y los horarios del
              día. Los menús, las alergias y las mesas salen cuando los novios
              los entregan. No ves presupuestos, pagos ni los teléfonos o emails
              de los invitados. Cada boda deja de salir una semana después de
              celebrarse.
            </p>
          </Panel>
        </div>
      </div>
    </>
  );
}

function WeddingRow({ w }: { w: CatererOverview }) {
  const { wedding, headcount } = w;
  const excel = useCatererExcel(wedding.id);
  const delivered = w.sections.filter((s) => s.status !== 'DRAFT').length;
  const allergies = sectionOf(w, 'ALLERGIES');
  return (
    <li className="hover:bg-background relative flex flex-col gap-3 px-6 py-4 md:flex-row md:items-center">
      <div className="min-w-0 flex-1">
        {/* El enlace cubre la fila; el botón del Excel queda por encima. */}
        <Link
          to={`/catering/bodas/${wedding.id}`}
          className="font-semibold after:absolute after:inset-0"
        >
          {wedding.title}
        </Link>
        <div className="text-muted-foreground text-sm">
          {[formatDay(wedding.date), wedding.venueName]
            .filter(Boolean)
            .join(' · ')}
        </div>
      </div>
      <div className="md:w-28">
        <div className="font-bold tabular-nums">
          {headcount.attending + headcount.pending}{' '}
          <span className="text-muted-foreground text-xs font-medium">
            comensales
          </span>
        </div>
        {headcount.pending > 0 && (
          <div className="text-muted-foreground text-xs">
            {headcount.pending} sin responder
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1.5 md:w-28">
        <ul className="flex gap-1.5">
          {byPriority(w.sections).map((s) => {
            const text = `${KIND_LABEL[s.kind]}: ${sectionMeta(s).label.toLowerCase()}`;
            return (
              <li
                key={s.kind}
                title={text}
                className={cn(
                  'relative z-10 size-3 rounded-full',
                  DOT[s.status],
                )}
              >
                <span className="sr-only">{text}</span>
              </li>
            );
          })}
        </ul>
        <span className="text-muted-foreground text-xs">
          {delivered} de {w.sections.length} entregadas
        </span>
      </div>
      <div className="md:w-44 md:text-right">
        {allergies.status === 'DRAFT' ? (
          <span className="text-muted-foreground text-xs">
            Excel: cuando entreguen las alergias
          </span>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="relative z-10"
            disabled={excel.isPending}
            aria-label={`Descargar el Excel de cocina de ${wedding.title}`}
            onClick={() => excel.mutate()}
          >
            <FileSpreadsheet /> Excel de cocina
          </Button>
        )}
      </div>
    </li>
  );
}

const DOT: Record<CatererSection['status'], string> = {
  DRAFT: 'bg-[#D9D3CC] dark:bg-border',
  NEW: 'bg-info',
  CHANGED: 'bg-warning',
  SEEN: 'bg-success',
};

/** Las alergias que aún no ha visto y las que han cambiado: lo primero del día. */
function ToReview({
  list,
  ready,
}: {
  list: CatererOverview[];
  ready: boolean;
}) {
  const pending = list.filter((w) =>
    ['NEW', 'CHANGED'].includes(sectionOf(w, 'ALLERGIES').status),
  );
  return (
    <Panel title="Para revisar en cocina">
      {!pending.length ? (
        <p className="text-muted-foreground text-sm">
          {ready ? 'Nada pendiente: has visto todas las alergias.' : '…'}
        </p>
      ) : (
        <ul className="flex flex-col gap-3 text-sm">
          {pending.map((w) => {
            const { status, changes } = sectionOf(w, 'ALLERGIES');
            return (
              <li key={w.wedding.id}>
                <Link
                  to={`/catering/bodas/${w.wedding.id}`}
                  className={cn(
                    'block rounded-xl px-4 py-3 hover:underline',
                    status === 'CHANGED' ? 'bg-warning-soft' : 'bg-secondary',
                  )}
                >
                  <span className="block font-bold">{w.wedding.title}</span>
                  {status === 'NEW' ? (
                    <span>
                      Alergias entregadas:{' '}
                      {plural(w.dietGuests ?? 0, 'persona', 'personas')}
                      {!!w.severeGuests && (
                        <strong className="text-destructive">
                          , {plural(w.severeGuests, 'grave', 'graves')}
                        </strong>
                      )}
                    </span>
                  ) : (
                    <>
                      {changes.slice(0, 3).map((c) => (
                        <span key={c.guestId} className="block">
                          {c.label}: <strong>{c.after}</strong>
                        </span>
                      ))}
                      {changes.length > 3 && (
                        <span className="block">
                          y {changes.length - 3} más
                        </span>
                      )}
                    </>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Button asChild variant="outline">
        <Link to="/mensajes?nueva=1&vista=catering">
          <MessageCircle /> Escribir a la organización
        </Link>
      </Button>
    </Panel>
  );
}
