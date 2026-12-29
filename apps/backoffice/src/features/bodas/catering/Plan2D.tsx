import {
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { cn } from '@/lib/utils';
import { guestName } from '../guests/model';
import type { SeatGuest, Table } from './api';
import {
  chairs,
  clampPos,
  NEED_COLOR,
  needOf,
  PLAN_H,
  PLAN_W,
  seatPositions,
  tableSize,
  underMin,
  type PlanProps,
} from './plan';

/** Píxeles por metro. */
const PX = 36;

export function Plan2D({
  ref,
  tables,
  byTable,
  selectedId,
  overId,
  placing,
  canEdit,
  onSelect,
  onMove,
  onGuestDown,
  onHover,
}: PlanProps) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{
    id: string;
    dx: number;
    dy: number;
    x0: number;
    y0: number;
    moved: boolean;
  } | null>(null);
  const [moving, setMoving] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);

  useImperativeHandle(ref, () => ({
    hit(x, y) {
      const el = document.elementFromPoint(x, y);
      if (!el || !svg.current?.contains(el)) return null;
      const tableId = el.closest<SVGElement>('[data-table]')?.dataset.table;
      const guestId = el.closest<SVGElement>('[data-guest]')?.dataset.guest;
      return tableId ? { tableId, guestId: guestId ?? null } : null;
    },
  }));

  function toMeters(e: PointerEvent) {
    const r = svg.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * PLAN_W,
      y: ((e.clientY - r.top) / r.height) * PLAN_H,
    };
  }

  function down(e: PointerEvent<SVGGElement>, t: Table) {
    if (e.button !== 0) return;
    const guest = (e.target as Element).closest<SVGElement>('[data-guest]');
    if (guest && canEdit && !placing) {
      onGuestDown(guest.dataset.guest!, t.id, e);
      return;
    }
    const p = toMeters(e);
    drag.current = {
      id: t.id,
      dx: p.x - t.posX,
      dy: p.y - t.posY,
      x0: e.clientX,
      y0: e.clientY,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent<SVGGElement>) {
    const d = drag.current;
    if (!d) {
      const guest = (e.target as Element).closest<SVGElement>('[data-guest]');
      onHover(
        guest && e.pointerType === 'mouse'
          ? { guestId: guest.dataset.guest!, x: e.clientX, y: e.clientY }
          : null,
      );
      return;
    }
    if (!canEdit || placing) return;
    // Un temblor de la mano al tocar no es mover la mesa.
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return;
    d.moved = true;
    const p = toMeters(e);
    setMoving({ id: d.id, ...clampPos(p.x - d.dx, p.y - d.dy) });
  }

  function up(t: Table) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved && moving) onMove(t.id, moving.x, moving.y);
    else onSelect(t.id);
    setMoving(null);
  }

  function key(e: KeyboardEvent, t: Table) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(t.id);
      return;
    }
    const step = {
      ArrowLeft: [-0.5, 0],
      ArrowRight: [0.5, 0],
      ArrowUp: [0, -0.5],
      ArrowDown: [0, 0.5],
    }[e.key];
    if (!step || !canEdit) return;
    e.preventDefault();
    const p = clampPos(t.posX + step[0], t.posY + step[1]);
    onMove(t.id, p.x, p.y);
  }

  return (
    <div className="overflow-x-auto">
      <svg
        ref={svg}
        viewBox={`0 0 ${PLAN_W * PX} ${PLAN_H * PX}`}
        className="bg-secondary/50 w-full min-w-[640px] rounded-xl border select-none"
        role="group"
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
        {tables.map((t) => {
          const guests = byTable.get(t.id) ?? [];
          const at = moving?.id === t.id ? moving : { x: t.posX, y: t.posY };
          return (
            <g
              key={t.id}
              data-table={t.id}
              transform={`translate(${at.x * PX} ${at.y * PX})`}
              className="cursor-pointer touch-none"
              role="button"
              tabIndex={0}
              aria-pressed={t.id === selectedId}
              aria-label={`${t.name}, ${guests.length} de ${t.seats}`}
              onKeyDown={(e) => key(e, t)}
              onPointerDown={(e) => down(e, t)}
              onPointerMove={move}
              onPointerLeave={() => onHover(null)}
              onPointerUp={() => up(t)}
              onPointerCancel={() => {
                drag.current = null;
                setMoving(null);
              }}
            >
              <TableDrawing
                t={t}
                guests={guests}
                on={t.id === selectedId || t.id === overId || placing}
                over={t.id === overId}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function TableDrawing({
  t,
  guests,
  on,
  over,
}: {
  t: Table;
  guests: SeatGuest[];
  on: boolean;
  over: boolean;
}) {
  const { w, h } = tableSize(t);
  const seated = chairs(t, guests);
  // En una mesa larga puesta de pie el nombre no cabe a lo ancho.
  const upright =
    w > h &&
    Math.abs((t.rotation % 180) / 90) > 0.5 &&
    Math.abs((t.rotation % 180) / 90) < 1.5;
  const top = {
    strokeDasharray: t.freeSeating ? '5 4' : undefined,
    className: cn(
      'stroke-2',
      over ? 'fill-primary-soft' : 'fill-card',
      on ? 'stroke-primary' : 'stroke-border',
    ),
  };
  return (
    <>
      <g transform={`rotate(${t.rotation})`}>
        {seatPositions(t).map((s, i) => {
          const g = seated[i];
          const need = g && needOf(g);
          return (
            <g
              key={i}
              data-guest={g?.id}
              aria-label={g && guestName(g)}
              transform={`translate(${s.x * PX} ${s.y * PX}) rotate(${-t.rotation})`}
            >
              <circle
                r={9}
                className={g ? 'fill-primary' : 'fill-card stroke-border'}
                style={
                  need && need !== 'none'
                    ? { fill: NEED_COLOR[need] }
                    : undefined
                }
                strokeWidth={1.5}
              />
              {need && need !== 'none' && (
                <text
                  textAnchor="middle"
                  dy={4}
                  className="text-[12px] font-extrabold"
                  fill={need === 'severe' ? '#fff' : '#1f1b1a'}
                >
                  {need === 'severe' ? '!' : '•'}
                </text>
              )}
            </g>
          );
        })}
        {t.shape === 'ROUND' ? (
          <circle r={(w / 2) * PX} {...top} />
        ) : (
          <rect
            x={(-w / 2) * PX}
            y={(-h / 2) * PX}
            width={w * PX}
            height={h * PX}
            rx={6}
            {...top}
          />
        )}
      </g>
      <g transform={upright ? 'rotate(-90)' : undefined}>
        <text
          textAnchor="middle"
          dy={-2}
          className="fill-foreground text-[13px] font-bold"
        >
          {t.name}
        </text>
        <text
          textAnchor="middle"
          dy={13}
          className={cn(
            'text-[12px] font-semibold',
            guests.length >= t.seats
              ? 'fill-success'
              : underMin(t, guests.length)
                ? 'fill-warning'
                : 'fill-muted-foreground',
          )}
        >
          {guests.length}/{t.seats}
        </text>
      </g>
    </>
  );
}
