// Menús, platos y alérgenos (fase 3).
//
// La finca tiene su carta: platos (con sus alérgenos) y menús de catálogo.
// Cada boda copia los menús que elige (WeddingMenu con weddingId) y a cada
// invitado se le asigna uno. Cocina recibe el recuento por menú y la lista
// de adaptaciones (alergias y dietas), con los choques detectados.

import type { GuestDiet } from './diet';
import {
  canEditVenue,
  plannerCan,
  venueRoleOf,
  type WeddingActor,
} from './wedding-actor';

export type DishCourse =
  | 'APPETIZER'
  | 'STARTER'
  | 'MAIN'
  | 'DESSERT'
  | 'CHILDREN'
  | 'OTHER';
export type MenuKind =
  | 'ADULT'
  | 'CHILD'
  | 'VEGETARIAN'
  | 'VEGAN'
  | 'GLUTEN_FREE'
  | 'OTHER';

export const DISH_COURSES: DishCourse[] = [
  'APPETIZER',
  'STARTER',
  'MAIN',
  'DESSERT',
  'CHILDREN',
  'OTHER',
];
export const MENU_KINDS: MenuKind[] = [
  'ADULT',
  'CHILD',
  'VEGETARIAN',
  'VEGAN',
  'GLUTEN_FREE',
  'OTHER',
];

/** La carta de la finca: su gerente o el organizador. */
export function canEditCatalog(actor: WeddingActor, venueId: string): boolean {
  return canEditVenue(actor, venueId);
}

/** Ver la carta: organizador y cualquiera de la finca. */
export function canSeeCatalog(actor: WeddingActor, venueId: string): boolean {
  return (
    plannerCan(actor, 'weddings', 'READ') ||
    venueRoleOf(actor, venueId) !== null
  );
}

/**
 * Menús de una boda (elegir, adaptar, mandar a cocina): organizador o
 * gerente de la finca. Los novios los ven y asignan a sus invitados.
 */
export function canEditWeddingMenus(
  actor: WeddingActor,
  w: { id: string; venueId: string | null },
): boolean {
  const venueId = w.venueId;
  return (
    plannerCan(actor, 'weddings', 'WRITE', w.id) ||
    (venueId !== null && venueRoleOf(actor, venueId) === 'MANAGER')
  );
}

/** Asignar menú y sentar invitados: organizador (área invitados) y novios. */
export function canArrangeGuests(
  actor: WeddingActor,
  weddingId: string,
): boolean {
  return (
    plannerCan(actor, 'guests', 'WRITE', weddingId) ||
    actor.coupleWeddingIds.includes(weddingId)
  );
}

export interface ConflictInput {
  guestAllergenIds: string[];
  menuDishes: { name: string; allergenIds: string[] }[];
}

/** Platos del menú que llevan algún alérgeno del invitado. */
export function allergenConflicts(input: ConflictInput): string[] {
  if (!input.guestAllergenIds.length) return [];
  const mine = new Set(input.guestAllergenIds);
  return input.menuDishes
    .filter((d) => d.allergenIds.some((a) => mine.has(a)))
    .map((d) => d.name);
}

export interface AutoAssignGuest {
  id: string;
  ageGroup: 'ADULT' | 'CHILD' | 'BABY';
  menuId: string | null;
  rsvpStatus: 'PENDING' | 'ATTENDING' | 'DECLINED';
  dietaryNotes: string | null;
  diet: GuestDiet | null;
}

/**
 * Menú por defecto para quien aún no tiene: niños al infantil, bebés sin
 * menú, quien es vegetariano/vegano (o lo pide en sus notas) al menú de ese
 * tipo y el
 * resto al de adultos. No toca a quien ya tiene menú ni a quien no viene.
 */
export function autoAssignMenus(
  guests: AutoAssignGuest[],
  menus: { id: string; kind: MenuKind }[],
): { guestId: string; menuId: string }[] {
  const first = (kind: MenuKind) => menus.find((m) => m.kind === kind)?.id;
  const adult = first('ADULT') ?? menus.find((m) => m.kind !== 'CHILD')?.id;
  const out: { guestId: string; menuId: string }[] = [];
  for (const g of guests) {
    if (g.menuId || g.rsvpStatus === 'DECLINED' || g.ageGroup === 'BABY') {
      continue;
    }
    const notes = (g.dietaryNotes ?? '').toLowerCase();
    let menuId: string | undefined;
    if (g.ageGroup === 'CHILD') menuId = first('CHILD') ?? adult;
    else if (g.diet === 'VEGAN' || (!g.diet && /vegan/.test(notes)))
      menuId = first('VEGAN') ?? first('VEGETARIAN') ?? adult;
    else if (g.diet === 'VEGETARIAN' || (!g.diet && /vegetarian/.test(notes)))
      menuId = first('VEGETARIAN') ?? adult;
    else if (/cel[ií]ac|sin gluten/.test(notes))
      menuId = first('GLUTEN_FREE') ?? adult;
    else menuId = adult;
    if (menuId) out.push({ guestId: g.id, menuId });
  }
  return out;
}

export type TableShape = 'ROUND' | 'RECTANGULAR' | 'IMPERIAL' | 'SQUARE';
