// Equipo de la empresa organizadora: roles y permisos por área.
//
// Cada área del organizador es una subsección de IAM bajo `weddings`, así
// que se configuran con los permisos de rol de siempre (y se pueden afinar
// desde Ajustes avanzados). Una subsección sin permiso propio hereda el de
// `weddings`. `weddings.all` decide si ve todas las bodas o solo las suyas
// (las que coordina o en las que está en el equipo).
//
// Los cuatro roles fijos los crea el seed de bodas. `organizador` es el rol
// que ya existía y pasa a ser el de Administrador.

import type { AccessLevel, PlannerArea } from './wedding-actor';

/** Subsección de IAM de cada área (`weddings` es la base). */
export const AREA_SECTIONS: Record<PlannerArea, string> = {
  weddings: 'weddings',
  guests: 'weddings.guests',
  finance: 'weddings.finance',
  venues: 'weddings.venues',
  messages: 'weddings.messages',
  team: 'weddings.team',
};

/** Con al menos lectura aquí, ve todas las bodas; si no, solo las suyas. */
export const ALL_WEDDINGS_SECTION = 'weddings.all';

export const PLANNER_AREAS = Object.keys(AREA_SECTIONS) as PlannerArea[];

export const TEAM_ROLE_CODES = [
  'organizador',
  'bodas-coordinacion',
  'bodas-finanzas',
  'bodas-colaborador',
] as const;
export type TeamRoleCode = (typeof TEAM_ROLE_CODES)[number];

export function isTeamRole(code: string): code is TeamRoleCode {
  return (TEAM_ROLE_CODES as readonly string[]).includes(code);
}

export interface TeamRoleDef {
  code: TeamRoleCode;
  name: string;
  description: string;
  /** Ve todas las bodas o solo las que coordina o lleva. */
  allWeddings: boolean;
  areas: Record<PlannerArea, AccessLevel>;
}

/** La matriz de la pantalla Equipo y permisos del prototipo. */
export const TEAM_ROLES: TeamRoleDef[] = [
  {
    code: 'organizador',
    name: 'Administrador',
    description: 'Todo: bodas, dinero, fincas y el equipo.',
    allWeddings: true,
    areas: {
      weddings: 'WRITE',
      guests: 'WRITE',
      finance: 'WRITE',
      venues: 'WRITE',
      messages: 'WRITE',
      team: 'WRITE',
    },
  },
  {
    code: 'bodas-coordinacion',
    name: 'Coordinación',
    description:
      'Lleva sus bodas de principio a fin; el dinero y las fincas, solo verlos.',
    allWeddings: false,
    areas: {
      weddings: 'WRITE',
      guests: 'WRITE',
      finance: 'READ',
      venues: 'READ',
      messages: 'WRITE',
      team: 'NONE',
    },
  },
  {
    code: 'bodas-finanzas',
    name: 'Finanzas',
    description: 'Presupuestos, pagos y facturas de todas las bodas.',
    allWeddings: true,
    areas: {
      weddings: 'READ',
      guests: 'NONE',
      finance: 'WRITE',
      venues: 'READ',
      messages: 'NONE',
      team: 'NONE',
    },
  },
  {
    code: 'bodas-colaborador',
    name: 'Colaborador externo',
    description: 'Ve las bodas en las que colabora y habla con los novios.',
    allWeddings: false,
    areas: {
      weddings: 'READ',
      guests: 'READ',
      finance: 'NONE',
      venues: 'NONE',
      messages: 'WRITE',
      team: 'NONE',
    },
  },
];

export function teamRole(code: string): TeamRoleDef | undefined {
  return TEAM_ROLES.find((r) => r.code === code);
}

/**
 * Permisos de rol por sección que guarda el seed: `weddings` con el nivel
 * base, y cada subsección solo cuando cambia respecto a la base (así lo que
 * se ajuste en `weddings` se hereda).
 */
export function roleSectionLevels(
  role: TeamRoleDef,
): { section: string; level: AccessLevel }[] {
  const base = role.areas.weddings;
  const out = [{ section: AREA_SECTIONS.weddings, level: base }];
  for (const area of PLANNER_AREAS) {
    if (area === 'weddings') continue;
    if (role.areas[area] !== base)
      out.push({ section: AREA_SECTIONS[area], level: role.areas[area] });
  }
  if (!role.allWeddings)
    out.push({ section: ALL_WEDDINGS_SECTION, level: 'NONE' });
  return out;
}

/** Nombre visible de una persona del equipo. */
export function personName(p: {
  firstName: string | null;
  lastName: string | null;
  email: string;
}): string {
  const n = [p.firstName, p.lastName].filter(Boolean).join(' ').trim();
  return n || p.email;
}
