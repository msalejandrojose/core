import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { daysUntil, parseDay, shortDay } from './format';
import type { Tone } from './ui';
import { useLoad } from './use-load';

export type Deliveries = components['schemas']['DeliveriesDto'];
export type Delivery = components['schemas']['DeliveryDto'];
export type DeliveryKind = Delivery['kind'];
export type DeliveryChange = components['schemas']['DeliveryChangeDto'];

export function useDeliveries(weddingId: string | undefined) {
  return useLoad<Deliveries>(weddingId, () =>
    apiClient.GET('/weddings/{id}/deliveries', {
      params: { path: { id: weddingId! } },
    }),
  );
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export const DELIVERY: Record<
  DeliveryKind,
  {
    title: string;
    what: string;
    /** `missing` y `who`: a dónde ir cuando falta alguien. */
    link: { to: string; label: string; missing: string; who: string };
    /** Qué hacer si no hay nada que entregar. */
    first?: string;
    progress: (d: number, total: number) => string;
    missing: (n: number) => string;
  }
> = {
  GUESTS: {
    title: 'Invitados',
    what: 'Quién viene, para contar cubiertos.',
    link: {
      to: '/tabs/invitados',
      label: 'Ver invitados',
      missing: '/tabs/invitados?ver=PENDING',
      who: 'Ver quién falta',
    },
    progress: (d, t) => `${d} de ${t} han confirmado`,
    missing: (n) => `${plural(n, 'persona', 'personas')} sin responder`,
  },
  MENUS: {
    title: 'Menús',
    what: 'Qué come cada persona.',
    link: {
      to: '/tabs/invitados',
      label: 'Ver menús',
      missing: '/tabs/invitados?ver=NOMENU',
      who: 'Elegir uno a uno',
    },
    first: 'Primero repartid los menús o elegidlos uno a uno.',
    progress: (d, t) => `${d} de ${t} tienen menú (sin contar bebés)`,
    missing: (n) => `${plural(n, 'persona', 'personas')} sin menú`,
  },
  ALLERGIES: {
    title: 'Alergias',
    what: 'Lo que cocina tiene que evitar o adaptar.',
    link: {
      to: '/tabs/invitados',
      label: 'Revisar alergias',
      missing: '/tabs/invitados?ver=PENDING',
      who: 'Ver quién falta',
    },
    progress: (d, t) => `${d} de ${t} han respondido`,
    missing: (n) =>
      `${plural(n, 'persona', 'personas')} sin responder: aún no sabéis si tienen alergias`,
  },
  TABLES: {
    title: 'Mesas',
    what: 'Dónde se sienta cada persona.',
    link: {
      to: '/tabs/home/mesas',
      label: 'Ver mesas',
      missing: '/tabs/home/mesas',
      who: 'Sentar a los que faltan',
    },
    first: 'Primero sentad a alguien en una mesa.',
    progress: (d, t) => `${d} de ${t} tienen mesa (sin contar bebés)`,
    missing: (n) => `${plural(n, 'persona', 'personas')} sin mesa`,
  },
};

export function deliveryPill(d: Delivery): { tone: Tone; label: string } {
  if (d.status === 'LATE') return { tone: 'plum', label: 'Fuera de plazo' };
  if (d.reopened) return { tone: 'neutral', label: 'Reabierto' };
  if (d.status === 'CHANGED')
    return {
      tone: 'amber',
      label: plural(d.changes.length, 'cambio', 'cambios'),
    };
  if (d.status === 'DELIVERED') return { tone: 'green', label: 'Entregado' };
  return { tone: 'neutral', label: 'Pendiente' };
}

/** "Antes del jueves 17 dic · quedan 5 días" */
export function deadline(d: Delivery): string {
  if (!d.dueDate) return 'Sin fecha límite';
  const n = daysUntil(d.dueDate);
  if (n < 0) return `Era para el ${shortDay(d.dueDate)}`;
  if (n === 0) return 'El plazo acaba hoy';
  const weekday = parseDay(d.dueDate).toLocaleDateString('es-ES', {
    weekday: 'long',
  });
  return `Hasta el ${weekday} ${shortDay(d.dueDate)} · ${n === 1 ? 'queda 1 día' : `quedan ${n} días`}`;
}

/** Pista del inicio: lo más urgente primero. */
export function deliveriesHint(data: Deliveries | null): {
  text: string;
  hot: boolean;
} {
  if (!data) return { text: '…', hot: false };
  const open = data.items.filter(
    (i) => i.status === 'TODO' || i.status === 'LATE',
  );
  const late = open.filter((i) => i.status === 'LATE').length;
  if (late) return { text: `${late} fuera de plazo`, hot: true };
  if (!open.length) return { text: 'Todo entregado', hot: false };
  const next = open
    .filter((i) => i.dueDate)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0];
  if (!next) return { text: `${open.length} por entregar`, hot: false };
  return {
    text: `${DELIVERY[next.kind].title}, antes del ${shortDay(next.dueDate)}`,
    hot: daysUntil(next.dueDate!) <= 7,
  };
}

export function changeText(c: DeliveryChange): string {
  if (!c.before) return `Ahora: ${c.after}`;
  return `Antes: ${c.before}. Ahora: ${c.after}`;
}
