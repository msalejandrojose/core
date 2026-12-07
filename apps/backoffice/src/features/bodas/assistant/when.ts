/** "Hoy · 18:40", "Ayer", "lun 30 nov" (con hora si `withTime`). */
export function when(value: string, withTime = false): string {
  const d = new Date(value);
  const now = new Date();
  const day = (x: Date) => x.toDateString();
  const time = new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  const t = new Date(now);
  t.setDate(now.getDate() + 1);
  if (day(d) === day(now)) return `Hoy · ${time}`;
  if (day(d) === day(y)) return withTime ? `Ayer · ${time}` : 'Ayer';
  if (day(d) === day(t)) return `Mañana · ${time}`;
  const date = new Intl.DateTimeFormat('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(d);
  return withTime ? `${date} · ${time}` : date;
}
