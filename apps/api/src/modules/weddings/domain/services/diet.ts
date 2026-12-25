// Lo que cocina necesita saber de una persona: alergias, dieta, embarazo y
// lo que haya escrito. Es el mismo texto en la lista, la hoja de cocina, los
// emails y los cambios de las entregas.

import type { MenuKind } from './menus';

export type GuestDiet = 'VEGETARIAN' | 'VEGAN' | 'PESCATARIAN';
export const GUEST_DIETS: GuestDiet[] = ['VEGETARIAN', 'VEGAN', 'PESCATARIAN'];

export const DIET_LABEL: Record<GuestDiet, string> = {
  VEGETARIAN: 'Vegetariano',
  VEGAN: 'Vegano',
  PESCATARIAN: 'Pescetariano',
};

export interface DietInfo {
  allergens: { name: string }[];
  /** Alguna de sus alergias es grave: aislar y servir aparte. */
  severeAllergy: boolean;
  diet: GuestDiet | null;
  isPregnant: boolean;
  dietaryNotes: string | null;
}

export function hasNeeds(g: DietInfo): boolean {
  return (
    g.allergens.length > 0 ||
    g.severeAllergy ||
    g.diet !== null ||
    g.isPregnant ||
    !!g.dietaryNotes?.trim()
  );
}

/** Todo en una línea y siempre en el mismo orden; `null` si no hay nada. */
export function dietText(g: DietInfo): string | null {
  const allergens = g.allergens
    .map((a) => a.name)
    .sort((a, b) => a.localeCompare(b))
    .join(', ');
  return (
    [
      g.severeAllergy
        ? `Alergia grave${allergens ? `: ${allergens}` : ''}`
        : allergens,
      g.diet && DIET_LABEL[g.diet],
      g.isPregnant && 'Embarazo',
      g.dietaryNotes?.trim(),
    ]
      .filter(Boolean)
      .join(', ') || null
  );
}

/** Tipos de menú que ya respetan cada dieta sin tener que mirar los platos. */
const FITS: Record<GuestDiet, MenuKind[]> = {
  VEGAN: ['VEGAN'],
  VEGETARIAN: ['VEGETARIAN', 'VEGAN'],
  PESCATARIAN: ['VEGETARIAN', 'VEGAN'],
};

export function menuFitsDiet(diet: GuestDiet | null, kind: MenuKind): boolean {
  return diet === null || FITS[diet].includes(kind);
}
