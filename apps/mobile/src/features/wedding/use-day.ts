import type { components } from '@core/api-client';
import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/api/client';
import { readOfflineDay, saveOfflineDay } from '@/lib/offline-day';
import { useAuthStore } from '@/store/auth.store';
import { useMyWedding, useWeddingStore } from './use-my-wedding';

export type Day = components['schemas']['WeddingDayDto'];
export type DayItem = components['schemas']['DayItemDto'];

const POLL_MS = 30_000;

/**
 * El cronograma con las horas al día. El día de la boda se refresca solo; sin
 * cobertura enseña la última copia guardada en el móvil (`stale`).
 */
export function useDay() {
  const userId = useAuthStore((s) => s.user?.id);
  const wedding = useMyWedding();
  const loadWedding = useWeddingStore((s) => s.load);
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const [day, setDay] = useState<Day | null>(() => readOfflineDay(userId));
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!weddingId) return loadWedding();
    try {
      const { data } = await apiClient.GET('/weddings/{id}/day', {
        params: { path: { id: weddingId } },
      });
      setFailed(!data);
      if (data) {
        setDay(data);
        saveOfflineDay(userId, data);
      }
    } catch {
      setFailed(true);
    }
  }, [weddingId, userId, loadWedding]);

  const live = day?.open ?? false;
  useEffect(() => {
    const go = () => void reload();
    const visible = () => document.visibilityState === 'visible' && go();
    go();
    const poll = live ? setInterval(visible, POLL_MS) : undefined;
    window.addEventListener('online', go);
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearInterval(poll);
      window.removeEventListener('online', go);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [reload, live]);

  const stale = failed || wedding.status === 'error';
  return { day, stale, reload, none: wedding.status === 'none' };
}
