// Lo legal mínimo de Unaly: textos con versiones que se aceptan al entrar,
// cuánto se guardan los datos de una boda y las peticiones de los invitados.
//
// Nada obliga ni borra hasta que un administrador lo decide: sin versión
// publicada no se pide aceptar, y sin plazo elegido no hay borrado automático.

import { DEFAULT_HOSTING } from './legal-texts';
import { addDays } from './reminders';
import { plannerCan, plannerSeesAll, type WeddingActor } from './wedding-actor';

export const LEGAL_KINDS = [
  'TERMS',
  'PRIVACY',
  'NOTICE',
  'DPA',
  'RETENTION',
] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];

/** Los que hay que aceptar para entrar. */
export const ACCEPTED_KINDS: LegalKind[] = ['TERMS', 'PRIVACY'];

/** Con cuántos días se avisa de un cambio en los que hay que aceptar. */
export const NOTICE_DAYS = 30;

/** ¿Vale ya esta versión, o solo está anunciada? */
export function inForce(
  d: { publishedAt: Date | null; effectiveAt: Date | null },
  now = new Date(),
): boolean {
  return d.publishedAt !== null && (!d.effectiveAt || d.effectiveAt <= now);
}

export const LEGAL_TITLES: Record<LegalKind, string> = {
  TERMS: 'Condiciones de uso',
  PRIVACY: 'Política de privacidad',
  NOTICE: 'Aviso legal',
  DPA: 'Acuerdo de encargo de tratamiento',
  RETENTION: 'Conservación y borrado de datos',
};

/** Plazos que se pueden elegir para el borrado automático. */
export const RETENTION_OPTIONS = [30, 90, 365] as const;
/** Al activar o acortar el plazo, nada se borra antes de estos días. */
export const RETENTION_GRACE_DAYS = 7;

export interface LegalSettings {
  ownerName: string | null;
  taxId: string | null;
  address: string | null;
  privacyEmail: string | null;
  jurisdiction: string | null;
  hosting: string | null;
  retentionDays: number | null;
  retentionSince: Date | null;
}

export const EMPTY_SETTINGS: LegalSettings = {
  ownerName: null,
  taxId: null,
  address: null,
  privacyEmail: null,
  jurisdiction: null,
  hosting: null,
  retentionDays: null,
  retentionSince: null,
};

/** Administrar lo legal: quien lleva el equipo y ve todas las bodas. */
export function canManageLegal(actor: WeddingActor): boolean {
  return plannerCan(actor, 'team', 'WRITE') && plannerSeesAll(actor);
}

export function retentionText(days: number): string {
  return days === 365 ? '1 año' : `${days} días`;
}

/** Hueco del texto → dato del titular, con el nombre que ve el administrador. */
const HOLES: Record<
  string,
  { label: string; value: (s: LegalSettings) => string | null }
> = {
  titular: { label: 'Razón social', value: (s) => s.ownerName },
  nif: { label: 'NIF', value: (s) => s.taxId },
  domicilio: { label: 'Domicilio', value: (s) => s.address },
  email: { label: 'Email de privacidad', value: (s) => s.privacyEmail },
  tribunales: { label: 'Juzgados y tribunales', value: (s) => s.jurisdiction },
  alojamiento: {
    label: 'Dónde se alojan los datos',
    value: (s) => s.hosting?.trim() || DEFAULT_HOSTING,
  },
  conservacion: {
    label: 'Plazo de borrado',
    value: (s) =>
      s.retentionDays === null ? null : retentionText(s.retentionDays),
  },
};

const HOLE_RE = /\{\{\s*([a-z]+)\s*\}\}/g;

/** Rellena los huecos. Los que faltan salen como [Nombre] y en `missing`. */
export function fillLegalText(
  source: string,
  settings: LegalSettings,
): { text: string; missing: string[] } {
  const missing = new Set<string>();
  const text = source.replace(HOLE_RE, (_, key: string) => {
    const hole = HOLES[key];
    const value = hole?.value(settings)?.trim();
    if (value) return value;
    const label = hole?.label ?? key;
    missing.add(label);
    return `[${label}]`;
  });
  return { text, missing: [...missing] };
}

export interface LegalBlock {
  type: 'HEADING' | 'PARAGRAPH' | 'ITEM';
  text: string;
}

/**
 * Texto en bloques, para pintarlo igual en la web, el panel y la app sin
 * meter HTML. Cada línea es un bloque: "## " es un título, "- " un punto y
 * el resto, párrafos.
 */
export function legalBlocks(text: string): LegalBlock[] {
  const out: LegalBlock[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('## '))
      out.push({ type: 'HEADING', text: line.slice(3).trim() });
    else if (line.startsWith('- '))
      out.push({ type: 'ITEM', text: line.slice(2).trim() });
    else out.push({ type: 'PARAGRAPH', text: line });
  }
  return out;
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Día ("YYYY-MM-DD") en que se borran los datos de una boda, o `null` si no
 * toca. Cuenta desde la boda; si está en la papelera, desde que se retiró.
 */
export function eraseDayOf(
  w: { date: Date | null; deletedAt: Date | null; dataErasedAt: Date | null },
  s: Pick<LegalSettings, 'retentionDays' | 'retentionSince'>,
): string | null {
  if (s.retentionDays === null) return null;
  if (w.dataErasedAt && !w.deletedAt) return null;
  const base = w.deletedAt ?? w.date;
  if (!base) return null;
  const day = addDays(isoDay(base), s.retentionDays);
  const floor = s.retentionSince
    ? addDays(isoDay(s.retentionSince), RETENTION_GRACE_DAYS)
    : null;
  return floor && floor > day ? floor : day;
}

/** Un mes para contestar (art. 12.3 del RGPD). */
export function requestDueDate(from: Date): Date {
  const d = new Date(`${isoDay(from)}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + 1);
  // 31 de enero + 1 mes = último día de febrero, no 3 de marzo.
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d;
}
