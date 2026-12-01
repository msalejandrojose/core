/** Calendario del mes de Hoy: puro, sin red. Los días van como `YYYY-MM-DD`. */

/** Primer día (`YYYY-MM-01`) del mes de un día. */
export const monthStart = (day: string) => `${day.slice(0, 7)}-01`;

/** Primer día del mes anterior o siguiente. */
export function shiftMonth(first: string, delta: number): string {
  const d = new Date(`${first}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + delta, 1);
  return d.toISOString().slice(0, 10);
}

/** Los días de un mes con los huecos de la primera semana (lunes primero): null = hueco. */
export function monthCells(first: string): (string | null)[] {
  const d = new Date(`${first}T12:00:00Z`);
  const lead = (d.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return [...Array.from({ length: lead }, () => null), ...Array.from({ length: count }, (_, i) => `${first.slice(0, 8)}${String(i + 1).padStart(2, '0')}`)];
}

/**
 * Al cambiar de mes se queda el mismo número de día (el 31 de enero pasa al 28
 * de febrero) y nunca se pasa de hoy.
 */
export function dayInMonth(first: string, from: string, today: string): string {
  const last = Number(shiftMonth(first, 1).slice(8, 10)) === 1 ? new Date(Date.UTC(Number(first.slice(0, 4)), Number(first.slice(5, 7)), 0)).getUTCDate() : 28;
  const day = `${first.slice(0, 8)}${String(Math.min(Number(from.slice(8, 10)), last)).padStart(2, '0')}`;
  return day > today ? today : day;
}
