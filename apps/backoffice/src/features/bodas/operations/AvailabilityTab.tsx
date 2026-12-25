import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { fieldClass, Panel, Pill, Segmented } from '../components/kit';
import { formatDay, formatDayLong } from '../format';
import { Field } from '../pages/NewWeddingPage';
import {
  DAY_STATUS,
  useSetDay,
  useVenueCalendar,
  type CalendarDay,
  type SetDay,
} from './api';

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** Disponibilidad de la finca: tres meses, con pre-reservas y bloqueos. */
export function AvailabilityTab({ venueId }: { venueId: string }) {
  const [start, setStart] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const months = [0, 1, 2].map(
    (i) => new Date(start.getFullYear(), start.getMonth() + i, 1),
  );
  const from = ymd(months[0]);
  const to = ymd(new Date(start.getFullYear(), start.getMonth() + 3, 0));
  const { data, isLoading } = useVenueCalendar(venueId, from, to);
  const [open, setOpen] = useState<string | null>(null);
  const byDay = new Map((data?.days ?? []).map((d) => [d.date, d]));
  const shift = (n: number) =>
    setStart(new Date(start.getFullYear(), start.getMonth() + n, 1));
  const today = ymd(new Date());
  const days = data?.days ?? [];
  const count = (s: CalendarDay['status']) =>
    days.filter((d) => d.status === s).length;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="Meses anteriores"
          onClick={() => shift(-3)}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Meses siguientes"
          onClick={() => shift(3)}
        >
          <ChevronRight />
        </Button>
        <span className="text-sm font-semibold">
          {count('BOOKED')} bodas · {count('HOLD')} pre-reservas ·{' '}
          {count('BLOCKED')} bloqueados
        </span>
        <span className="text-muted-foreground ml-auto flex flex-wrap gap-2 text-xs">
          {Object.values(DAY_STATUS).map((s) => (
            <span key={s.label} className="flex items-center gap-1.5">
              <span className={cn('size-3 rounded', s.cell)} /> {s.label}
            </span>
          ))}
        </span>
      </div>
      {isLoading ? (
        <Skeleton className="h-80 w-full rounded-[18px]" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {months.map((m) => (
            <Panel
              key={m.toISOString()}
              title={m.toLocaleDateString('es-ES', {
                month: 'long',
                year: 'numeric',
              })}
            >
              <Month month={m} byDay={byDay} today={today} onPick={setOpen} />
            </Panel>
          ))}
        </div>
      )}
      {data?.canEdit === false && (
        <p className="text-muted-foreground text-sm">
          Solo el gerente de la finca puede cambiar la disponibilidad.
        </p>
      )}
      {open && (
        <DayDialog
          venueId={venueId}
          date={open}
          day={byDay.get(open) ?? null}
          canEdit={data?.canEdit ?? false}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

function Month({
  month,
  byDay,
  today,
  onPick,
}: {
  month: Date;
  byDay: Map<string, CalendarDay>;
  today: string;
  onPick: (d: string) => void;
}) {
  const first = new Date(month);
  first.setDate(1 - ((month.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(first);
    d.setDate(first.getDate() + i);
    return d;
  });
  return (
    <div className="grid grid-cols-7 gap-1 text-center text-sm">
      {WEEKDAYS.map((d) => (
        <span key={d} className="text-muted-foreground py-1 text-xs font-bold">
          {d}
        </span>
      ))}
      {cells.map((d) => {
        const key = ymd(d);
        if (d.getMonth() !== month.getMonth()) return <span key={key} />;
        const s = byDay.get(key);
        const weekend = d.getDay() === 0 || d.getDay() === 6;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onPick(key)}
            title={
              s
                ? `${DAY_STATUS[s.status].label}${s.weddings[0] ? `: ${s.weddings[0].title}` : ''}`
                : 'Libre'
            }
            className={cn(
              'hover:ring-primary/40 aspect-square rounded-lg font-semibold hover:ring-2',
              s ? DAY_STATUS[s.status].cell : weekend ? 'bg-secondary/40' : '',
              key === today && 'ring-foreground ring-2',
              key < today && 'opacity-50',
            )}
          >
            {d.getDate()}
          </button>
        );
      })}
    </div>
  );
}

function DayDialog({
  venueId,
  date,
  day,
  canEdit,
  onClose,
}: {
  venueId: string;
  date: string;
  day: CalendarDay | null;
  canEdit: boolean;
  onClose: () => void;
}) {
  const set = useSetDay(venueId);
  const fromWedding = day?.manual?.fromWedding ?? false;
  const offerId = day?.manual?.offerId ?? null;
  const confirmed = day?.weddings.some((w) => w.status !== 'INQUIRY') ?? false;
  const [f, setF] = useState<{
    status: SetDay['status'];
    holdUntil: string;
    notes: string;
  }>({
    status:
      day?.manual?.status === 'HOLD'
        ? 'HOLD'
        : day?.manual?.status === 'BLOCKED'
          ? 'BLOCKED'
          : 'AVAILABLE',
    holdUntil: day?.manual?.holdUntil ?? '',
    notes: day?.manual?.notes ?? '',
  });
  const editable = canEdit && !fromWedding && !confirmed && !offerId;
  const [tomorrow] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return ymd(d);
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    set.mutate(
      {
        date,
        body: {
          status: f.status,
          holdUntil: f.status === 'HOLD' ? f.holdUntil || null : null,
          notes: f.status === 'AVAILABLE' ? null : f.notes.trim() || null,
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{formatDayLong(date)}</DialogTitle>
            <DialogDescription>
              {day ? DAY_STATUS[day.status].label : 'Libre'}
              {day?.manual?.holdUntil &&
                ` hasta el ${formatDay(day.manual.holdUntil)}`}
            </DialogDescription>
          </DialogHeader>
          {day?.weddings.length ? (
            <ul className="flex flex-col gap-1.5">
              {day.weddings.map((w) => (
                <li key={w.id} className="flex items-center gap-2">
                  <Link
                    className="text-primary font-semibold"
                    to={`/bodas/${w.id}`}
                  >
                    {w.title}
                  </Link>
                  <Pill tone={w.status === 'INQUIRY' ? 'amber' : 'plum'}>
                    {w.status === 'INQUIRY' ? 'Solicitud' : 'Confirmada'}
                  </Pill>
                </li>
              ))}
            </ul>
          ) : null}
          {day?.manual?.notes && !editable && (
            <p className="text-sm">{day.manual.notes}</p>
          )}
          {offerId && !fromWedding && (
            <p className="text-muted-foreground text-sm">
              Esta fecha es de un presupuesto.{' '}
              {canEdit && (
                <Link
                  className="text-primary font-semibold"
                  to={`/presupuestos/${offerId}`}
                >
                  Abrirlo
                </Link>
              )}
            </p>
          )}
          {fromWedding && (
            <p className="text-muted-foreground text-sm">
              Esta fecha la retiene una boda; se cambia desde su ficha.
            </p>
          )}
          {editable && (
            <>
              <Segmented<SetDay['status']>
                label="Estado del día"
                value={f.status}
                onChange={(status) => setF({ ...f, status })}
                options={[
                  { value: 'AVAILABLE', label: 'Libre' },
                  { value: 'HOLD', label: 'Pre-reserva' },
                  { value: 'BLOCKED', label: 'Bloqueado' },
                ]}
              />
              {f.status === 'HOLD' && (
                <Field label="Caduca el (opcional)">
                  <Input
                    type="date"
                    min={tomorrow}
                    className={fieldClass}
                    value={f.holdUntil}
                    onChange={(e) => setF({ ...f, holdUntil: e.target.value })}
                  />
                </Field>
              )}
              {f.status !== 'AVAILABLE' && (
                <Field label="Nota">
                  <Input
                    className={fieldClass}
                    placeholder={
                      f.status === 'HOLD'
                        ? 'Visita de Ana y Pablo'
                        : 'Mantenimiento del jardín'
                    }
                    value={f.notes}
                    onChange={(e) => setF({ ...f, notes: e.target.value })}
                  />
                </Field>
              )}
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {editable ? 'Cancelar' : 'Cerrar'}
            </Button>
            {editable && (
              <Button type="submit" disabled={set.isPending}>
                {set.isPending ? 'Guardando…' : 'Guardar'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
