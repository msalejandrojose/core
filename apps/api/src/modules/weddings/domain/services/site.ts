// La web de cada boda: su dirección y hasta cuándo eligen menú los invitados.
// Reglas puras, sin Nest ni Prisma.

import { dueDateOf } from './deliveries';
import type { GuestAgeGroup, RsvpStatus } from './guests';
import type { MenuKind } from './menus';
import { localDate } from './reminders';
import { slugify } from './wedding-actor';

export const SITE_STYLES = ['PLUM', 'OLIVE', 'NIGHT'] as const;
export type SiteStyle = (typeof SITE_STYLES)[number];
export const SITE_ACCESS = ['ANYONE', 'GUESTS'] as const;
export type SiteAccess = (typeof SITE_ACCESS)[number];

export const MAX_SITE_PHOTOS = 30;
export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
export const MAX_SLUG = 60;
const MIN_SLUG = 3;

/** «Lucía» y «Marcos» → «lucia-y-marcos». */
export function defaultSlug(partnerA: string, partnerB: string): string {
  const slug = slugify(`${partnerA} y ${partnerB}`)
    .slice(0, MAX_SLUG - 5)
    .replace(/-+$/, '');
  return slug.length >= MIN_SLUG ? slug : 'nuestra-boda';
}

/** Lo que escriben los novios, limpio; `null` si no queda una dirección. */
export function cleanSlug(value: string): string | null {
  const slug = slugify(value).slice(0, MAX_SLUG).replace(/-+$/, '');
  return slug.length >= MIN_SLUG ? slug : null;
}

/** Quien puede entrar tiene su enlace o su cuenta. */
export function siteUrl(
  config: { get<T>(key: string): T | undefined },
  slug: string,
): string {
  const rsvp = config.get<string>('RSVP_PUBLIC_URL');
  const base = rsvp
    ? new URL(rsvp).origin
    : (config.get<string>('APP_URL') ?? '');
  return `${base}/boda/${slug}`;
}

export interface MenuPicking {
  /** Último día para elegir, entero; `null` si no hay fecha de boda. */
  until: string | null;
  open: boolean;
}

/**
 * Hasta cuándo eligen: la fecha que ponen los novios o el día en que hay que
 * entregar los menús a la finca. Una vez entregados, se cierra.
 */
export function menuPicking(
  site: { guestsPickMenu: boolean; menuDeadline: Date | null },
  delivery: { dueDate: Date | null; deliveredAt: Date | null } | undefined,
  weddingDate: Date | null,
  now = new Date(),
): MenuPicking {
  const until = dueDateOf(
    'MENUS',
    site.menuDeadline ?? delivery?.dueDate ?? null,
    weddingDate,
  );
  return {
    until,
    open:
      site.guestsPickMenu &&
      !delivery?.deliveredAt &&
      (until === null || localDate(now) <= until),
  };
}

/** Los menús entre los que elige una persona: el infantil es de los niños. */
export function menusFor<T extends { kind: MenuKind; isActive: boolean }>(
  guest: { ageGroup: GuestAgeGroup; rsvpStatus: RsvpStatus },
  menus: T[],
): T[] {
  if (guest.rsvpStatus !== 'ATTENDING' || guest.ageGroup === 'BABY') return [];
  return menus.filter(
    (m) => m.isActive && (m.kind !== 'CHILD' || guest.ageGroup === 'CHILD'),
  );
}

export const normalEmail = (email: string) => email.trim().toLowerCase();
