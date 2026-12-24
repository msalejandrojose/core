import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import {
  applyLocal,
  withClock,
  type Day,
  type DayAction,
  type DayItem,
} from './model';

const POLL_MS = 15_000;
const MAX_BATCH = 100;

function readQueue(key: string): DayAction[] {
  try {
    const q: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(q) ? (q as DayAction[]) : [];
  } catch {
    return [];
  }
}

/**
 * El día en directo. Pregunta cada 15 s y guarda en el dispositivo lo que se
 * marca hasta que la API lo confirma: sin cobertura se sigue trabajando y al
 * volver se envía en orden. Cada acción lleva su id, así que reenviarla no la
 * repite.
 */
export function useDay(weddingId: string, userId: string) {
  const key = `unaly:dia:${userId}:${weddingId}`;
  const [day, setDay] = useState<Day | null>(null);
  const [queue, setQueue] = useState<DayAction[]>(() => readQueue(key));
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skew, setSkew] = useState(0);
  const [tick, setTick] = useState(() => Date.now());
  const pending = useRef(queue);
  const busy = useRef(false);

  const store = useCallback(
    (q: DayAction[]) => {
      pending.current = q;
      setQueue(q);
      try {
        if (q.length) localStorage.setItem(key, JSON.stringify(q));
        else localStorage.removeItem(key);
      } catch {
        // Sin espacio o en modo privado: sigue en memoria.
      }
    },
    [key],
  );

  const receive = useCallback((d: Day) => {
    setDay(d);
    setSkew(Date.parse(d.now) - Date.now());
    setTick(Date.now());
    setOffline(false);
    setError(null);
  }, []);

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const params = { path: { id: weddingId } };
    try {
      while (pending.current.length) {
        const actions = pending.current.slice(0, MAX_BATCH);
        const res = await apiClient.POST('/weddings/{id}/day/actions', {
          params,
          body: { actions },
        });
        const { status } = res.response;
        // Sesión caducada, límite o fallo del servidor: se queda guardado.
        if (status === 401 || status === 429 || status >= 500) {
          setOffline(true);
          return;
        }
        const sent = new Set(actions.map((a) => a.id));
        store(pending.current.filter((a) => !sent.has(a.id)));
        if (res.data) {
          receive(res.data.day);
          for (const r of res.data.rejected) toast.error(r.reason);
        } else
          toast.error(getApiErrorMessage(res.error, 'No se pudo guardar'));
      }
      const res = await apiClient.GET('/weddings/{id}/day', { params });
      if (res.data) {
        // Si se ha marcado algo mientras tanto, va en la siguiente vuelta.
        receive(res.data);
      } else if (res.response.status === 429 || res.response.status >= 500)
        setOffline(true);
      else setError(getApiErrorMessage(res.error, 'No se pudo cargar el día'));
    } catch {
      setOffline(true);
    } finally {
      busy.current = false;
    }
  }, [weddingId, store, receive]);

  useEffect(() => {
    const go = () => void sync();
    const visible = () => document.visibilityState === 'visible' && go();
    go();
    const poll = setInterval(visible, POLL_MS);
    const clock = setInterval(() => setTick(Date.now()), 5_000);
    const down = () => setOffline(true);
    window.addEventListener('online', go);
    window.addEventListener('offline', down);
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
      window.removeEventListener('online', go);
      window.removeEventListener('offline', down);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [sync]);

  const now = tick + skew;

  const act = useCallback(
    (type: DayAction['type'], itemId: string, minutes?: number) => {
      const at = new Date(Date.now() + skew).toISOString();
      store([
        ...pending.current,
        { id: crypto.randomUUID(), type, itemId, minutes: minutes ?? null, at },
      ]);
      setTick(Date.now());
      void sync();
    },
    [store, sync, skew],
  );

  const items = useMemo<DayItem[]>(
    () => withClock(queue.reduce(applyLocal, day?.items ?? []), now),
    [day, queue, now],
  );

  return { day, items, now, act, receive, queued: queue.length, offline, error, retry: sync };
}
