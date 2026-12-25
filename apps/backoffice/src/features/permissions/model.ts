import type { PermissionLevel } from '@core/shared-types';

// Mismas reglas que `resolve-permission.use-case.ts` en la API, para enseñar
// de dónde sale cada permiso antes de guardar. Si cambian allí, cambian aquí.

/** 0 sin acceso, 1 ver, 2 editar, 3 borrar. */
export type Rank = 0 | 1 | 2 | 3;

export interface Section {
  id: string;
  code: string;
  name: string;
  help: string;
  parentId: string | null;
  /** Hasta dónde llega: en un apartado sin borrado, no se ofrece. */
  max: Rank;
}

export interface Special {
  id: string;
  code: string;
  name: string;
  /** La sección a la que pertenece y lo que hay que poder hacer en ella. */
  sectionId: string;
  needs: Rank;
}

export interface Catalog {
  sections: Map<string, Section>;
  specials: Special[];
  /** Los de la izquierda: la raíz y lo que cuelga de ella. */
  groups: Section[];
}

/** Lo puesto a mano en un rol, por id de sección: el nivel exacto. */
export type Grants = Readonly<Record<string, PermissionLevel>>;

/**
 * Lo puesto a mano aquí: hasta `level` está aceptado, lo que pase de `max` está
 * denegado y lo de en medio se hereda. En un rol son iguales.
 */
export interface Grant {
  level: PermissionLevel;
  max: PermissionLevel | null;
}
export type Own = Readonly<Record<string, Grant>>;

/** Un rol con lo que hereda de su rol padre: `[él, su padre, …]`. */
export type RoleChain = { id: string; name: string; grants: Grants }[];

const RANK: Record<PermissionLevel, Rank> = {
  NONE: 0,
  READ: 1,
  WRITE: 2,
  DELETE: 3,
  // Ninguna ruta lo pide aparte: para quien lo ve, es poder hacerlo todo.
  ADMIN: 3,
};
const LEVEL: PermissionLevel[] = ['NONE', 'READ', 'WRITE', 'DELETE'];

export const VERBS = ['', 'Ver', 'Editar', 'Borrar'] as const;
const WORDS = ['sin acceso', 'ver', 'ver y editar', 'ver, editar y borrar'];

/** Un sí o no: no hay nada que editar en «todas las bodas». */
export const isYesNo = (s: Section) => s.code === 'weddings.all';

export function levelWord(s: Section, rank: Rank): string {
  if (isYesNo(s)) return rank ? 'sí' : 'no';
  return WORDS[Math.min(rank, s.max)];
}

export function childrenOf(c: Catalog, id: string): Section[] {
  return [...c.sections.values()].filter((s) => s.parentId === id);
}

/** Las filas de un grupo: él mismo y todo lo que cuelga de él. */
export function rowsOf(c: Catalog, group: Section): Section[] {
  // La raíz es solo el punto de partida: lo demás tiene su propio grupo.
  if (!group.parentId && c.groups[0]?.id === group.id) return [group];
  const below = (s: Section): Section[] => [
    s,
    ...childrenOf(c, s.id).flatMap(below),
  ];
  return below(group);
}

export const specialsOf = (c: Catalog, sectionId: string) =>
  c.specials.filter((p) => p.sectionId === sectionId);

/** La sección y sus antecesoras, de cerca a lejos. */
function pathOf(c: Catalog, id: string): Section[] {
  const path: Section[] = [];
  let s = c.sections.get(id);
  while (s && !path.includes(s)) {
    path.push(s);
    s = s.parentId ? c.sections.get(s.parentId) : undefined;
  }
  return path;
}

export interface Inherited {
  rank: Rank;
  /** De qué sección lo toma, si no es de un rol. */
  from?: Section;
  /** De qué rol lo toma. */
  role?: string;
  /** Ese rol lo prohíbe, y manda sobre los demás. */
  blocked?: boolean;
}

/** Lo que da un rol: primero lo suyo, de cerca a lejos; luego su padre. */
function fromChain(
  chain: RoleChain,
  path: Section[],
): { rank: Rank; from: Section; role: string } | null {
  for (const role of chain)
    for (const s of path) {
      const level = role.grants[s.id];
      if (level) return { rank: RANK[level], from: s, role: role.name };
    }
  return null;
}

const clamp = (rank: Rank, g: Grant): Rank => {
  const up = Math.max(rank, RANK[g.level]);
  return (g.max ? Math.min(up, RANK[g.max]) : up) as Rank;
};

export type Subject =
  /** Un rol: `parents` es la cadena de su rol padre. */
  | { kind: 'role'; parents: RoleChain }
  /** Un usuario, con la cadena de cada uno de sus roles. */
  | { kind: 'user'; roles: RoleChain[] };

/** Lo que tendría en la sección si no llevara nada puesto en ella. */
export function inherited(
  c: Catalog,
  subject: Subject,
  own: Own,
  id: string,
): Inherited {
  const path = pathOf(c, id);
  let got = fromRoles(subject, path);
  // Lo puesto aquí en las secciones de arriba, de lejos a cerca.
  for (const s of path.slice(1).reverse()) {
    const g = own[s.id];
    if (!g) continue;
    const rank = clamp(got.rank, g);
    if (rank !== got.rank || g.level === g.max) got = { rank, from: s };
  }
  return got;
}

function fromRoles(subject: Subject, path: Section[]): Inherited {
  if (subject.kind === 'role') {
    const got = fromChain(subject.parents, path);
    return got
      ? { rank: got.rank, role: got.role }
      : { rank: 0, from: path[1] };
  }
  let best: Inherited | null = null;
  for (const chain of subject.roles) {
    const got = fromChain(chain, path);
    if (!got) continue;
    if (got.rank === 0) return { rank: 0, role: chain[0].name, blocked: true };
    if (!best || got.rank > best.rank)
      best = { rank: got.rank, role: chain[0].name };
  }
  return best ?? { rank: 0 };
}

export function rankOf(
  c: Catalog,
  subject: Subject,
  own: Own,
  id: string,
): Rank {
  const max = c.sections.get(id)?.max ?? 3;
  const inh = inherited(c, subject, own, id).rank;
  const rank = own[id] ? clamp(inh, own[id]) : inh;
  return Math.min(rank, max) as Rank;
}

/** El rol que quita un permiso especial, si alguno lo hace. */
export function specialBlockedBy(subject: Subject, id: string): string | null {
  const chains = subject.kind === 'role' ? [subject.parents] : subject.roles;
  for (const chain of chains) {
    const first = chain.find((r) => r.grants[id]);
    if (first?.grants[id] === 'NONE')
      return subject.kind === 'role' ? first.name : chain[0].name;
  }
  return null;
}

export interface SpecialState {
  /** Sin este nivel en su sección no se puede tener. */
  off: boolean;
  on: boolean;
  blockedBy: string | null;
}

export function specialState(
  c: Catalog,
  subject: Subject,
  own: Own,
  p: Special,
): SpecialState {
  const off = rankOf(c, subject, own, p.sectionId) < p.needs;
  const blockedBy = specialBlockedBy(subject, p.id);
  const allowed = own[p.id] ? own[p.id].level !== 'NONE' : !blockedBy;
  return { off, on: !off && allowed, blockedBy };
}

// ── Tres estados ─────────────────────────────────────────────────────────

/** En un usuario, cada cosa por separado. */
export type Tri = 'deny' | 'inherit' | 'allow';

export function triOf(grant: Grant | undefined, r: Rank): Tri {
  if (!grant) return 'inherit';
  if (RANK[grant.level] >= r) return 'allow';
  return grant.max && RANK[grant.max] < r ? 'deny' : 'inherit';
}

/**
 * Deja `r` en ese estado. Editar no existe sin ver: aceptar arrastra a lo que
 * hace falta antes, denegar a lo que viene después, y heredar quita lo que lo
 * contradiga a los dos lados.
 */
export function withTri(
  s: Section,
  grant: Grant | undefined,
  r: Rank,
  tri: Tri,
): Grant | null {
  // Aceptado hasta `up`, denegado desde `down`.
  let up: number = grant ? RANK[grant.level] : 0;
  let down: number = grant?.max ? RANK[grant.max] + 1 : 4;
  up = tri === 'allow' ? Math.max(up, r) : Math.min(up, r - 1);
  down = tri === 'deny' ? Math.min(down, r) : Math.max(down, r + 1);
  const max = down > s.max ? null : LEVEL[down - 1];
  return up === 0 && !max ? null : { level: LEVEL[up], max };
}

/** Un permiso especial, en un usuario. */
export const specialTri = (grant: Grant | undefined): Tri =>
  !grant ? 'inherit' : grant.level === 'NONE' ? 'deny' : 'allow';

export const specialGrant = (tri: Tri): Grant | null =>
  tri === 'inherit'
    ? null
    : tri === 'allow'
      ? { level: 'READ', max: null }
      : exactly('NONE');

// ── Cambios ──────────────────────────────────────────────────────────────

/** Lo tocado sin guardar. `null`, quitar lo puesto y volver a heredar. */
export type Changes = Readonly<Record<string, Grant | null>>;

/** Justo ese nivel: ni más ni menos. */
export const exactly = (level: PermissionLevel): Grant => ({
  level,
  max: level,
});

export function applyChanges(saved: Own, changes: Changes): Own {
  const out: Record<string, Grant> = { ...saved };
  for (const [id, grant] of Object.entries(changes)) {
    if (grant) out[id] = grant;
    else delete out[id];
  }
  return out;
}

/** Dicen lo mismo, aunque uno deniegue algo que en esa sección no existe. */
function same(s: Section | undefined, a?: Grant, b?: Grant): boolean {
  if (!s || !a || !b) return specialTri(a) === specialTri(b);
  return ([1, 2, 3] as Rank[])
    .filter((r) => r <= s.max)
    .every((r) => triOf(a, r) === triOf(b, r));
}

/** Solo lo que de verdad cambia: apagar y volver a encender no es nada. */
export function realChanges(c: Catalog, saved: Own, changes: Changes) {
  return Object.entries(changes)
    .filter(([id, g]) => !same(c.sections.get(id), saved[id], g ?? undefined))
    .map(([sectionId, g]) => ({
      sectionId,
      level: g?.level ?? null,
      maxLevel: g?.max ?? null,
    }));
}

/**
 * Qué guardar en un rol al dejar la sección en `rank`: si coincide con lo que
 * hereda, nada, para que siga a su grupo.
 */
export function roleGrant(
  c: Catalog,
  subject: Subject,
  own: Own,
  id: string,
  rank: Rank,
): Grant | null {
  const max = c.sections.get(id)?.max ?? 3;
  const inh = Math.min(inherited(c, subject, own, id).rank, max);
  return inh === rank ? null : exactly(LEVEL[rank]);
}

export function roleSpecialGrant(
  subject: Subject,
  id: string,
  on: boolean,
): Grant | null {
  if (!on) return exactly('NONE');
  return specialBlockedBy(subject, id) ? exactly('READ') : null;
}

export const needsRank = (level: PermissionLevel) => RANK[level];
