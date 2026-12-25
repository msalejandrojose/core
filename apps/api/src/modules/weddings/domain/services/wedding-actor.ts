// Quién es el usuario dentro de la herramienta de bodas y qué puede ver.
//
// Cuatro perfiles sobre el mismo `User` (ver el comentario del schema):
// - Organizador: permiso sobre la sección `weddings` (roles de IAM). Según su
//   rol ve todas las bodas o solo las que coordina, y cada área (invitados,
//   dinero, fincas, mensajes, equipo) puede tener otro nivel: ver
//   `PlannerArea` y los roles de `team.ts`.
// - Finca: miembro de una o varias fincas. Ve sus fincas y las bodas que se
//   celebran en ellas, sin importes de la pareja.
// - Novios: vinculados a su boda. Ven solo la suya.
// - Catering: miembro de un proveedor de catering. No entra en `canSeeWedding`
//   ni en `weddingScopeOf`: tiene sus propias rutas (`caterer.ts`) con lo que
//   hace falta en cocina de las bodas que le asignan, y nada más.
//
// Un mismo usuario puede tener varios perfiles (p. ej. el admin probando como
// finca); la vista por defecto la elige el front con `primaryProfile`.

import {
  SPECIAL_RULES,
  WEDDING_SPECIAL_KEYS,
  type WeddingSpecial,
} from './specials';

export type WeddingProfile = 'PLANNER' | 'VENUE' | 'COUPLE' | 'CATERER';
/** Vistas con asistente y recordatorios: el catering solo consulta. */
export type AssistantView = Exclude<WeddingProfile, 'CATERER'>;
export type VenueMemberRole = 'MANAGER' | 'STAFF';

/**
 * Áreas del organizador, cada una con su subsección de IAM bajo `weddings`
 * (`weddings.guests`, `weddings.finance`…). `weddings` es la base: bodas,
 * tareas, cronograma, documentos, menús y operativa.
 */
export type PlannerArea =
  | 'weddings'
  | 'guests'
  | 'finance'
  | 'venues'
  | 'messages'
  | 'team';
export type AccessLevel = 'NONE' | 'READ' | 'WRITE';

export interface PlannerAccess {
  /** Nivel base sobre `weddings`: es organizador si al menos lee. */
  read: boolean;
  write: boolean;
  /**
   * Nivel por área cuando el rol lo cambia. Un área que no aparece usa el
   * nivel base. Sin `areas`, el organizador tiene el nivel base en todo.
   */
  areas?: Partial<Record<PlannerArea, AccessLevel>>;
  /**
   * Si está, solo ve estas bodas (las que coordina o en las que colabora).
   * Sin él, todas.
   */
  onlyWeddingIds?: string[];
  /** Permisos especiales que le han quitado (ver `specials.ts`). */
  blocked?: WeddingSpecial[];
}

export interface WeddingActor {
  userId: string;
  planner: PlannerAccess;
  venues: { venueId: string; role: VenueMemberRole }[];
  coupleWeddingIds: string[];
  /** Proveedores de catering en cuyo equipo está. */
  catererIds?: string[];
}

/** Filtro de bodas visibles: todas, o las de unas fincas o ids concretos. */
export type WeddingScope =
  | { all: true }
  | { all: false; venueIds: string[]; weddingIds: string[] };

export function profilesOf(actor: WeddingActor): WeddingProfile[] {
  const out: WeddingProfile[] = [];
  if (actor.planner.read) out.push('PLANNER');
  if (actor.venues.length) out.push('VENUE');
  if (actor.coupleWeddingIds.length) out.push('COUPLE');
  if (actor.catererIds?.length) out.push('CATERER');
  return out;
}

export function primaryProfile(actor: WeddingActor): WeddingProfile | null {
  return profilesOf(actor)[0] ?? null;
}

const RANK: Record<AccessLevel, number> = { NONE: 0, READ: 1, WRITE: 2 };

/** Nivel del organizador en un área, sin mirar de qué boda se trata. */
export function plannerLevel(
  actor: WeddingActor,
  area: PlannerArea,
): AccessLevel {
  const p = actor.planner;
  if (!p.read) return 'NONE';
  return p.areas?.[area] ?? (p.write ? 'WRITE' : 'READ');
}

/** ¿El organizador lleva esta boda? (todas, o solo las suyas según el rol). */
export function plannerCovers(actor: WeddingActor, weddingId: string): boolean {
  const p = actor.planner;
  if (!p.read) return false;
  return !p.onlyWeddingIds || p.onlyWeddingIds.includes(weddingId);
}

/** ¿Ve todas las bodas, también las que no coordina? */
export function plannerSeesAll(actor: WeddingActor): boolean {
  return actor.planner.read && !actor.planner.onlyWeddingIds;
}

/**
 * Permiso del organizador en un área. Con `weddingId`, además tiene que
 * llevar esa boda; sin él (o `null`) es una acción que no es de una boda,
 * como el catálogo de proveedores.
 */
export function plannerCan(
  actor: WeddingActor,
  area: PlannerArea,
  need: 'READ' | 'WRITE',
  weddingId?: string | null,
): boolean {
  if (RANK[plannerLevel(actor, area)] < RANK[need]) return false;
  return weddingId == null || plannerCovers(actor, weddingId);
}

/**
 * Permiso especial del organizador: el nivel que pide en su área, y que no se
 * lo hayan quitado.
 */
export function plannerMay(
  actor: WeddingActor,
  special: WeddingSpecial,
  weddingId?: string | null,
): boolean {
  const { area, level } = SPECIAL_RULES[special];
  return (
    !actor.planner.blocked?.includes(special) &&
    plannerCan(actor, area, level, weddingId)
  );
}

export interface PlannerPermissions {
  allWeddings: boolean;
  /** Las bodas que lleva; `null` si las ve todas. */
  weddingIds: string[] | null;
  areas: Record<PlannerArea, AccessLevel>;
  specials: Record<WeddingSpecial, boolean>;
}

/** Lo que el front necesita para enseñar u ocultar menús y botones. */
export function plannerPermissions(actor: WeddingActor): PlannerPermissions {
  const areas = {} as Record<PlannerArea, AccessLevel>;
  for (const a of [
    'weddings',
    'guests',
    'finance',
    'venues',
    'messages',
    'team',
  ] as PlannerArea[])
    areas[a] = plannerLevel(actor, a);
  const allWeddings = plannerSeesAll(actor);
  const own = actor.planner.read ? (actor.planner.onlyWeddingIds ?? []) : [];
  const specials = Object.fromEntries(
    WEDDING_SPECIAL_KEYS.map((k) => [k, plannerMay(actor, k)]),
  ) as Record<WeddingSpecial, boolean>;
  return {
    allWeddings,
    weddingIds: allWeddings ? null : own,
    areas,
    specials,
  };
}

export function weddingScopeOf(actor: WeddingActor): WeddingScope {
  if (plannerSeesAll(actor)) return { all: true };
  const own = actor.planner.read ? (actor.planner.onlyWeddingIds ?? []) : [];
  return {
    all: false,
    venueIds: actor.venues.map((v) => v.venueId),
    weddingIds: [...new Set([...actor.coupleWeddingIds, ...own])],
  };
}

export function venueRoleOf(
  actor: WeddingActor,
  venueId: string,
): VenueMemberRole | null {
  return actor.venues.find((v) => v.venueId === venueId)?.role ?? null;
}

export function canSeeVenue(actor: WeddingActor, venueId: string): boolean {
  return (
    plannerCan(actor, 'venues', 'READ') || venueRoleOf(actor, venueId) !== null
  );
}

/** Editar la ficha y los espacios: organizador con escritura o gerente de la finca. */
export function canEditVenue(actor: WeddingActor, venueId: string): boolean {
  return (
    plannerCan(actor, 'venues', 'WRITE') ||
    venueRoleOf(actor, venueId) === 'MANAGER'
  );
}

export function canSeeWedding(
  actor: WeddingActor,
  wedding: { id: string; venueId: string | null },
): boolean {
  if (plannerCovers(actor, wedding.id)) return true;
  if (actor.coupleWeddingIds.includes(wedding.id)) return true;
  return (
    wedding.venueId !== null && venueRoleOf(actor, wedding.venueId) !== null
  );
}

/**
 * Importes de la pareja (presupuesto, paquete): los ven el organizador y los
 * propios novios, nunca la finca.
 */
export function canSeeWeddingAmounts(
  actor: WeddingActor,
  weddingId: string,
): boolean {
  return (
    plannerCan(actor, 'finance', 'READ', weddingId) ||
    actor.coupleWeddingIds.includes(weddingId)
  );
}

/** "Finca El Olivar" → "finca-el-olivar". */
export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 150);
}

/** Título por defecto de una boda: "Lucía & Marcos". */
export function weddingTitle(partnerA: string, partnerB: string): string {
  return `${partnerA.trim()} & ${partnerB.trim()}`;
}

export const WEDDING_STATUSES = [
  'INQUIRY',
  'BOOKED',
  'CELEBRATED',
  'CLOSED',
  'CANCELLED',
] as const;
export type WeddingStatus = (typeof WEDDING_STATUSES)[number];
