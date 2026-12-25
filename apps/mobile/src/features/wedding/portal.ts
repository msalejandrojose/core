import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { useLoad } from './use-load';

export type Portal = components['schemas']['PortalSettingsDto'];
export type PortalPatch = components['schemas']['UpdatePortalDto'];
export type PortalText =
  | 'dressCode'
  | 'transport'
  | 'lodging'
  | 'gifts'
  | 'other';

export function usePortal(weddingId: string | undefined) {
  return useLoad<Portal>(weddingId, () =>
    apiClient.GET('/weddings/{id}/guest-portal', {
      params: { path: { id: weddingId! } },
    }),
  );
}

export function savePortal(weddingId: string, body: PortalPatch) {
  return apiClient.PATCH('/weddings/{id}/guest-portal', {
    params: { path: { id: weddingId } },
    body,
  });
}

export const PORTAL_TEXTS: {
  key: PortalText;
  title: string;
  /** Cabecera de la ficha, si el título no cabe. */
  short?: string;
  /** Qué escribir, y quién lo ve si no lo ven todos. */
  hint: string;
  placeholder: string;
}[] = [
  {
    key: 'dressCode',
    title: 'Cómo vestir',
    hint: 'Etiqueta, y lo que convenga saber del sitio.',
    placeholder: 'Cóctel. La ceremonia es en césped: mejor tacón ancho.',
  },
  {
    key: 'transport',
    title: 'Autobús y transporte',
    short: 'Autobús',
    hint: 'De dónde sale, a qué hora y cuándo vuelve. También si hay aparcamiento.',
    placeholder:
      'Autobús a las 17:15 desde la plaza Mayor. Vuelta a las 1:00 y a las 4:00.',
  },
  {
    key: 'lodging',
    title: 'Dónde dormir',
    hint: 'Hoteles cerca, y si tenéis un precio acordado.',
    placeholder: 'Hotel Centro, a 10 minutos. Decid que venís a la boda.',
  },
  {
    key: 'gifts',
    title: 'Regalo',
    hint: 'Solo lo ve quien ha confirmado que viene. Si ponéis la cuenta, podrán copiarla.',
    placeholder: 'Vuestra compañía es el mejor regalo. Si aun así queréis…',
  },
  {
    key: 'other',
    title: 'Otras cosas',
    hint: 'Niños, fotos, mascotas… lo que os pregunten siempre.',
    placeholder: 'Habrá cuidadora para los peques durante la cena.',
  },
];

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** Lo que conviene saber antes de enseñar el menú. */
export function menuNote(p: Portal): string {
  if (!p.menus) return 'Aún no hay menús.';
  const missing = [
    p.withoutMenu &&
      `${plural(p.withoutMenu, 'persona que viene está', 'personas que vienen están')} sin menú: verán «Menú por confirmar».`,
    p.menusWithoutDishes &&
      `${plural(p.menusWithoutDishes, 'menú aún no tiene', 'menús aún no tienen')} platos: verán «Platos por confirmar».`,
  ].filter(Boolean);
  if (missing.length) return missing.join(' ');
  return 'Cada persona ve el suyo, con los alérgenos y sin precios.';
}

const digits = (v: string) => v.replace(/\D/g, '').length;

/** Lo mismo que pide la API. */
export const validPhone = (v: string) =>
  /^\+?[\d\s().-]+$/.test(v.trim()) && digits(v) >= 6 && digits(v) <= 15;

export function tablesNote(p: Portal): string {
  if (!p.tables) return 'Aún no hay mesas.';
  if (p.attending && p.withoutTable)
    return `${plural(p.withoutTable, 'persona que viene está', 'personas que vienen están')} sin sitio: verán «Mesa por asignar».`;
  return 'Cada persona ve el nombre de la suya.';
}

/** Resumen para la portada. */
export function portalHint(p: Portal | null): string {
  if (!p) return 'Su enlace';
  const shown = [p.showMenu && 'menú', p.showTables && 'mesas'].filter(Boolean);
  if (shown.length) return `Ya ven ${shown.join(' y ')}`;
  const something =
    p.moments.some((m) => m.visible) ||
    !!p.contactPhone ||
    PORTAL_TEXTS.some((t) => p[t.key]);
  return something ? 'Mesa y menú, ocultos' : 'Por rellenar';
}
