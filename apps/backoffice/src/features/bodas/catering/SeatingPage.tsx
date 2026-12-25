import { Pencil, Plus, Trash2, UserMinus, Users } from 'lucide-react';
import {
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent,
} from 'react';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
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
import type { WeddingDetail } from '../api';
import { EmptyState, fieldClass, Panel, Pill, Stat } from '../components/kit';
import { guestName } from '../guests/model';
import { WeddingShell } from '../guests/WeddingShell';
import { Field } from '../pages/NewWeddingPage';
import {
  SHAPE_LABEL,
  useDeleteTable,
  useSaveTable,
  useSeat,
  useSeating,
  type Seating,
  type SeatGuest,
  type Table,
  type TableShape,
} from './api';
import { selectClass } from './dialogs';

/** Píxeles por metro del plano. */
const PX = 36;
const PLAN_W = 30;
const PLAN_H = 20;

export function SeatingPage() {
  return (
    <WeddingShell section="Mesas">{(w) => <SeatingPlan w={w} />}</WeddingShell>
  );
}

function tableSize(t: Pick<Table, 'shape' | 'seats'>) {
  if (t.shape === 'ROUND') {
    const d = Math.max(1.2, Math.min(2.6, 0.9 + t.seats * 0.13));
    return { w: d, h: d };
  }
  if (t.shape === 'SQUARE') return { w: 1.6, h: 1.6 };
  const long = Math.max(1.8, Math.ceil(t.seats / 2) * 0.65);
  return t.shape === 'IMPERIAL' ? { w: long, h: 1.3 } : { w: long, h: 0.9 };
}

/** Posición de cada silla alrededor de la mesa (en metros, relativa al centro). */
function seatPositions(t: Pick<Table, 'shape' | 'seats'>) {
  const { w, h } = tableSize(t);
  if (t.shape === 'ROUND') {
    const r = w / 2 + 0.3;
    return Array.from({ length: t.seats }, (_, i) => {
      const a = (i / t.seats) * Math.PI * 2 - Math.PI / 2;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });
  }
  const top = Math.ceil(t.seats / 2);
  const bottom = t.seats - top;
  const row = (n: number, y: number) =>
    Array.from({ length: n }, (_, i) => ({
      x: -w / 2 + (w * (i + 0.5)) / n,
      y,
    }));
  return [...row(top, -h / 2 - 0.3), ...row(bottom, h / 2 + 0.3)];
}

function SeatingPlan({ w }: { w: WeddingDetail }) {
  const { data, isLoading } = useSeating(w.id);
  const seat = useSeat(w.id);
  const saveTable = useSaveTable(w.id);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [pickedGuest, setPickedGuest] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Table | null | undefined>(undefined);
  const [q, setQ] = useState('');
  const [dragPos, setDragPos] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{
    id: string;
    dx: number;
    dy: number;
    moved: boolean;
  } | null>(null);

  const byTable = useMemo(() => {
    const m = new Map<string, SeatGuest[]>();
    for (const g of data?.guests ?? []) {
      if (!g.tableId) continue;
      m.set(g.tableId, [...(m.get(g.tableId) ?? []), g]);
    }
    return m;
  }, [data]);

  if (isLoading || !data)
    return <Skeleton className="h-[560px] w-full rounded-[18px]" />;

  const unseated = data.guests.filter(
    (g) =>
      !g.tableId && guestName(g).toLowerCase().includes(q.trim().toLowerCase()),
  );
  const seatedCount = data.guests.filter((g) => g.tableId).length;
  const capacity = data.tables.reduce((n, t) => n + t.seats, 0);
  const table = data.tables.find((t) => t.id === selectedTable) ?? null;

  function seatAt(
    guestId: string,
    tableId: string | null,
    seatNumber: number | null = null,
  ) {
    seat.mutate([{ guestId, tableId, seatNumber }]);
    setPickedGuest(null);
  }

  function toMeters(e: PointerEvent) {
    const r = svgRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * PLAN_W,
      y: ((e.clientY - r.top) / r.height) * PLAN_H,
    };
  }

  function onTableDown(e: PointerEvent<SVGGElement>, t: Table) {
    if (!data?.canEdit || pickedGuest) return;
    const p = toMeters(e);
    drag.current = {
      id: t.id,
      dx: p.x - t.posX,
      dy: p.y - t.posY,
      moved: false,
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }
  function onTableMove(e: PointerEvent<SVGGElement>) {
    const d = drag.current;
    if (!d) return;
    const p = toMeters(e);
    const x = Math.max(0, Math.min(PLAN_W, p.x - d.dx));
    const y = Math.max(0, Math.min(PLAN_H, p.y - d.dy));
    d.moved = true;
    setDragPos({ id: d.id, x, y });
  }
  function onTableUp(t: Table) {
    const d = drag.current;
    drag.current = null;
    if (d?.moved && dragPos) {
      saveTable.mutate(
        { id: t.id, body: { posX: round(dragPos.x), posY: round(dragPos.y) } },
        { onSettled: () => setDragPos(null) },
      );
      return;
    }
    setDragPos(null);
    if (pickedGuest) seatAt(pickedGuest, t.id);
    else setSelectedTable(t.id === selectedTable ? null : t.id);
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Sentados"
          value={`${seatedCount} / ${data.guests.length}`}
          hint="Invitados que vienen o no han respondido"
        />
        <Stat
          label="Mesas"
          value={data.tables.length}
          hint={`${capacity} sitios`}
        />
        <Stat
          label="Sitios libres"
          value={capacity - seatedCount}
          hint={
            capacity < data.guests.length
              ? `Faltan ${data.guests.length - capacity} para sentar a todos`
              : 'Caben todos'
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_1fr]">
        <Panel padded={false} title="Sin sentar" className="max-h-[640px]">
          <div className="px-6">
            <Input
              className={fieldClass}
              placeholder="Buscar invitado"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <p className="text-muted-foreground px-6 text-xs">
            {data.canEdit
              ? 'Arrastra un invitado a una mesa, o tócalo y luego toca la mesa.'
              : 'Solo el organizador y los novios pueden sentar invitados.'}
          </p>
          <ul className="flex-1 overflow-y-auto pb-3">
            {unseated.length === 0 && (
              <li className="text-muted-foreground px-6 py-6 text-center text-sm">
                {data.guests.length
                  ? 'Todos sentados 🎉'
                  : 'Aún no hay invitados.'}
              </li>
            )}
            {unseated.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  disabled={!data.canEdit}
                  draggable={data.canEdit}
                  onDragStart={(e) =>
                    e.dataTransfer.setData('text/guest', g.id)
                  }
                  onClick={() =>
                    setPickedGuest(pickedGuest === g.id ? null : g.id)
                  }
                  className={cn(
                    'flex w-full items-center gap-2 px-6 py-2 text-left text-sm',
                    pickedGuest === g.id
                      ? 'bg-primary-soft text-primary'
                      : 'hover:bg-secondary',
                  )}
                >
                  <span className="flex-1">
                    <span className="font-semibold">{guestName(g)}</span>
                    <span className="text-muted-foreground block text-xs">
                      {g.groupName}
                    </span>
                  </span>
                  {g.rsvpStatus === 'PENDING' && <Pill tone="amber">?</Pill>}
                  {g.hasDiet && <Pill tone="amber">Dieta</Pill>}
                  {g.ageGroup !== 'ADULT' && (
                    <Pill>{g.ageGroup === 'CHILD' ? 'Niño' : 'Bebé'}</Pill>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="flex min-w-0 flex-col gap-4">
          <Panel
            padded={false}
            title="Plano"
            action={
              data.canEdit && (
                <Button size="sm" onClick={() => setDialog(null)}>
                  <Plus /> Mesa
                </Button>
              )
            }
          >
            {data.tables.length === 0 ? (
              <EmptyState title="Sin mesas">
                Añade las mesas del banquete. Luego puedes moverlas por el plano
                y sentar a los invitados.
              </EmptyState>
            ) : (
              <div className="overflow-x-auto px-6 pb-6">
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${PLAN_W * PX} ${PLAN_H * PX}`}
                  className="bg-secondary/50 w-full min-w-[640px] touch-none rounded-xl border select-none"
                  role="img"
                  aria-label="Plano de mesas"
                >
                  <defs>
                    <pattern
                      id="grid"
                      width={PX}
                      height={PX}
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d={`M ${PX} 0 L 0 0 0 ${PX}`}
                        fill="none"
                        stroke="currentColor"
                        strokeOpacity={0.06}
                      />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#grid)" />
                  {data.tables.map((t) => {
                    const pos =
                      dragPos?.id === t.id ? dragPos : { x: t.posX, y: t.posY };
                    const guests = byTable.get(t.id) ?? [];
                    return (
                      <TableShapeSvg
                        key={t.id}
                        t={t}
                        x={pos.x}
                        y={pos.y}
                        guests={guests}
                        selected={t.id === selectedTable}
                        droppable={!!pickedGuest}
                        onPointerDown={(e) => onTableDown(e, t)}
                        onPointerMove={onTableMove}
                        onPointerUp={() => onTableUp(t)}
                        onDropGuest={(id) => data.canEdit && seatAt(id, t.id)}
                      />
                    );
                  })}
                </svg>
              </div>
            )}
          </Panel>

          {table && (
            <TablePanel
              table={table}
              guests={byTable.get(table.id) ?? []}
              canEdit={data.canEdit}
              weddingId={w.id}
              onEdit={() => setDialog(table)}
              onUnseat={(id) => seatAt(id, null)}
              onClose={() => setSelectedTable(null)}
            />
          )}
        </div>
      </div>

      {dialog !== undefined && (
        <TableDialog
          weddingId={w.id}
          table={dialog}
          data={data}
          onClose={() => setDialog(undefined)}
        />
      )}
    </>
  );
}

const round = (n: number) => Math.round(n * 10) / 10;

function TableShapeSvg({
  t,
  x,
  y,
  guests,
  selected,
  droppable,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onDropGuest,
}: {
  t: Table;
  x: number;
  y: number;
  guests: SeatGuest[];
  selected: boolean;
  droppable: boolean;
  onPointerDown: (e: PointerEvent<SVGGElement>) => void;
  onPointerMove: (e: PointerEvent<SVGGElement>) => void;
  onPointerUp: () => void;
  onDropGuest: (guestId: string) => void;
}) {
  const [over, setOver] = useState(false);
  const { w, h } = tableSize(t);
  const seats = seatPositions(t);
  const bySeat = new Map(guests.map((g) => [g.seatNumber, g]));
  const full = guests.length >= t.seats;
  return (
    <g
      transform={`translate(${x * PX} ${y * PX}) rotate(${t.rotation})`}
      className="cursor-pointer"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const id = e.dataTransfer.getData('text/guest');
        if (id) onDropGuest(id);
      }}
    >
      {seats.map((s, i) => {
        const g = bySeat.get(i + 1);
        return (
          <circle
            key={i}
            cx={s.x * PX}
            cy={s.y * PX}
            r={7}
            className={g ? 'fill-primary' : 'fill-card stroke-border'}
            strokeWidth={1.5}
          >
            {g && <title>{guestName(g)}</title>}
          </circle>
        );
      })}
      {t.shape === 'ROUND' ? (
        <circle
          r={(w / 2) * PX}
          className={cn(
            'fill-card stroke-[2]',
            selected || over || droppable ? 'stroke-primary' : 'stroke-border',
            over && 'fill-primary-soft',
          )}
        />
      ) : (
        <rect
          x={(-w / 2) * PX}
          y={(-h / 2) * PX}
          width={w * PX}
          height={h * PX}
          rx={6}
          className={cn(
            'fill-card stroke-[2]',
            selected || over || droppable ? 'stroke-primary' : 'stroke-border',
            over && 'fill-primary-soft',
          )}
        />
      )}
      <text
        textAnchor="middle"
        dy={-2}
        className="fill-foreground text-[13px] font-bold"
      >
        {t.name}
      </text>
      <text
        textAnchor="middle"
        dy={12}
        className={cn(
          'text-[12px] font-semibold',
          full ? 'fill-success' : 'fill-muted-foreground',
        )}
      >
        {guests.length}/{t.seats}
      </text>
    </g>
  );
}

function TablePanel({
  table,
  guests,
  canEdit,
  weddingId,
  onEdit,
  onUnseat,
  onClose,
}: {
  table: Table;
  guests: SeatGuest[];
  canEdit: boolean;
  weddingId: string;
  onEdit: () => void;
  onUnseat: (guestId: string) => void;
  onClose: () => void;
}) {
  const remove = useDeleteTable(weddingId);
  const bySeat = new Map(guests.map((g) => [g.seatNumber, g]));
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <Users className="size-4" /> {table.name}
          <span className="text-muted-foreground text-sm font-semibold">
            {SHAPE_LABEL[table.shape]} · {guests.length}/{table.seats}
          </span>
        </span>
      }
      action={
        <span className="flex">
          {canEdit && (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Editar mesa"
                onClick={onEdit}
              >
                <Pencil />
              </Button>
              <ConfirmDialog
                trigger={
                  <Button variant="ghost" size="icon" aria-label="Quitar mesa">
                    <Trash2 />
                  </Button>
                }
                title={`¿Quitar ${table.name}?`}
                description="Sus invitados vuelven a la lista de sin sentar."
                destructiveLabel="Quitar"
                isPending={remove.isPending}
                onConfirm={() =>
                  remove.mutate(table.id, { onSuccess: onClose })
                }
              />
            </>
          )}
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cerrar
          </Button>
        </span>
      }
    >
      <ol className="grid gap-1.5 sm:grid-cols-2">
        {Array.from({ length: table.seats }, (_, i) => {
          const g = bySeat.get(i + 1);
          return (
            <li
              key={i}
              className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm"
            >
              <span className="text-muted-foreground w-5 text-xs font-semibold">
                {i + 1}
              </span>
              {g ? (
                <>
                  <span className="flex-1 font-semibold">{guestName(g)}</span>
                  {g.hasDiet && <Pill tone="amber">Dieta</Pill>}
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label={`Levantar a ${guestName(g)}`}
                      onClick={() => onUnseat(g.id)}
                    >
                      <UserMinus />
                    </Button>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground flex-1">Libre</span>
              )}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

function TableDialog({
  weddingId,
  table,
  data,
  onClose,
}: {
  weddingId: string;
  table: Table | null;
  data: Seating;
  onClose: () => void;
}) {
  const save = useSaveTable(weddingId);
  const next = data.tables.reduce((n, t) => Math.max(n, t.number ?? 0), 0) + 1;
  const [f, setF] = useState({
    name: table?.name ?? `Mesa ${next}`,
    number: String(table?.number ?? next),
    shape: (table?.shape ?? 'ROUND') as TableShape,
    seats: String(table?.seats ?? 10),
    isHeadTable: table?.isHeadTable ?? false,
    spaceId: table?.spaceId ?? data.spaces[0]?.id ?? '',
    rotation: String(table?.rotation ?? 0),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    // Mesas nuevas en una rejilla para que no salgan una encima de otra.
    const i = data.tables.length;
    const body = {
      name: f.name.trim(),
      number: f.number ? Number(f.number) : null,
      shape: f.shape,
      seats: Number(f.seats),
      isHeadTable: f.isHeadTable,
      spaceId: f.spaceId || null,
      rotation: Number(f.rotation) || 0,
      ...(table
        ? {}
        : { posX: 3 + (i % 6) * 4.5, posY: 3 + Math.floor(i / 6) * 4.5 }),
    };
    save.mutate({ id: table?.id, body }, { onSuccess: onClose });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{table ? 'Editar mesa' : 'Nueva mesa'}</DialogTitle>
            <DialogDescription>
              Después puedes moverla arrastrándola en el plano.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-[1fr_90px] gap-4">
            <Field label="Nombre">
              <Input
                required
                autoFocus
                className={fieldClass}
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
              />
            </Field>
            <Field label="Número">
              <Input
                inputMode="numeric"
                className={fieldClass}
                value={f.number}
                onChange={(e) =>
                  setF({ ...f, number: e.target.value.replace(/\D/g, '') })
                }
              />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Forma">
              <select
                className={selectClass}
                value={f.shape}
                onChange={(e) =>
                  setF({ ...f, shape: e.target.value as TableShape })
                }
              >
                {Object.entries(SHAPE_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Sitios">
              <Input
                type="number"
                min={1}
                max={40}
                required
                className={fieldClass}
                value={f.seats}
                onChange={(e) => setF({ ...f, seats: e.target.value })}
              />
            </Field>
            <Field label="Giro (º)">
              <Input
                type="number"
                min={-360}
                max={360}
                step={15}
                className={fieldClass}
                value={f.rotation}
                onChange={(e) => setF({ ...f, rotation: e.target.value })}
              />
            </Field>
          </div>
          {data.spaces.length > 0 && (
            <Field label="Espacio">
              <select
                className={selectClass}
                value={f.spaceId}
                onChange={(e) => setF({ ...f, spaceId: e.target.value })}
              >
                <option value="">Sin espacio</option>
                {data.spaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.isHeadTable}
              onChange={(e) => setF({ ...f, isHeadTable: e.target.checked })}
            />
            Mesa presidencial
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending || !f.name.trim()}>
              {save.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
