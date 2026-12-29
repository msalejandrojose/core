import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { PageTitle, Panel, Pill } from '../components/kit';
import {
  APPOINTMENT_LABEL,
  APPOINTMENT_STATUS,
  hourLabel,
  slotDay,
  slotLabel,
  useAppointments,
} from '../appointments/api';
import { useCalendar, PARTY_LABEL } from './api';

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** Calendario general: bodas, citas, tareas que vencen y pre-reservas de fincas. */
export function CalendarPage() {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  // Rejilla de lunes a domingo que cubre el mes entero.
  const first = new Date(month);
  first.setDate(1 - ((month.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(first);
    d.setDate(first.getDate() + i);
    return d;
  });
  const from = ymd(cells[0]);
  const to = ymd(cells[41]);
  const { data, isLoading } = useCalendar(from, to);
  // Solo las próximas y en pie: las canceladas dejan el hueco libre.
  const appointments = useAppointments();
  const visits = (appointments.data ?? []).filter(
    (a) => a.status === 'REQUESTED' || a.status === 'CONFIRMED',
  );
  const today = ymd(new Date());
  const title = month.toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  });
  const shift = (n: number) =>
    setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  const byDay = new Map<
    string,
    {
      weddings: typeof w;
      visits: typeof visits;
      tasks: typeof t;
      holds: typeof h;
    }
  >();
  const w = data?.weddings ?? [];
  const t = data?.tasks ?? [];
  const h = data?.holds ?? [];
  const slot = (d: string) => {
    if (!byDay.has(d))
      byDay.set(d, { weddings: [], visits: [], tasks: [], holds: [] });
    return byDay.get(d)!;
  };
  w.forEach((x) => slot(x.date).weddings.push(x));
  visits.forEach((x) => slot(slotDay(x.startsAt)).visits.push(x));
  t.forEach((x) => slot(x.dueDate).tasks.push(x));
  h.forEach((x) => slot(x.date).holds.push(x));

  return (
    <>
      <PageTitle
        title="Calendario"
        subtitle="Bodas, próximas citas, tareas que vencen y pre-reservas de las fincas"
        actions={
          <span className="flex flex-wrap items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              aria-label="Mes anterior"
              onClick={() => shift(-1)}
            >
              <ChevronLeft />
            </Button>
            <span className="w-40 text-center font-bold">
              {title.charAt(0).toUpperCase() + title.slice(1)}
            </span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Mes siguiente"
              onClick={() => shift(1)}
            >
              <ChevronRight />
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                setMonth(
                  new Date(new Date().getFullYear(), new Date().getMonth(), 1),
                )
              }
            >
              Hoy
            </Button>
          </span>
        }
      />
      <div className="text-muted-foreground flex flex-wrap gap-3 text-xs font-semibold">
        <span className="flex items-center gap-1.5">
          <i className="bg-primary size-2.5 rounded-full" /> Boda
        </span>
        <span className="flex items-center gap-1.5">
          <i className="bg-success size-2.5 rounded-full" /> Cita
        </span>
        <span className="flex items-center gap-1.5">
          <i className="bg-warning size-2.5 rounded-full" /> Tarea
        </span>
        <span className="flex items-center gap-1.5">
          <i className="border-info size-2.5 rounded-full border-2 border-dashed" />{' '}
          Pre-reserva o bloqueo
        </span>
      </div>
      {isLoading ? (
        <Skeleton className="h-[640px] w-full rounded-[18px]" />
      ) : (
        <Panel padded={false} className="overflow-x-auto">
          <div className="grid min-w-[760px] grid-cols-7">
            {WEEKDAYS.map((d) => (
              <div
                key={d}
                className="text-muted-foreground border-b px-3 py-2 text-xs font-bold"
              >
                {d}
              </div>
            ))}
            {cells.map((d) => {
              const key = ymd(d);
              const s = byDay.get(key);
              const out = d.getMonth() !== month.getMonth();
              const items = [
                ...(s?.weddings ?? []).map((x) => (
                  <Link
                    key={`w${x.id}`}
                    to={`/bodas/${x.id}`}
                    className="bg-primary-soft text-primary line-clamp-2 break-words rounded-md px-1.5 py-0.5 text-xs font-bold hover:underline"
                    title={x.venue?.name ?? undefined}
                  >
                    {x.title}
                  </Link>
                )),
                ...(s?.visits ?? []).map((x) => (
                  <Link
                    key={`a${x.id}`}
                    to="/citas"
                    className="bg-success-soft text-success line-clamp-2 break-words rounded-md px-1.5 py-0.5 text-xs font-semibold hover:underline"
                    title={[
                      APPOINTMENT_LABEL[x.kind],
                      x.wedding?.title,
                      x.placeName,
                      slotLabel(x.startsAt),
                      APPOINTMENT_STATUS[x.status].label,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  >
                    {hourLabel(x.startsAt)} {APPOINTMENT_LABEL[x.kind]}
                    {x.status === 'REQUESTED' && ' (por confirmar)'}
                  </Link>
                )),
                ...(s?.holds ?? []).map((x, i) => (
                  <div
                    key={`h${i}`}
                    className="border-info text-info line-clamp-2 border border-dashed break-words rounded-md px-1.5 py-0.5 text-xs font-semibold"
                    title={x.notes ?? undefined}
                  >
                    {x.status === 'HOLD' ? 'Pre-reserva' : 'Bloqueado'} ·{' '}
                    {x.venue.name}
                  </div>
                )),
                ...(s?.tasks ?? []).map((x) => (
                  <Link
                    key={`t${x.id}`}
                    to={`/bodas/${x.wedding.id}/tareas`}
                    className="text-warning flex gap-1 text-xs font-semibold hover:underline"
                    title={`${x.title} · ${x.wedding.title} · ${PARTY_LABEL[x.responsible]}`}
                  >
                    <i className="bg-warning mt-[0.4em] size-1.5 flex-none rounded-full" />
                    <span className="line-clamp-2 min-w-0 break-words">
                      {x.title}
                    </span>
                  </Link>
                )),
              ];
              return (
                <div
                  key={key}
                  className={cn(
                    'flex min-h-28 flex-col gap-1 border-r border-b p-1.5 [&:nth-child(7n)]:border-r-0',
                    out && 'bg-secondary/40',
                  )}
                >
                  <span
                    className={cn(
                      'self-start rounded-full px-1.5 text-xs font-bold',
                      key === today
                        ? 'bg-primary text-primary-foreground'
                        : out
                          ? 'text-muted-foreground'
                          : '',
                    )}
                  >
                    {d.getDate()}
                  </span>
                  {items.slice(0, 4)}
                  {items.length > 4 && (
                    <Pill className="self-start">+{items.length - 4} más</Pill>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      )}
    </>
  );
}
