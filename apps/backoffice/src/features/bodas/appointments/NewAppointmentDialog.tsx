import { useState, type FormEvent, type ReactNode } from 'react';
import { useOutletContext } from 'react-router-dom';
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
import { useWeddings, type WeddingStatus } from '../api';
import { useCatererWeddings } from '../caterer/api';
import { selectClass } from '../catering/dialogs';
import { fieldClass } from '../components/kit';
import { formatDay } from '../format';
import type { SharedOutletContext } from '../layout/BodasLayout';
import { Field } from '../pages/NewWeddingPage';
import {
  APPOINTMENT_LABEL,
  slotsByDay,
  useAppointmentOptions,
  useCreateAppointment,
  type AppointmentOption,
} from './api';

const ACTIVE: WeddingStatus[] = ['INQUIRY', 'BOOKED'];

/** Poner una cita a mano: la boda, qué cita es y uno de los huecos libres. */
export function NewAppointmentDialog({ onClose }: { onClose: () => void }) {
  const { view } = useOutletContext<SharedOutletContext>();
  const caterer = view === 'CATERER';
  const [q, setQ] = useState('');
  const { data: weddings } = useWeddings(
    { page: 1, q: q.trim(), limit: 20, status: ACTIVE },
    !caterer,
  );
  const { data: catered } = useCatererWeddings(caterer);
  const [weddingId, setWeddingId] = useState('');
  const [picked, setPicked] = useState<AppointmentOption['kind']>();
  const [day, setDay] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [people, setPeople] = useState('');
  const options = useAppointmentOptions(weddingId);
  const create = useCreateAppointment();

  const list = caterer
    ? (catered ?? []).map((w) => w.wedding)
    : (weddings?.data ?? []);
  // La primera que tenga huecos, mientras no se elija otra.
  const kinds = options.data ?? [];
  const option =
    kinds.find((o) => o.kind === picked) ??
    kinds.find((o) => o.slots.length) ??
    kinds[0];
  const days = slotsByDay(option?.slots ?? []);
  const current = days.find((d) => d.day === day) ?? days[0];
  // Si alguien coge el hueco mientras tanto, deja de estar elegido.
  const slot = current?.hours.find((h) => h.at === startsAt)?.at;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!option || !slot) return;
    create.mutate(
      {
        weddingId,
        kind: option.kind,
        startsAt: slot,
        people: people ? Number(people) : null,
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Nueva cita</DialogTitle>
            <DialogDescription>
              {view === 'PLANNER'
                ? 'La confirma la finca o el catering con quien sea.'
                : 'Como la ponéis vosotros, queda confirmada y avisamos a la pareja.'}
            </DialogDescription>
          </DialogHeader>
          <Field label="Boda">
            {!caterer && (
              <Input
                className={fieldClass}
                placeholder="Buscar boda"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setWeddingId('');
                }}
              />
            )}
            <select
              required
              aria-label="Boda"
              className={selectClass}
              value={weddingId}
              onChange={(e) => setWeddingId(e.target.value)}
            >
              <option value="">Elige una boda</option>
              {list.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title}
                  {w.date ? ` · ${formatDay(w.date)}` : ''}
                </option>
              ))}
            </select>
          </Field>

          {options.isLoading && <Skeleton className="h-32 w-full" />}
          {options.isError && (
            <p role="alert" className="text-destructive text-sm">
              No se han podido cargar las horas libres. Vuelve a elegir la boda.
            </p>
          )}
          {option && (
            <>
              {kinds.length > 1 ? (
                <Choices label="Qué cita es">
                  {kinds.map((o) => (
                    <Choice
                      key={o.kind}
                      on={o === option}
                      onClick={() => setPicked(o.kind)}
                    >
                      {APPOINTMENT_LABEL[o.kind]}
                    </Choice>
                  ))}
                </Choices>
              ) : (
                <p className="text-sm font-semibold">
                  {APPOINTMENT_LABEL[option.kind]}
                </p>
              )}
              {!current ? (
                <p role="status" className="text-body text-sm">
                  {option.problem}
                  {option.placeName &&
                    (view === 'PLANNER'
                      ? ' Su horario se pone en la ficha de la finca o en Proveedores.'
                      : ' Revisad vuestro horario de citas en esta misma página.')}
                </p>
              ) : (
                <>
                  <Field label={`Día, con ${option.placeName}`}>
                    <select
                      className={selectClass}
                      value={current.day}
                      onChange={(e) => setDay(e.target.value)}
                    >
                      {days.map((d) => (
                        <option key={d.day}>{d.day}</option>
                      ))}
                    </select>
                  </Field>
                  <Choices label="Hora">
                    {current.hours.map((h) => (
                      <Choice
                        key={h.at}
                        on={h.at === slot}
                        onClick={() => setStartsAt(h.at)}
                      >
                        {h.label}
                      </Choice>
                    ))}
                  </Choices>
                  <Field label="Cuántas personas van (opcional)">
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      className={fieldClass}
                      value={people}
                      onChange={(e) => setPeople(e.target.value)}
                    />
                  </Field>
                </>
              )}
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!slot || create.isPending}>
              {create.isPending
                ? 'Guardando…'
                : view === 'PLANNER'
                  ? 'Pedir la cita'
                  : 'Poner la cita'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Choices({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      {children}
    </fieldset>
  );
}

function Choice({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'min-h-11 rounded-[10px] border px-3.5 text-sm font-semibold transition-colors',
        on
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-input bg-card hover:bg-secondary',
      )}
    >
      {children}
    </button>
  );
}
