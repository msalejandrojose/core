import { CalendarHeart, LayoutGrid, Sparkles, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { useWeddings, type WeddingListItem } from '../api';
import {
  Avatar,
  EmptyState,
  PageTitle,
  Panel,
  Pill,
  Stat,
  StatusPill,
} from '../components/kit';
import {
  daysUntil,
  formatDay,
  formatDayLong,
  initials,
  personName,
} from '../format';
import { AppointmentsSummary } from '../appointments/AppointmentsPage';
import { AgentButtons } from '../assistant/AgentButton';
import { DeliveriesOverviewPanel } from '../deliveries/OverviewPanel';
import { VenueTasksPanel } from '../planning/VenueTasksPanel';
import { StepsGuide } from '../onboarding/StepsGuide';
import type { BodasOutletContext } from '../layout/BodasLayout';

/** Inicio del portal de la finca: próximas bodas y pre-reservas. Sin importes. */
export function VenuePanelPage() {
  const { ctx } = useOutletContext<BodasOutletContext>();
  const navigate = useNavigate();
  const today = new Date().toISOString().slice(0, 10);
  const venueId = ctx.venues.length === 1 ? ctx.venues[0].id : undefined;
  const { data, isLoading } = useWeddings({
    page: 1,
    limit: 50,
    venueId,
    from: today,
    status: ['INQUIRY', 'BOOKED'],
  });
  // Quien además es de la organización ve más bodas: aquí, solo las de su finca.
  const mine = new Set(ctx.venues.map((v) => v.id));
  const rows = (data?.data ?? []).filter(
    (w) => w.venue && mine.has(w.venue.id),
  );
  const planner = ctx.profiles.includes('PLANNER');
  const allWeddings =
    planner && venueId ? `/fincas/${venueId}?tab=bodas` : '/bodas';
  const booked = rows.filter((w) => w.status === 'BOOKED');
  const holds = rows.filter((w) => w.status === 'INQUIRY');
  const next = booked[0] ?? null;
  const nextDays = daysUntil(next?.date);
  const in90 = booked.filter((w) => {
    const d = daysUntil(w.date);
    return d !== null && d <= 90;
  }).length;

  return (
    <>
      <PageTitle
        title={`Hola, ${ctx.user.firstName ?? personName(ctx.user)}`}
        subtitle={ctx.venues.map((v) => v.name).join(' · ')}
        actions={<AgentButtons audience="VENUE" placement="panel" />}
      />

      <StepsGuide view="VENUE" />

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Siguiente boda"
          value={next ? (nextDays === 0 ? 'Hoy' : `${nextDays} días`) : '—'}
          hint={
            next
              ? `${next.title} · ${formatDay(next.date)}`
              : 'Sin bodas confirmadas'
          }
        />
        <Stat
          label="Bodas en 90 días"
          value={isLoading ? '…' : in90}
          hint={`${booked.length} confirmadas en total`}
        />
        <Stat
          label="Pre-reservas"
          value={isLoading ? '…' : holds.length}
          hint="Fechas bloqueadas sin confirmar"
        />
      </div>

      <DeliveriesOverviewPanel />

      <VenueTasksPanel />

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <Panel title="Próximas bodas" padded={false}>
          {isLoading ? (
            <div className="px-6 pb-6">
              <Skeleton className="h-28 w-full" />
            </div>
          ) : booked.length === 0 ? (
            <EmptyState title="No hay bodas confirmadas próximamente" />
          ) : (
            <ul className="divide-y border-t">
              {booked.slice(0, 8).map((w) => (
                <WeddingRow
                  key={w.id}
                  w={w}
                  onOpen={() => navigate(`/bodas/${w.id}`)}
                />
              ))}
            </ul>
          )}
          <div className="border-t px-6 py-3 text-sm">
            <Link
              to={allWeddings}
              className="text-primary font-semibold hover:underline"
            >
              Ver todas las bodas
            </Link>
          </div>
        </Panel>

        <div className="flex flex-col gap-5">
          <AppointmentsSummary />
          <Panel title="Pre-reservas" padded={false}>
            {holds.length === 0 ? (
              <p className="text-muted-foreground px-6 pb-6 text-sm">
                No hay fechas bloqueadas pendientes.
              </p>
            ) : (
              <ul className="divide-y border-t">
                {holds.map((w) => (
                  <li key={w.id}>
                    <button
                      type="button"
                      onClick={() => navigate(`/bodas/${w.id}`)}
                      className="hover:bg-background flex w-full flex-col gap-0.5 px-6 py-3 text-left"
                    >
                      <span className="font-semibold">{w.title}</span>
                      <span className="text-muted-foreground text-sm">
                        {formatDayLong(w.date)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {/* Quien solo lleva fincas ya lo tiene todo en el menú. */}
          {planner && (
            <Panel title="Accesos rápidos">
              <div className="flex flex-col gap-1">
                {ctx.venues.map((v) => (
                  <Shortcut
                    key={v.id}
                    to={`/fincas/${v.id}`}
                    icon={<LayoutGrid size={18} />}
                  >
                    {ctx.venues.length === 1 ? 'Ficha y espacios' : v.name}
                  </Shortcut>
                ))}
                {ctx.venues
                  .filter((v) => v.role === 'MANAGER')
                  .map((v) => (
                    <Shortcut
                      key={`team-${v.id}`}
                      to={`/fincas/${v.id}?tab=equipo`}
                      icon={<Users size={18} />}
                    >
                      Accesos{ctx.venues.length > 1 ? ` · ${v.name}` : ''}
                    </Shortcut>
                  ))}
                <Shortcut to={allWeddings} icon={<CalendarHeart size={18} />}>
                  Todas las bodas
                </Shortcut>
                {/* En el menú, el asistente es el de la organización. */}
                <Shortcut
                  to="/asistente?vista=finca"
                  icon={<Sparkles size={18} />}
                >
                  Asistente de la finca
                </Shortcut>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

function WeddingRow({ w, onOpen }: { w: WeddingListItem; onOpen: () => void }) {
  const d = daysUntil(w.date);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="hover:bg-background flex w-full flex-wrap items-center gap-3 px-6 py-3.5 text-left"
      >
        <Avatar text={initials(w.title)} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{w.title}</div>
          <div className="text-muted-foreground text-sm">
            {formatDayLong(w.date)}
            {w.coordinator ? ` · Coordina ${personName(w.coordinator)}` : ''}
          </div>
        </div>
        <span className="text-body text-sm">
          {w.guestsTotal
            ? `${w.guestsAttending} / ${w.guestsTotal} invitados`
            : w.estimatedGuests
              ? `~${w.estimatedGuests} invitados`
              : ''}
        </span>
        {d !== null && d <= 14 ? (
          <Pill tone="amber">{d === 0 ? 'Hoy' : `En ${d} días`}</Pill>
        ) : (
          <StatusPill status={w.status} />
        )}
      </button>
    </li>
  );
}

function Shortcut({
  to,
  icon,
  children,
}: {
  to: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className="hover:bg-background text-body flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-medium"
    >
      <span className="text-primary">{icon}</span>
      {children}
    </Link>
  );
}
