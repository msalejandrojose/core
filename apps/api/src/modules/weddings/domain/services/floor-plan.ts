import type { TableShape } from './menus';

// Medidas del plano, en metros. Son las mismas con las que lo dibuja el panel
// (apps/backoffice/src/features/bodas/catering/plan.ts): si cambian allí, aquí
// también, o el papel no se parecerá a la pantalla.

export interface PlanTable {
  shape: TableShape;
  seats: number;
}

const PLACE = 0.65;

export function tableSize(t: PlanTable): { w: number; h: number } {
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

/** Dónde va cada silla desde el centro de la mesa; la silla `n` es la `n - 1`. */
export function seatPositions(t: PlanTable): { x: number; y: number }[] {
  const { w, h } = tableSize(t);
  const gap = 0.3;
  if (t.shape === 'ROUND')
    return Array.from({ length: t.seats }, (_, i) => {
      const a = (i / t.seats) * Math.PI * 2 - Math.PI / 2;
      return {
        x: Math.cos(a) * (w / 2 + gap),
        y: Math.sin(a) * (w / 2 + gap),
      };
    });
  const sides: [number, number][] = [
    [0, -1],
    [0, 1],
    ...(t.shape === 'SQUARE'
      ? ([
          [-1, 0],
          [1, 0],
        ] as [number, number][])
      : []),
  ];
  return sides.flatMap(([nx, ny], i) => {
    const n =
      Math.floor(t.seats / sides.length) + (i < t.seats % sides.length ? 1 : 0);
    return Array.from({ length: n }, (_, k) => {
      const length = nx ? h : w;
      const along = (length * (k + 0.5)) / n - length / 2;
      return nx
        ? { x: nx * (w / 2 + gap), y: along }
        : { x: along, y: ny * (h / 2 + gap) };
    });
  });
}

/** Quién sale en cada silla; sin número, en la primera libre. */
export function chairs<G extends { seatNumber: number | null }>(
  seats: number,
  guests: G[],
): (G | null)[] {
  const out: (G | null)[] = Array.from({ length: seats }, () => null);
  const loose: G[] = [];
  for (const g of guests) {
    if (g.seatNumber && g.seatNumber <= seats && !out[g.seatNumber - 1])
      out[g.seatNumber - 1] = g;
    else loose.push(g);
  }
  for (const g of loose) {
    const i = out.indexOf(null);
    if (i >= 0) out[i] = g;
  }
  return out;
}
