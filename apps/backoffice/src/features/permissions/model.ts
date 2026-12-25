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

/** Lo puesto a mano en un rol o en un usuario, por id de sección. */
export type Grants = Readonly<Record<string, PermissionLevel>>;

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

export type Subject =
  /** Un rol: `parents` es la cadena de su rol padre. */
  | { kind: 'role'; parents: RoleChain }
  /** Un usuario, con la cadena de cada uno de sus roles. */
  | { kind: 'user'; roles: RoleChain[] };

/** Lo que tendría en la sección si no llevara nada puesto en ella. */
export function inherited(
  c: Catalog,
  subject: Subject,
  own: Grants,
  id: string,
): Inherited {
  const path = pathOf(c, id);
  for (const s of path.slice(1))
    if (own[s.id]) return { rank: RANK[own[s.id]], from: s };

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
  own: Grants,
  id: string,
): Rank {
  const max = c.sections.get(id)?.max ?? 3;
  const rank = own[id] ? RANK[own[id]] : inherited(c, subject, own, id).rank;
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
  own: Grants,
  p: Special,
): SpecialState {
  const off = rankOf(c, subject, own, p.sectionId) < p.needs;
  const blockedBy = specialBlockedBy(subject, p.id);
  const allowed = own[p.id] ? own[p.id] !== 'NONE' : !blockedBy;
  return { off, on: !off && allowed, blockedBy };
}

// ── Cambios ──────────────────────────────────────────────────────────────

/** Lo tocado sin guardar. `null`, quitar lo puesto y volver a heredar. */
export type Changes = Readonly<Record<string, PermissionLevel | null>>;

export function applyChanges(saved: Grants, changes: Changes): Grants {
  const out: Record<string, PermissionLevel> = { ...saved };
  for (const [id, level] of Object.entries(changes)) {
    if (level) out[id] = level;
    else delete out[id];
  }
  return out;
}

/** Solo lo que de verdad cambia: apagar y volver a encender no es nada. */
export function realChanges(saved: Grants, changes: Changes) {
  return Object.entries(changes)
    .filter(([id, level]) => (saved[id] ?? null) !== level)
    .map(([sectionId, level]) => ({ sectionId, level }));
}

/**
 * Qué guardar al dejar la sección en `rank`. En un rol, si coincide con lo que
 * hereda no se guarda nada, para que siga a su grupo. En un usuario sí: ha
 * elegido fijarlo.
 */
export function levelFor(
  c: Catalog,
  subject: Subject,
  own: Grants,
  id: string,
  rank: Rank,
): PermissionLevel | null {
  if (subject.kind === 'user') return LEVEL[rank];
  const max = c.sections.get(id)?.max ?? 3;
  const inh = Math.min(inherited(c, subject, own, id).rank, max);
  return inh === rank ? null : LEVEL[rank];
}

export function specialLevelFor(
  subject: Subject,
  id: string,
  on: boolean,
): PermissionLevel | null {
  if (!on) return 'NONE';
  if (subject.kind === 'role' && !specialBlockedBy(subject, id)) return null;
  return 'READ';
}

export const needsRank = (level: PermissionLevel) => RANK[level];
