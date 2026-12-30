import {
  Pencil,
  Plus,
  Printer,
  RotateCw,
  Trash2,
  UserMinus,
} from 'lucide-react';
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import type { WeddingDetail } from '../api';
import {
  EmptyState,
  fieldClass,
  Panel,
  Pill,
  Segmented,
  Stat,
} from '../components/kit';
import { guestName } from '../guests/model';
import { WeddingShell } from '../guests/WeddingShell';
import {
  SHAPE_LABEL,
  useDeleteTable,
  useSaveTable,
  useSeat,
  useSeating,
  useSeatingPdf,
  type Seating,
  type SeatGuest,
  type Table,
} from './api';
import { chairs, NEED_COLOR, needOf, underMin, type PlanHandle } from './plan';
import { Plan2D } from './Plan2D';
import { TableDialog } from './TableDialog';
import { sortTables } from './table-summary';

const Plan3D = lazy(() => import('./Plan3D'));

type View = '3d' | '2d';
const VIEW_KEY = 'unaly.plano';

/** La última vista elegida; de primeras, 3D en pantallas grandes. */
function firstView(): View {
  const saved = localStorage.getItem(VIEW_KEY);
  if (saved === '3d' || saved === '2d') return saved;
  return window.matchMedia('(min-width: 1024px)').matches ? '3d' : '2d';
}

export function SeatingPage() {
  return (
    <WeddingShell section="Mesas">{(w) => <SeatingPlan w={w} />}</WeddingShell>
  );
}

const rangeText = (t: Table) =>
  t.minSeats ? `de ${t.minSeats} a ${t.seats} personas` : `máx. ${t.seats}`;

function SeatingPlan({ w }: { w: WeddingDetail }) {
  const { data, isLoading } = useSeating(w.id);
  const [view, setView] = useState<View>(firstView);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Table | null | undefined>(undefined);
  const [q, setQ] = useState('');
  const [tip, setTip] = useState<{
    guestId: string;
    x: number;
    y: number;
  } | null>(null);
  const plan = useRef<PlanHandle>(null);
  const seat = useSeat(w.id);
  const saveTable = useSaveTable(w.id);

  const guests = useMemo(
    () => new Map((data?.guests ?? []).map((g) => [g.id, g])),
    [data?.guests],
  );
  const byTable = useMemo(() => {
    const m = new Map<string, SeatGuest[]>();
    for (const g of data?.guests ?? [])
      if (g.tableId) m.set(g.tableId, [...(m.get(g.tableId) ?? []), g]);
    return m;
  }, [data?.guests]);
  const drag = useGuestDrag(plan, drop);

  // Esc suelta a quien se había elegido.
  useEffect(() => {
    if (!picked) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setPicked(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [picked]);

  if (isLoading || !data)
    return <Skeleton className="h-[560px] w-full rounded-[18px]" />;

  const { tables, canEdit } = data;
  const unseated = data.guests.filter((g) => !g.tableId);
  const shown = unseated.filter((g) =>
    guestName(g).toLowerCase().includes(q.trim().toLowerCase()),
  );
  const seatedCount = data.guests.length - unseated.length;
  const capacity = tables.reduce((n, t) => n + t.seats, 0);
  const short = tables.filter((t) =>
    underMin(t, byTable.get(t.id)?.length ?? 0),
  ).length;
  const table = tables.find((t) => t.id === selectedId) ?? null;

  /** Sienta en una mesa; con `ontoId`, encima de quien ya está ahí. */
  function seatAt(
    guestId: string,
    tableId: string | null,
    ontoId: string | null = null,
  ) {
    setPicked(null);
    const g = guests.get(guestId);
    if (!g || guestId === ontoId) return;
    const onto = ontoId ? guests.get(ontoId) : undefined;
    const t = tables.find((x) => x.id === tableId);
    const full = !!t && (byTable.get(t.id)?.length ?? 0) >= t.seats;
    if (t && t.freeSeating && g.tableId === t.id) return;
    // Cambio de sitio: en la misma mesa, o con alguien de una mesa llena.
    if (t && onto && g.tableId && (g.tableId === t.id || full)) {
      seat.mutate(
        [
          { guestId: g.id, tableId: t.id, seatNumber: onto.seatNumber },
          { guestId: onto.id, tableId: g.tableId, seatNumber: g.seatNumber },
        ],
        {
          onSuccess: () =>
            toast.success(
              `${g.firstName} y ${onto.firstName} se han cambiado el sitio`,
            ),
        },
      );
      return;
    }
    if (g.tableId === tableId) return;
    if (t && full) {
      toast.warning(`${t.name} está completa`);
      return;
    }
    seat.mutate([{ guestId, tableId, seatNumber: null }], {
      onSuccess: () =>
        toast.success(
          t ? `${guestName(g)} → ${t.name}` : `${guestName(g)}, sin mesa`,
        ),
    });
  }

  function drop(guestId: string, to: DropTarget) {
    if (to === 'unseated') seatAt(guestId, null);
    else if (to) seatAt(guestId, to.tableId, to.guestId);
  }

  function selectTable(id: string) {
    if (picked) seatAt(picked, id);
    else setSelectedId(id === selectedId ? null : id);
  }

  function changeView(v: View) {
    localStorage.setItem(VIEW_KEY, v);
    setView(v);
  }

  const planProps = {
    ref: plan,
    tables,
    byTable,
    selectedId,
    overId:
      drag.at && drag.over && drag.over !== 'unseated'
        ? drag.over.tableId
        : null,
    placing: !!picked,
    canEdit,
    onSelect: selectTable,
    onMove: (id: string, posX: number, posY: number) =>
      saveTable.mutate({ id, body: { posX, posY } }),
    onGuestDown: (guestId: string, tableId: string, e: PointerEvent) => {
      setTip(null);
      drag.start(guestId, e, () => selectTable(tableId));
    },
    onHover: setTip,
  };
  const pickedGuest = picked ? guests.get(picked) : undefined;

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
          value={tables.length}
          hint={
            short
              ? `${short} por debajo de su mínimo de personas`
              : `${capacity} sitios`
          }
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
        <div
          data-unseated
          className={cn(
            'rounded-[18px]',
            drag.at && drag.over === 'unseated' && 'ring-primary ring-2',
          )}
        >
          <Panel
            padded={false}
            title={`Sin sentar (${unseated.length})`}
            className="max-h-[360px] lg:max-h-[720px]"
          >
            <div className="px-6">
              <Input
                className={fieldClass}
                placeholder="Buscar invitado"
                aria-label="Buscar invitado sin sentar"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <p className="text-muted-foreground px-6 text-xs">
              {canEdit
                ? 'Arrastra a cada persona a su mesa, o tócala y luego toca la mesa. Para levantar a alguien, arrástralo aquí.'
                : 'Solo el organizador y los novios pueden sentar invitados.'}
            </p>
            <ul className="flex-1 overflow-y-auto pb-3">
              {shown.length === 0 && (
                <li className="text-muted-foreground px-6 py-6 text-center text-sm">
                  {unseated.length
                    ? 'Nadie con ese nombre sin sentar.'
                    : data.guests.length
                      ? 'Todos sentados 🎉'
                      : 'Aún no hay invitados.'}
                </li>
              )}
              {shown.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    disabled={!canEdit}
                    aria-pressed={picked === g.id}
                    onPointerDown={(e) => {
                      // Con el dedo la lista se desplaza: ahí, tocar y tocar.
                      if (e.pointerType === 'mouse') drag.start(g.id, e);
                    }}
                    onClick={() => {
                      if (!drag.justDropped())
                        setPicked(picked === g.id ? null : g.id);
                    }}
                    className={cn(
                      'flex w-full items-center gap-2 px-6 py-2 text-left text-sm select-none',
                      picked === g.id
                        ? 'bg-primary-soft text-primary'
                        : 'enabled:hover:bg-secondary',
                      canEdit && 'cursor-grab',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold">{guestName(g)}</span>
                      <span className="text-muted-foreground block text-xs">
                        {g.groupName}
                      </span>
                    </span>
                    <GuestPills g={g} />
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Panel
            title="Plano"
            action={
              <span className="flex flex-wrap items-center gap-2">
                <Segmented
                  label="Vista del plano"
                  value={view}
                  onChange={changeView}
                  options={[
                    { value: '3d', label: '3D' },
                    { value: '2d', label: '2D' },
                  ]}
                />
                {tables.length > 0 && (
                  <PrintButton w={w} canSeeDiets={data.canSeeDiets} />
                )}
                {canEdit && (
                  <Button size="sm" onClick={() => setDialog(null)}>
                    <Plus /> Mesa
                  </Button>
                )}
              </span>
            }
          >
            {tables.length === 0 ? (
              <EmptyState title="Sin mesas">
                Añade las mesas del banquete. Luego puedes moverlas por el plano
                y sentar a los invitados.
              </EmptyState>
            ) : (
              <>
                <div
                  className="flex min-h-9 flex-wrap items-center gap-2 text-sm"
                  aria-live="polite"
                >
                  {pickedGuest ? (
                    <>
                      <span className="flex-1">
                        Toca la mesa de <b>{guestName(pickedGuest)}</b>
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPicked(null)}
                      >
                        Cancelar
                      </Button>
                    </>
                  ) : table ? (
                    <TableBar
                      table={table}
                      seated={byTable.get(table.id)?.length ?? 0}
                      canEdit={canEdit}
                      weddingId={w.id}
                      onEdit={() => setDialog(table)}
                      onRotate={() =>
                        saveTable.mutate({
                          id: table.id,
                          body: { rotation: (table.rotation + 45) % 360 },
                        })
                      }
                      onClose={() => setSelectedId(null)}
                    />
                  ) : (
                    <span className="text-muted-foreground">
                      {canEdit
                        ? 'Arrastra mesas y personas para moverlas. Toca una mesa para editarla o quitarla.'
                        : 'Toca una mesa para ver quién se sienta en ella.'}
                      {view === '3d' &&
                        ' Arrastra el suelo para girar el salón.'}
                    </span>
                  )}
                </div>
                {view === '3d' ? (
                  <Suspense
                    fallback={
                      <Skeleton className="h-[420px] w-full rounded-xl sm:h-[560px]" />
                    }
                  >
                    <Plan3D
                      {...planProps}
                      onUnsupported={() => {
                        setView('2d');
                        toast.info(
                          'Este navegador no puede mostrar el 3D: aquí tienes el plano en 2D',
                        );
                      }}
                    />
                  </Suspense>
                ) : (
                  <Plan2D {...planProps} />
                )}
                <Legend
                  canSeeDiets={data.canSeeDiets}
                  free={tables.some((t) => t.freeSeating)}
                />
              </>
            )}
          </Panel>

          {table && (
            <TablePanel
              table={table}
              data={data}
              byTable={byTable}
              onSeat={seatAt}
              onDragGuest={drag.start}
            />
          )}
        </div>
      </div>

      {drag.at && (
        <div
          className="bg-primary text-primary-foreground pointer-events-none fixed top-0 left-0 z-50 rounded-full px-3 py-1.5 text-[13px] font-bold whitespace-nowrap shadow-lg"
          style={{
            transform: `translate(${drag.at.x}px, ${drag.at.y}px) translate(-50%, -140%)`,
          }}
        >
          {guests.has(drag.at.guestId) &&
            guestName(guests.get(drag.at.guestId)!)}
        </div>
      )}
      {tip && !drag.at && guests.has(tip.guestId) && (
        <GuestTip
          g={guests.get(tip.guestId)!}
          x={tip.x}
          y={tip.y}
          tableName={
            tables.find((t) => t.id === guests.get(tip.guestId)!.tableId)?.name
          }
        />
      )}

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

type DropTarget = ReturnType<PlanHandle['hit']> | 'unseated';

/**
 * Arrastrar a una persona desde cualquier sitio (lista, plano o ficha de la
 * mesa) y soltarla en cualquier otro. Sin moverse, es un toque.
 */
function useGuestDrag(
  plan: React.RefObject<PlanHandle | null>,
  onDrop: (guestId: string, to: DropTarget) => void,
) {
  const [at, setAt] = useState<{
    guestId: string;
    x: number;
    y: number;
  } | null>(null);
  const [over, setOver] = useState<DropTarget>(null);
  const dropRef = useRef(onDrop);
  const stop = useRef<(() => void) | null>(null);
  const droppedAt = useRef(0);
  useEffect(() => {
    dropRef.current = onDrop;
  });
  useEffect(() => () => stop.current?.(), []);

  function target(x: number, y: number): DropTarget {
    const hit = plan.current?.hit(x, y);
    if (hit) return hit;
    return document.elementFromPoint(x, y)?.closest('[data-unseated]')
      ? 'unseated'
      : null;
  }

  function start(guestId: string, e: PointerEvent, onTap?: () => void) {
    if (e.button !== 0) return;
    stop.current?.();
    const { clientX: x0, clientY: y0, pointerId } = e;
    let moved = false;
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      moved = true;
      setAt({ guestId, x: ev.clientX, y: ev.clientY });
      setOver(target(ev.clientX, ev.clientY));
    };
    const end = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      stop.current?.();
      if (moved) {
        droppedAt.current = Date.now();
        dropRef.current(guestId, target(ev.clientX, ev.clientY));
      } else onTap?.();
    };
    const cancel = (ev: Event) => {
      if (ev instanceof KeyboardEvent && ev.key !== 'Escape') return;
      stop.current?.();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', cancel);
    stop.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', cancel);
      stop.current = null;
      setAt(null);
      setOver(null);
    };
  }

  /** El navegador manda un clic tras soltar: no es un toque. */
  const justDropped = () => Date.now() - droppedAt.current < 100;

  return { at, over, start, justDropped };
}

function GuestPills({ g }: { g: SeatGuest }) {
  const need = needOf(g);
  return (
    <>
      {g.rsvpStatus === 'PENDING' && <Pill tone="amber">Sin resp.</Pill>}
      {need === 'severe' ? (
        <Pill className="bg-destructive text-white">Alergia grave</Pill>
      ) : (
        need === 'diet' && <Pill tone="amber">Dieta</Pill>
      )}
      {g.ageGroup !== 'ADULT' && (
        <Pill>{g.ageGroup === 'CHILD' ? 'Niño' : 'Bebé'}</Pill>
      )}
    </>
  );
}

function GuestTip({
  g,
  tableName,
  x,
  y,
}: {
  g: SeatGuest;
  tableName?: string;
  x: number;
  y: number;
}) {
  // Cerca del borde de abajo o de la derecha, hacia el otro lado.
  const left = x > window.innerWidth - 280;
  const up = y > window.innerHeight - 160;
  return (
    <div
      role="tooltip"
      className="bg-popover text-popover-foreground pointer-events-none fixed top-0 left-0 z-50 flex max-w-64 flex-col gap-0.5 rounded-xl border px-3 py-2 text-[13px] shadow-lg"
      style={{
        transform: `translate(${x}px, ${y}px) translate(${left ? 'calc(-100% - 12px)' : '12px'}, ${up ? 'calc(-100% - 12px)' : '12px'})`,
      }}
    >
      <b className="text-sm">{guestName(g)}</b>
      <span className="text-muted-foreground">
        {[
          tableName,
          g.groupName,
          g.ageGroup !== 'ADULT' && (g.ageGroup === 'CHILD' ? 'Niño' : 'Bebé'),
          g.rsvpStatus === 'PENDING' && 'sin responder',
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      {g.needs && (
        <span className="flex items-start gap-1.5 font-semibold">
          <NeedDot g={g} />
          {g.needs}
        </span>
      )}
    </div>
  );
}

function NeedDot({ g }: { g: SeatGuest }) {
  const need = needOf(g);
  if (need === 'none') return null;
  return (
    <span
      aria-hidden="true"
      className="mt-1 size-2.5 flex-none rounded-full"
      style={{ background: NEED_COLOR[need] }}
    />
  );
}

/** Un PDF con el plano y, detrás, quién va en cada mesa. */
function PrintButton({
  w,
  canSeeDiets,
}: {
  w: WeddingDetail;
  canSeeDiets: boolean;
}) {
  const pdf = useSeatingPdf(w);
  const item = 'min-h-11 flex-col items-start gap-0 rounded-lg px-3 py-2';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={pdf.isPending}>
          <Printer /> {pdf.isPending ? 'Preparando…' : 'Imprimir'}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[270px] rounded-xl p-1.5">
        {canSeeDiets && (
          <DropdownMenuItem className={item} onSelect={() => pdf.mutate(true)}>
            <b>Con alergias</b>
            <span className="text-muted-foreground text-[13px]">
              Para la cocina y la sala
            </span>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className={item} onSelect={() => pdf.mutate(false)}>
          <b>Sin alergias</b>
          <span className="text-muted-foreground text-[13px]">
            {canSeeDiets
              ? 'Para enseñarlo o colgarlo'
              : 'Tu rol no permite ver las alergias'}
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Legend({
  canSeeDiets,
  free,
}: {
  canSeeDiets: boolean;
  free: boolean;
}) {
  const dot = 'size-3 rounded-full';
  return (
    <ul className="text-body flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
      <li className="flex items-center gap-2">
        <span className={cn(dot, 'bg-primary')} /> Sentado
      </li>
      {canSeeDiets ? (
        <>
          <li className="flex items-center gap-2">
            <span className={dot} style={{ background: NEED_COLOR.diet }} />
            Alergia, dieta o indicación
          </li>
          <li className="flex items-center gap-2">
            <span className={dot} style={{ background: NEED_COLOR.severe }} />
            Alergia grave
          </li>
        </>
      ) : (
        <li>Tu cuenta no puede ver las alergias.</li>
      )}
      <li className="flex items-center gap-2">
        <span className={cn(dot, 'bg-card border')} /> Silla vacía
      </li>
      {free && (
        <li className="flex items-center gap-2">
          <span className="border-body h-3 w-5 rounded-sm border border-dashed" />
          Mesa sin sitio asignado
        </li>
      )}
    </ul>
  );
}

function TableBar({
  table,
  seated,
  canEdit,
  weddingId,
  onEdit,
  onRotate,
  onClose,
}: {
  table: Table;
  seated: number;
  canEdit: boolean;
  weddingId: string;
  onEdit: () => void;
  onRotate: () => void;
  onClose: () => void;
}) {
  const remove = useDeleteTable(weddingId);
  return (
    <>
      <span className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <b>{table.name}</b>
        <span className="text-muted-foreground">
          {SHAPE_LABEL[table.shape]} · {rangeText(table)}
          {table.freeSeating && ' · sin sitio asignado'}
        </span>
        {underMin(table, seated) && (
          <Pill tone="amber">
            {table.minSeats! - seated === 1
              ? 'Falta 1'
              : `Faltan ${table.minSeats! - seated}`}{' '}
            para el mínimo
          </Pill>
        )}
      </span>
      {canEdit && (
        <>
          <Button variant="outline" size="sm" onClick={onRotate}>
            <RotateCw /> Girar
          </Button>
          <Button variant="outline" size="sm" onClick={onEdit}>
            <Pencil /> Editar
          </Button>
          <ConfirmDialog
            trigger={
              <Button variant="outline" size="sm">
                <Trash2 /> Quitar
              </Button>
            }
            title={`¿Quitar ${table.name}?`}
            description={
              seated
                ? 'Sus invitados vuelven a la lista de sin sentar.'
                : 'Está vacía.'
            }
            destructiveLabel="Quitar"
            isPending={remove.isPending}
            onConfirm={() => remove.mutate(table.id, { onSuccess: onClose })}
          />
        </>
      )}
      <Button variant="ghost" size="sm" onClick={onClose}>
        Cerrar
      </Button>
    </>
  );
}

function TablePanel({
  table,
  data,
  byTable,
  onSeat,
  onDragGuest,
}: {
  table: Table;
  data: Seating;
  byTable: Map<string, SeatGuest[]>;
  onSeat: (guestId: string, tableId: string | null) => void;
  onDragGuest: (guestId: string, e: PointerEvent) => void;
}) {
  const guests = byTable.get(table.id) ?? [];
  // Sin sitio asignado no hay sillas que enumerar: solo quién está.
  const rows = table.freeSeating ? guests : chairs(table, guests);
  const others = sortTables(data.tables).filter((t) => t.id !== table.id);
  return (
    <Panel title={`${table.name} · ${guests.length}/${table.seats}`}>
      {table.freeSeating && (
        <p className="text-muted-foreground text-sm">
          {guests.length
            ? 'Cada uno se sienta donde quiera. Quedan '
            : 'Nadie en esta mesa todavía. Hay '}
          {table.seats - guests.length} libres de {table.seats}.
        </p>
      )}
      <ol className="grid gap-1.5 xl:grid-cols-2">
        {rows.map((g, i) => {
          return (
            <li
              key={i}
              className="flex min-h-11 items-center gap-2 rounded-lg border px-3 py-1.5 text-sm"
            >
              {!table.freeSeating && (
                <span className="text-muted-foreground w-5 text-xs font-semibold">
                  {i + 1}
                </span>
              )}
              {g ? (
                <>
                  <span
                    className={cn(
                      'min-w-0 flex-1 select-none',
                      data.canEdit && 'cursor-grab',
                    )}
                    onPointerDown={(e) => {
                      if (data.canEdit && e.pointerType === 'mouse')
                        onDragGuest(g.id, e);
                    }}
                  >
                    <span className="font-semibold">{guestName(g)}</span>
                    {g.needs && (
                      <span className="flex items-start gap-1.5 text-xs">
                        <NeedDot g={g} />
                        {g.needs}
                      </span>
                    )}
                  </span>
                  {data.canEdit && (
                    <>
                      {others.length > 0 && (
                        <select
                          className="border-input bg-card h-9 w-28 rounded-lg border px-2 text-[13px]"
                          aria-label={`Mover a ${guestName(g)} a otra mesa`}
                          value=""
                          onChange={(e) => onSeat(g.id, e.target.value)}
                        >
                          <option value="">Mover a…</option>
                          {others.map((t) => {
                            const n = byTable.get(t.id)?.length ?? 0;
                            return (
                              <option
                                key={t.id}
                                value={t.id}
                                disabled={n >= t.seats}
                              >
                                {t.name} ({n}/{t.seats})
                              </option>
                            );
                          })}
                        </select>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Levantar a ${guestName(g)}`}
                        onClick={() => onSeat(g.id, null)}
                      >
                        <UserMinus />
                      </Button>
                    </>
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
