import type { KitchenSheet, Seating } from './api';
import { formatDayLong } from '../format';
import { workbook, type Cell, type Sheet } from './xlsx';

const AGE = { ADULT: 'Adulto', CHILD: 'Niño/a', BABY: 'Bebé' } as const;
const RSVP = {
  ATTENDING: 'Asiste',
  PENDING: 'Sin responder',
  DECLINED: 'No asiste',
} as const;
const NO_TABLE = 'Sin mesa';

const stamp = (at: Date) =>
  at.toLocaleString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/** Nunca un hueco: un hueco se lee como "no hay que adaptar nada". */
const review = (a: KitchenSheet['adaptations'][number]) =>
  [a.conflicts.join(', '), a.unchecked && `Sin comprobar: ${a.unchecked}`]
    .filter(Boolean)
    .join('. ') || 'Ninguno';

/**
 * Las hojas que usa cocina: por mesa, recuento por menú, alergias y mensajes.
 * Cada una dice de qué boda es y de cuándo son los datos, porque se imprimen.
 */
export function kitchenSheets(
  k: KitchenSheet,
  seating: Seating,
  draft: boolean,
  at: Date,
): Sheet[] {
  const title = [
    k.weddingTitle,
    k.date ? formatDayLong(k.date) : null,
    k.venueName,
    `Datos del ${stamp(at)}`,
    draft ? 'ALERGIAS SIN ENTREGAR: pueden cambiar' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const menus = new Map(k.menus.map((m) => [m.id, m.name]));
  const needs = new Map(k.adaptations.map((a) => [a.guestId, a]));
  const tables = [...seating.tables].sort(
    (a, b) =>
      Number(b.isHeadTable) - Number(a.isHeadTable) ||
      (a.number ?? 999) - (b.number ?? 999) ||
      a.name.localeCompare(b.name, 'es', { numeric: true }),
  );
  const order = new Map(tables.map((t, i) => [t.id, i]));
  const names = new Map(tables.map((t) => [t.id, t.name]));
  const place = (id: string | null) => order.get(id ?? '') ?? tables.length;

  const guests = [...seating.guests].sort(
    (a, b) =>
      place(a.tableId) - place(b.tableId) ||
      (a.seatNumber ?? 999) - (b.seatNumber ?? 999) ||
      a.firstName.localeCompare(b.firstName, 'es'),
  );
  const coming = guests.filter((g) => g.rsvpStatus !== 'DECLINED');
  const count = (rows: typeof guests): Cell[] => {
    const yes = rows.filter((g) => g.rsvpStatus === 'ATTENDING').length;
    return [yes, rows.length - yes, rows.length];
  };
  const isBaby = (g: { ageGroup: string }) => g.ageGroup === 'BABY';
  const byTable: Cell[][] = coming.map((g) => {
    const n = needs.get(g.id);
    return [
      names.get(g.tableId ?? '') ?? NO_TABLE,
      g.tableId ? g.seatNumber : null,
      [g.firstName, g.lastName].filter(Boolean).join(' '),
      g.groupName,
      AGE[g.ageGroup],
      menus.get(g.menuId ?? '') ?? (g.ageGroup === 'BABY' ? '—' : 'Sin menú'),
      n?.allergens.join(', ') ?? null,
      n?.dietaryNotes ?? null,
      n ? review(n) : null,
      RSVP[g.rsvpStatus],
    ];
  });

  return [
    {
      name: 'Por mesa',
      title,
      widths: [16, 7, 26, 24, 10, 20, 26, 30, 32, 14],
      rows: [
        [
          'Mesa',
          'Silla',
          'Invitado',
          'Grupo',
          'Edad',
          'Menú',
          'Alergias',
          'Dieta e indicaciones',
          'Platos a adaptar',
          'Respuesta',
        ],
        ...byTable,
      ],
    },
    {
      name: 'Recuento por menú',
      title,
      widths: [34, 14, 16, 10],
      rows: [
        ['Menú', 'Confirmados', 'Sin responder', 'Total'],
        ...k.menus.map((m): Cell[] => [
          m.name,
          ...count(coming.filter((g) => g.menuId === m.id)),
        ]),
        [
          'Sin menú asignado',
          ...count(
            coming.filter((g) => !menus.has(g.menuId ?? '') && !isBaby(g)),
          ),
        ],
        [
          'Bebés (sin menú)',
          ...count(
            coming.filter((g) => !menus.has(g.menuId ?? '') && isBaby(g)),
          ),
        ],
        ['Total', ...count(coming)],
      ],
    },
    {
      name: 'Alergias',
      title,
      widths: [26, 24, 16, 20, 28, 32, 34, 14],
      rows: [
        [
          'Invitado',
          'Grupo',
          'Mesa',
          'Menú',
          'Alergias',
          'Dieta e indicaciones',
          'Platos a adaptar',
          'Respuesta',
        ],
        ...k.adaptations.map((a): Cell[] => [
          a.name,
          a.groupName,
          a.tableName ?? NO_TABLE,
          a.menuName ?? 'Sin menú',
          a.allergens.join(', '),
          a.dietaryNotes,
          review(a),
          RSVP[a.rsvpStatus],
        ]),
      ],
    },
    ...(k.notes.length
      ? [
          {
            name: 'Mensajes',
            title,
            widths: [30, 90],
            rows: [
              ['Grupo', 'Lo que han escrito al responder'],
              ...k.notes.map((n): Cell[] => [n.groupName, n.note]),
            ],
          },
        ]
      : []),
  ];
}

export function downloadKitchenExcel(
  k: KitchenSheet,
  seating: Seating,
  draft: boolean,
) {
  const at = new Date();
  const blob = new Blob([workbook(kitchenSheets(k, seating, draft, at))], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const title = k.weddingTitle.replace(/[^\p{L}\p{N}]+/gu, '-');
  const two = (n: number) => String(n).padStart(2, '0');
  const when = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}h${two(at.getMinutes())}`;
  a.download = `Cocina-${title}-datos-${when}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
