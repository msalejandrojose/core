import type { KitchenSheet, Seating } from './api';

export const NO_TABLE = 'Sin mesa';

export const DIET_LABEL = {
  VEGETARIAN: 'Vegetariano',
  VEGAN: 'Vegano',
  PESCATARIAN: 'Pescetariano',
} as const;

type Adaptation = KitchenSheet['adaptations'][number];

export interface TableRow {
  id: string | null;
  name: string;
  /** Quien viene o aún no ha dicho que no. */
  people: number;
  pending: number;
  /** Por menú, en el orden de `k.menus`. */
  menus: number[];
  /** Sin contar a los bebés, que no llevan. */
  withoutMenu: number;
  needs: string;
  /** Alguna alergia grave en la mesa. */
  severe: boolean;
}

/** Orden de sala: la presidencial primero y luego por número. */
export function sortTables(tables: Seating['tables']): Seating['tables'] {
  return [...tables].sort(
    (a, b) =>
      Number(b.isHeadTable) - Number(a.isHeadTable) ||
      (a.number ?? 999) - (b.number ?? 999) ||
      a.name.localeCompare(b.name, 'es', { numeric: true }),
  );
}

/** Lo de una persona en pocas palabras, sin su nombre. */
function needsOf(a: Adaptation): string[] {
  const out = a.allergens.map((x) => (a.severeAllergy ? `${x}, GRAVE` : x));
  if (a.severeAllergy && !out.length) out.push('alergia GRAVE sin concretar');
  if (a.diet) out.push(DIET_LABEL[a.diet].toLowerCase());
  if (a.isPregnant) out.push('embarazo');
  return out.length ? out : ['con indicaciones'];
}

/** Cuántos menús de cada van a cada mesa y qué hay que tener en cuenta. */
export function tableSummary(
  k: KitchenSheet,
  seating: Seating,
): { rows: TableRow[]; total: TableRow } {
  const needs = new Map(k.adaptations.map((a) => [a.guestId, a]));
  const coming = seating.guests.filter((g) => g.rsvpStatus !== 'DECLINED');
  const known = new Set(k.menus.map((m) => m.id));
  const tables = sortTables(seating.tables);
  const ids = new Set(tables.map((t) => t.id));

  const row = (
    id: string | null,
    name: string,
    guests: typeof coming,
  ): TableRow => {
    const count = new Map<string, number>();
    const mine = guests.flatMap((g) => needs.get(g.id) ?? []);
    for (const x of mine.flatMap(needsOf))
      count.set(x, (count.get(x) ?? 0) + 1);
    return {
      id,
      name,
      people: guests.length,
      pending: guests.filter((g) => g.rsvpStatus === 'PENDING').length,
      menus: k.menus.map((m) => guests.filter((g) => g.menuId === m.id).length),
      withoutMenu: guests.filter(
        (g) => !known.has(g.menuId ?? '') && g.ageGroup !== 'BABY',
      ).length,
      needs: [...count]
        // Lo grave, delante.
        .sort(
          ([a], [b]) =>
            Number(b.includes('GRAVE')) - Number(a.includes('GRAVE')),
        )
        .map(([label, n]) => `${n} ${label}`)
        .join(' · '),
      severe: mine.some((a) => a.severeAllergy),
    };
  };

  const rows = tables.map((t) =>
    row(
      t.id,
      t.name,
      coming.filter((g) => g.tableId === t.id),
    ),
  );
  const loose = coming.filter((g) => !ids.has(g.tableId ?? ''));
  if (loose.length) rows.push(row(null, NO_TABLE, loose));
  const total = row(null, 'Total', coming);
  const people = coming.filter((g) => needs.has(g.id)).length;
  total.needs = people
    ? `${people} ${people === 1 ? 'persona' : 'personas'} con necesidades`
    : '';
  return { rows, total };
}
