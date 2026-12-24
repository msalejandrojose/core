import type { WeddingStatus } from './api';

const LOCALE = 'es-ES';

/** "2027-05-08" → Date local a mediodía (evita saltos de día por zona horaria). */
export function parseDay(value: string): Date {
  return new Date(value.includes('T') ? value : `${value}T12:00:00`);
}

/** "8 may 2027" */
export function formatDay(value: string | null | undefined): string {
  if (!value) return 'Sin fecha';
  return parseDay(value).toLocaleDateString(LOCALE, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** "sábado, 8 de mayo de 2027" */
export function formatDayLong(value: string | null | undefined): string {
  if (!value) return 'Sin fecha';
  const s = parseDay(value).toLocaleDateString(LOCALE, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  return new Date(value).toLocaleString(LOCALE, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Días desde hoy hasta la fecha (negativo si ya pasó). */
export function daysUntil(value: string | null | undefined): number | null {
  if (!value) return null;
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  return Math.round((parseDay(value).getTime() - today.getTime()) / 86_400_000);
}

/** Céntimos → "48.500 €" */
export function formatEuros(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '—';
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function personName(p: {
  firstName?: string | null;
  lastName?: string | null;
  email: string;
}): string {
  return [p.firstName, p.lastName].filter(Boolean).join(' ') || p.email;
}

export function initials(text: string): string {
  const parts = text.replace(/&/g, ' ').split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

export type Tone = 'plum' | 'green' | 'amber' | 'blue' | 'neutral';

export const TONE_CLASSES: Record<Tone, string> = {
  plum: 'bg-primary-soft text-primary',
  green: 'bg-success-soft text-success',
  amber: 'bg-warning-soft text-warning',
  blue: 'bg-info-soft text-info',
  neutral: 'bg-secondary text-body',
};

export const STATUS_META: Record<WeddingStatus, { label: string; tone: Tone }> =
  {
    INQUIRY: { label: 'Solicitud', tone: 'blue' },
    BOOKED: { label: 'Confirmada', tone: 'green' },
    CELEBRATED: { label: 'Celebrada', tone: 'neutral' },
    CLOSED: { label: 'Cerrada', tone: 'neutral' },
    CANCELLED: { label: 'Cancelada', tone: 'plum' },
  };

export const WEDDING_STATUSES: WeddingStatus[] = [
  'INQUIRY',
  'BOOKED',
  'CELEBRATED',
  'CLOSED',
  'CANCELLED',
];
