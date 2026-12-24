import type { components } from '@core/api-client';

type Day = components['schemas']['WeddingDayDto'];

const KEY = 'unaly:dia';

/**
 * Última copia del cronograma, para verlo sin cobertura el día de la boda.
 * Es de un solo usuario y se borra al cerrar sesión.
 */
export function readOfflineDay(userId: string | undefined): Day | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '') as {
      userId: string;
      day: Day;
    };
    return userId && s.userId === userId ? s.day : null;
  } catch {
    return null;
  }
}

export function saveOfflineDay(userId: string | undefined, day: Day): void {
  if (!userId) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ userId, day }));
  } catch {
    // Sin espacio: se queda sin copia.
  }
}

export function clearOfflineDay(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Almacenamiento bloqueado: no había copia.
  }
}
