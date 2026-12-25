import type { KitchenSheet, Seating } from './api';
import { formatDayLong } from '../format';
import {
  DIET_LABEL,
  NO_TABLE,
  sortTables,
  tableSummary,
} from './table-summary';
import { workbook, type Cell, type Sheet } from './xlsx';

const AGE = { ADULT: 'Adulto', CHILD: 'Niño/a', BABY: 'Bebé' } as const;
const RSVP = {
  ATTENDING: 'Asiste',
  PENDING: 'Sin responder',
  DECLINED: 'No asiste',
} as const;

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

const allergy = (a: KitchenSheet['adaptations'][number]) => {
  const names = a.allergens.join(', ');
  return a.severeAllergy ? `GRAVE: ${names || 'sin concretar'}` : names;
};

/**
 * Las hojas que usa cocina: por mesa, recuento por menú, registro alimentario,
 * resumen por mesas y mensajes.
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
  const tables = sortTables(seating.tables);
  const tableOf = new Map(seating.guests.map((g) => [g.id, g.tableId]));
  const summary = tableSummary(k, seating);
  const order = new Map(tables.map((t, i) => [t.id, i]));
  const names = new Map(tables.map((t) => [t.id, t.name]));
  const place = (id: string | null | undefined) =>
    order.get(id ?? '') ?? tables.length;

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
      n ? allergy(n) : null,
      n
        ? [
            n.diet && DIET_LABEL[n.diet],
            n.isPregnant && 'Embarazo',
            n.dietaryNotes,
          ]
            .filter(Boolean)
            .join('. ')
        : null,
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
      // Las columnas de siempre en cocina: una fila por persona con algo.
      name: 'Registro alimentario',
      title,
      widths: [16, 26, 28, 20, 9, 12, 13, 12, 32, 34, 14, 24],
      rows: [
        [
          'Mesa',
          'Nombre',
          'Alergia',
          'Principal',
          'Vegano',
          'Vegetariano',
          'Pescetariano',
          'Embarazada',
          'Notas',
          'Platos a adaptar',
          'Respuesta',
          'Grupo',
        ],
        ...[...k.adaptations]
          .sort(
            (a, b) =>
              place(tableOf.get(a.guestId)) - place(tableOf.get(b.guestId)),
          )
          .map((a): Cell[] => [
            a.tableName ?? NO_TABLE,
            a.name,
            allergy(a),
            a.menuName ?? 'Sin menú',
            a.diet === 'VEGAN' ? 'X' : null,
            a.diet === 'VEGETARIAN' ? 'X' : null,
            a.diet === 'PESCATARIAN' ? 'X' : null,
            a.isPregnant ? 'X' : null,
            a.dietaryNotes,
            review(a),
            RSVP[a.rsvpStatus],
            a.groupName,
          ]),
      ],
    },
    {
      name: 'Resumen por mesas',
      title,
      widths: [18, 10, 14, ...k.menus.map(() => 16), 10, 60],
      rows: [
        [
          'Mesa',
          'Personas',
          'Sin responder',
          ...k.menus.map((m) => m.name),
          'Sin menú',
          'Necesidades',
        ],
        ...[...summary.rows, summary.total].map((r): Cell[] => [
          r.name,
          r.people,
          r.pending,
          ...r.menus,
          r.withoutMenu,
          r.needs,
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
