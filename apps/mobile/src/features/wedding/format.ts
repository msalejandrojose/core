const LOCALE = 'es-ES';

/** "2026-12-12" → Date local (sin saltos por zona horaria). */
export function parseDay(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function daysUntil(value: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((parseDay(value).getTime() - today.getTime()) / 86_400_000);
}

/** "12 dic" */
export function shortDay(value: string | null | undefined): string {
  if (!value) return 'Sin fecha';
  return parseDay(value).toLocaleDateString(LOCALE, {
    day: 'numeric',
    month: 'short',
  });
}

/** "12 de diciembre de 2026" */
export function longDay(value: string): string {
  return parseDay(value).toLocaleDateString(LOCALE, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** "Antes del lunes 7", "Vence hoy", "Venció el 30 nov" */
export function dueLabel(value: string | null | undefined): string {
  if (!value) return 'Sin fecha';
  const d = daysUntil(value);
  if (d === 0) return 'Vence hoy';
  if (d < 0) return `Venció el ${shortDay(value)}`;
  if (d <= 7)
    return `Antes del ${parseDay(value).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric' })}`;
  return `Antes del ${shortDay(value)}`;
}

export function euros(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '—';
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function hour(iso: string): string {
  return new Date(iso).toLocaleTimeString(LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString(LOCALE, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function personName(p: {
  firstName?: string | null;
  lastName?: string | null;
  email: string;
}): string {
  return [p.firstName, p.lastName].filter(Boolean).join(' ') || p.email;
}

/** Mensaje de error de la API (`{ message }`) o el de reserva. */
export function apiMessage(error: unknown, fallback: string): string {
  const m = (error as { message?: unknown } | null | undefined)?.message;
  return typeof m === 'string' && m.trim() ? m : fallback;
}
