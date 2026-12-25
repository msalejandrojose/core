// Catering con cuenta propia, separado de la finca.
//
// Ve solo las bodas confirmadas que le asignan, y de ellas lo que hace falta
// para cocinar y servir: cuántos son, menús, alergias, mesas y horarios. Las
// secciones le llegan cuando los novios las entregan; antes solo sabe que
// están en borrador.
//
// Lo que ha visto se guarda aparte de lo que ha visto la finca: si la finca da
// por vista una alergia nueva, al catering le tiene que seguir saliendo.

import {
  changesOf,
  type DeliveryChange,
  type DeliveryData,
  type DeliveryFact,
  type DeliveryKind,
} from './deliveries';
import { addDays, localDate } from './reminders';
import type { WeddingActor, WeddingStatus } from './wedding-actor';

/** Categoría de proveedor que puede tener cuenta. */
export const CATERING_CATEGORY = 'catering';

/** Días después de la boda en los que aún la ve: luego ya no le hace falta. */
export const CATERER_ACCESS_DAYS = 7;

export const CATERER_WEDDING_STATUSES: WeddingStatus[] = [
  'BOOKED',
  'CELEBRATED',
];

export type CatererSectionStatus = 'DRAFT' | 'NEW' | 'CHANGED' | 'SEEN';
export const CATERER_SECTION_STATUSES: CatererSectionStatus[] = [
  'DRAFT',
  'NEW',
  'CHANGED',
  'SEEN',
];

/** Primer día de boda que todavía ve, "YYYY-MM-DD". */
export function catererSince(now: Date): string {
  return addDays(localDate(now), -CATERER_ACCESS_DAYS);
}

/** ¿El usuario es del catering de esta boda, y todavía le toca verla? */
export function catererCanOpen(
  actor: WeddingActor,
  w: {
    caterer: { id: string } | null;
    status: WeddingStatus;
    date: Date | null;
  },
  now: Date,
): boolean {
  if (!w.caterer || !actor.catererIds?.includes(w.caterer.id)) return false;
  return inCatererWindow(w, now);
}

/** ¿Es una boda que su catering puede ver ahora mismo? */
export function inCatererWindow(
  w: { status: WeddingStatus; date: Date | null },
  now: Date,
): boolean {
  if (!CATERER_WEDDING_STATUSES.includes(w.status)) return false;
  return !w.date || w.date.toISOString().slice(0, 10) >= catererSince(now);
}

/**
 * Cómo está una sección para el catering. Una vez entregada ya no vuelve a
 * borrador: si la reabren sigue viéndola, con lo que cambie (`reopened`).
 */
export function catererSection(
  kind: DeliveryKind,
  delivery: {
    deliveredAt: Date | null;
    snapshot: DeliveryFact[] | null;
  } | null,
  seen: DeliveryFact[] | null,
  data: DeliveryData,
): {
  status: CatererSectionStatus;
  reopened: boolean;
  changes: DeliveryChange[];
} {
  if (!delivery?.snapshot)
    return { status: 'DRAFT', reopened: false, changes: [] };
  const reopened = !delivery.deliveredAt;
  if (!seen) return { status: 'NEW', reopened, changes: [] };
  const changes = changesOf(kind, seen, data);
  return { status: changes.length ? 'CHANGED' : 'SEEN', reopened, changes };
}
