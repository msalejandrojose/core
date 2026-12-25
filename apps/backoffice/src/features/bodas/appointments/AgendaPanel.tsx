import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Panel } from '../components/kit';
import {
  useAgenda,
  useSaveAgenda,
  type AgendaHour,
  type HostType,
} from './api';

const DAYS = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];
const DURATIONS = [30, 45, 60, 90, 120, 180];

const time = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const minutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
/** "00:00" como cierre es el final del día. */
const endMinutes = (t: string) => minutes(t) || 1440;

const durationLabel = (m: number) =>
  m < 60
    ? `${m} minutos`
    : m % 60
      ? `${Math.floor(m / 60)} h ${m % 60} min`
      : m === 60
        ? '1 hora'
        : `${m / 60} horas`;

/** A qué horas de la semana atiende una finca o un catering. */
export function AgendaPanel({
  type,
  hostId,
  name,
}: {
  type: HostType;
  hostId: string;
  name?: string;
}) {
  const { data, isLoading } = useAgenda(type, hostId);
  if (isLoading) return <Skeleton className="h-60 w-full rounded-[18px]" />;
  if (!data) return null;
  const title = name ? `Horario de citas de ${name}` : 'Horario de citas';
  if (!data.canEdit)
    return (
      <Panel title={title}>
        <p className="text-body text-sm">
          {data.hours.length
            ? data.hours
                .map(
                  (h) =>
                    `${DAYS[h.weekday - 1]}, de ${time(h.startMinute)} a ${time(h.endMinute)}`,
                )
                .join(' · ')
            : 'Aún no hay horario.'}
        </p>
      </Panel>
    );
  return (
    <Editor
      key={JSON.stringify(data.hours)}
      title={title}
      type={type}
      hostId={hostId}
      saved={data.hours}
    />
  );
}

interface Range {
  id: number;
  weekday: number;
  start: string;
  end: string;
}

function Editor({
  title,
  type,
  hostId,
  saved,
}: {
  title: string;
  type: HostType;
  hostId: string;
  saved: AgendaHour[];
}) {
  const save = useSaveAgenda(type, hostId);
  const [ranges, setRanges] = useState<Range[]>(() =>
    saved.map((h, id) => ({
      id,
      weekday: h.weekday,
      start: time(h.startMinute),
      end: time(h.endMinute),
    })),
  );
  const [slot, setSlot] = useState(saved[0]?.slotMinutes ?? 60);
  const [dirty, setDirty] = useState(false);

  function change(next: Range[]) {
    setRanges(next);
    setDirty(true);
  }
  function add(weekday: number) {
    const last = ranges.filter((r) => r.weekday === weekday).at(-1);
    change([
      ...ranges,
      {
        id: Math.max(0, ...ranges.map((r) => r.id)) + 1,
        weekday,
        ...(last
          ? { start: '17:00', end: '20:00' }
          : { start: '10:00', end: '14:00' }),
      },
    ]);
  }
  const set = (id: number, patch: Partial<Range>) =>
    change(ranges.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const complete = ranges.every((r) => r.start && r.end);

  return (
    <Panel title={title}>
      <p className="text-muted-foreground -mt-2 text-sm">
        Las parejas solo pueden pedir estas horas, con un día de antelación. Los
        días que la finca tiene ocupados no salen para las visitas.
      </p>
      <label className="flex flex-wrap items-center gap-3 text-sm font-semibold">
        Cada cita dura
        <select
          value={slot}
          onChange={(e) => {
            setSlot(Number(e.target.value));
            setDirty(true);
          }}
          className="bg-card h-11 rounded-[10px] border px-3 text-[15px] font-medium"
        >
          {[...new Set([...DURATIONS, slot])]
            .sort((a, b) => a - b)
            .map((d) => (
              <option key={d} value={d}>
                {durationLabel(d)}
              </option>
            ))}
        </select>
      </label>
      <ul className="divide-y border-y">
        {DAYS.map((day, i) => {
          const mine = ranges.filter((r) => r.weekday === i + 1);
          return (
            <li
              key={day}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5"
            >
              <span className="w-24 flex-none text-sm font-semibold">
                {day}
              </span>
              {!mine.length && (
                <span className="text-muted-foreground text-sm">Sin citas</span>
              )}
              {mine.map((r) => (
                <span key={r.id} className="flex items-center gap-1.5 text-sm">
                  <Input
                    type="time"
                    aria-label={`${day}, desde`}
                    value={r.start}
                    onChange={(e) => set(r.id, { start: e.target.value })}
                    className="bg-card h-11 w-[104px] rounded-[10px] [&::-webkit-calendar-picker-indicator]:hidden"
                  />
                  a
                  <Input
                    type="time"
                    aria-label={`${day}, hasta`}
                    value={r.end}
                    onChange={(e) => set(r.id, { end: e.target.value })}
                    className="bg-card h-11 w-[104px] rounded-[10px] [&::-webkit-calendar-picker-indicator]:hidden"
                  />
                  <button
                    type="button"
                    aria-label={`Quitar este tramo del ${day.toLowerCase()}`}
                    onClick={() => change(ranges.filter((x) => x !== r))}
                    className="text-muted-foreground hover:text-foreground flex size-11 items-center justify-center"
                  >
                    <X size={16} />
                  </button>
                </span>
              ))}
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11"
                aria-label={`Añadir horas el ${day.toLowerCase()}`}
                onClick={() => add(i + 1)}
              >
                <Plus /> Añadir horas
              </Button>
            </li>
          );
        })}
      </ul>
      <Button
        className="self-start"
        disabled={!dirty || !complete || save.isPending}
        onClick={() =>
          save.mutate(
            ranges.map((r) => ({
              weekday: r.weekday,
              startMinute: minutes(r.start),
              endMinute: endMinutes(r.end),
              slotMinutes: slot,
            })),
            { onSuccess: () => setDirty(false) },
          )
        }
      >
        {save.isPending ? 'Guardando…' : 'Guardar horario'}
      </Button>
    </Panel>
  );
}
