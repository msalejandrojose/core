import type { components } from '@core/api-client';

type S = components['schemas'];
export type GuestSheet = S['GuestSheetDto'];
export type SheetGroup = GuestSheet['groups'][number];
type GroupInput = S['GuestGroupInputDto'];

/** Personas que caben en una sola invitación. */
export const GROUP_MAX = 40;

/** Lo que se ha cambiado de lo leído; los números son su sitio en la lista. */
export interface SheetChoices {
  side: 'PARTNER_A' | 'PARTNER_B' | 'BOTH';
  removed: ReadonlySet<number>;
  /** Grupos grandes con una sola invitación para todos. */
  whole: ReadonlySet<number>;
  /** Se llaman igual que alguien de la boda y se añaden de todas formas. */
  again: ReadonlySet<number>;
}

export const noChoices: SheetChoices = {
  side: 'BOTH',
  removed: new Set(),
  whole: new Set(),
  again: new Set(),
};

export const toggled = (set: ReadonlySet<number>, i: number) => {
  const next = new Set(set);
  if (!next.delete(i)) next.add(i);
  return next;
};

/** Lo que se va a guardar. */
export function chosenGroups(s: GuestSheet, c: SheetChoices): GroupInput[] {
  return [
    ...s.groups.flatMap(({ split, ...group }, i): GroupInput[] =>
      c.removed.has(i)
        ? []
        : split && !(c.whole.has(i) && (group.guests?.length ?? 0) <= GROUP_MAX)
          ? split
          : [group],
    ),
    ...s.existing.filter((_, i) => c.again.has(i)),
  ].map((g) => ({ ...g, side: c.side }));
}

export const countPeople = (groups: GroupInput[]) =>
  groups.reduce((n, g) => n + (g.guests?.length ?? 0), 0);

/** «1 persona», «230 personas». */
export const many = (n: number, one: string, more = `${one}s`) =>
  `${n} ${n === 1 ? one : more}`;

/** Lo que les falta: se puede completar después. */
export function gaps(groups: GroupInput[]): string[] {
  const silent = groups.filter(
    (g) => !g.contactPhone && !g.contactEmail,
  ).length;
  const unnamed = groups.reduce((n, g) => n + (g.allowedPlusOnes ?? 0), 0);
  return [
    silent &&
      `${many(silent, 'invitación', 'invitaciones')} sin móvil ni email`,
    unnamed && `${many(unnamed, 'acompañante')} sin nombre`,
  ].filter((x): x is string => !!x);
}

const DIET: Record<string, string> = {
  VEGETARIAN: 'vegetariana',
  VEGAN: 'vegana',
  PESCATARIAN: 'pescetariana',
};

/** Lo que se ha leído de sus alergias y su dieta. */
export const needsOf = (g: {
  diet?: string | null;
  dietaryNotes?: string | null;
  severeAllergy?: boolean;
}) =>
  [
    g.severeAllergy && 'GRAVE',
    g.diet && `Dieta ${DIET[g.diet]}`,
    g.dietaryNotes,
  ]
    .filter(Boolean)
    .join(', ');
