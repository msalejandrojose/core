// Quién es el usuario dentro de la herramienta de bodas y qué puede ver.
//
// Tres perfiles sobre el mismo `User` (ver el comentario del schema):
// - Organizador: permiso sobre la sección `weddings` (roles de IAM). Ve todo.
// - Finca: miembro de una o varias fincas. Ve sus fincas y las bodas que se
//   celebran en ellas, sin importes de la pareja.
// - Novios: vinculados a su boda. Ven solo la suya.
//
// Un mismo usuario puede tener varios perfiles (p. ej. el admin probando como
// finca); la vista por defecto la elige el front con `primaryProfile`.

export type WeddingProfile = 'PLANNER' | 'VENUE' | 'COUPLE';
export type VenueMemberRole = 'MANAGER' | 'STAFF';

export interface WeddingActor {
  userId: string;
  planner: { read: boolean; write: boolean };
  venues: { venueId: string; role: VenueMemberRole }[];
  coupleWeddingIds: string[];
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
  return out;
}

export function primaryProfile(actor: WeddingActor): WeddingProfile | null {
  return profilesOf(actor)[0] ?? null;
}

export function weddingScopeOf(actor: WeddingActor): WeddingScope {
  if (actor.planner.read) return { all: true };
  return {
    all: false,
    venueIds: actor.venues.map((v) => v.venueId),
    weddingIds: actor.coupleWeddingIds,
  };
}

export function venueRoleOf(
  actor: WeddingActor,
  venueId: string,
): VenueMemberRole | null {
  return actor.venues.find((v) => v.venueId === venueId)?.role ?? null;
}

export function canSeeVenue(actor: WeddingActor, venueId: string): boolean {
  return actor.planner.read || venueRoleOf(actor, venueId) !== null;
}

/** Editar la ficha y los espacios: organizador con escritura o gerente de la finca. */
export function canEditVenue(actor: WeddingActor, venueId: string): boolean {
  return actor.planner.write || venueRoleOf(actor, venueId) === 'MANAGER';
}

export function canSeeWedding(
  actor: WeddingActor,
  wedding: { id: string; venueId: string | null },
): boolean {
  if (actor.planner.read) return true;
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
  return actor.planner.read || actor.coupleWeddingIds.includes(weddingId);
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
