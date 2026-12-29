import type { PointerEvent, Ref } from 'react';
import type { SeatGuest, Table } from './api';

// Lo común a las dos vistas del plano (2D y 3D): medidas en metros, sillas y
// qué significa cada color.

export const PLAN_W = 30;
export const PLAN_H = 20;

export type Need = 'none' | 'diet' | 'severe';

export const needOf = (
  g: Pick<SeatGuest, 'hasDiet' | 'severeAllergy'>,
): Need => (g.severeAllergy ? 'severe' : g.hasDiet ? 'diet' : 'none');

/**
 * Colores fijos, iguales en 2D y 3D y con cualquier rol o tema: el del rol
 * queda para quien no tiene nada especial.
 */
export const NEED_COLOR: Record<Exclude<Need, 'none'>, string> = {
  diet: '#E8A33D',
  severe: '#D62F24',
};

export type TableForm = Pick<Table, 'shape' | 'seats'>;

/** Largo de mesa por persona. */
const PLACE = 0.65;

export function tableSize(t: TableForm) {
  if (t.shape === 'ROUND') {
    const d = Math.max(1.2, 0.9 + t.seats * 0.13);
    return { w: d, h: d };
  }
  if (t.shape === 'SQUARE') {
    const side = Math.max(1.1, Math.ceil(t.seats / 4) * PLACE + 0.3);
    return { w: side, h: side };
  }
  const long = Math.max(1.8, Math.ceil(t.seats / 2) * PLACE);
  return { w: long, h: t.shape === 'IMPERIAL' ? 1.3 : 0.9 };
}

export interface SeatPosition {
  /** Metros desde el centro de la mesa. */
  x: number;
  y: number;
  /** Hacia dónde queda el respaldo. */
  nx: number;
  ny: number;
}

/** Posición de cada silla; la silla `n` es la posición `n - 1`. */
export function seatPositions(t: TableForm): SeatPosition[] {
  const { w, h } = tableSize(t);
  const gap = 0.3;
  if (t.shape === 'ROUND') {
    return Array.from({ length: t.seats }, (_, i) => {
      const a = (i / t.seats) * Math.PI * 2 - Math.PI / 2;
      const nx = Math.cos(a);
      const ny = Math.sin(a);
      return { x: nx * (w / 2 + gap), y: ny * (w / 2 + gap), nx, ny };
    });
  }
  const side = (n: number, nx: number, ny: number) =>
    Array.from({ length: n }, (_, i) => {
      const along = ((nx ? h : w) * (i + 0.5)) / n - (nx ? h : w) / 2;
      return nx
        ? { x: nx * (w / 2 + gap), y: along, nx, ny }
        : { x: along, y: ny * (h / 2 + gap), nx, ny };
    });
  // La cuadrada reparte entre los cuatro lados; las largas, entre dos.
  const sides: [number, number][] =
    t.shape === 'SQUARE'
      ? [
          [0, -1],
          [0, 1],
          [-1, 0],
          [1, 0],
        ]
      : [
          [0, -1],
          [0, 1],
        ];
  return sides.flatMap(([nx, ny], i) =>
    side(
      Math.floor(t.seats / sides.length) + (i < t.seats % sides.length ? 1 : 0),
      nx,
      ny,
    ),
  );
}

/** Primer hueco del plano que no pisa otra mesa. */
export function freeSpot(tables: Pick<Table, 'posX' | 'posY'>[]) {
  for (const start of [3, 5.25])
    for (let y = start; y <= PLAN_H - 2; y += 4.5)
      for (let x = start; x <= PLAN_W - 2; x += 4.5)
        if (tables.every((t) => Math.hypot(t.posX - x, t.posY - y) > 3))
          return { posX: x, posY: y };
  return { posX: PLAN_W / 2, posY: PLAN_H / 2 };
}

/**
 * Quién sale en cada silla. En una mesa de sitio libre la silla no significa
 * nada: se van llenando por orden.
 */
export function chairs(t: Pick<Table, 'seats'>, guests: SeatGuest[]) {
  const out: (SeatGuest | undefined)[] = Array.from({ length: t.seats });
  const loose: SeatGuest[] = [];
  for (const g of guests) {
    if (g.seatNumber && g.seatNumber <= t.seats && !out[g.seatNumber - 1])
      out[g.seatNumber - 1] = g;
    else loose.push(g);
  }
  for (const g of loose) {
    const i = out.indexOf(undefined);
    if (i >= 0) out[i] = g;
  }
  return out;
}

/** Con alguien sentado, pero menos de los que pide la mesa. */
export const underMin = (t: Pick<Table, 'minSeats'>, seated: number) =>
  t.minSeats !== null && seated > 0 && seated < t.minSeats;

export interface PlanHit {
  tableId: string;
  /** Persona que hay justo ahí, si la hay. */
  guestId: string | null;
}

export interface PlanHandle {
  /** Qué hay en ese punto de la pantalla. */
  hit(clientX: number, clientY: number): PlanHit | null;
}

export interface PlanProps {
  ref: Ref<PlanHandle>;
  tables: Table[];
  byTable: Map<string, SeatGuest[]>;
  selectedId: string | null;
  /** Mesa sobre la que se está soltando a alguien. */
  overId: string | null;
  /** Hay alguien elegido y falta tocar su mesa. */
  placing: boolean;
  canEdit: boolean;
  onSelect: (tableId: string) => void;
  onMove: (tableId: string, posX: number, posY: number) => void;
  /** Pulsa sobre una persona: puede ser un arrastre o un toque. */
  onGuestDown: (guestId: string, tableId: string, e: PointerEvent) => void;
  onHover: (at: { guestId: string; x: number; y: number } | null) => void;
}

export const clampPos = (x: number, y: number) => ({
  x: round(Math.max(1, Math.min(PLAN_W - 1, x))),
  y: round(Math.max(1, Math.min(PLAN_H - 1, y))),
});

const round = (n: number) => Math.round(n * 10) / 10;
