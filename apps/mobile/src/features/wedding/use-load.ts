import { useCallback, useEffect, useState } from 'react';

/**
 * Carga de datos de una pantalla con recarga a mano. `fn` devuelve el resultado
 * de openapi-fetch; sin `key` (p. ej. sin boda todavía) no carga.
 */
export function useLoad<T>(
  key: string | undefined,
  fn: () => Promise<{ data?: T; error?: unknown }>,
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    if (!key) return;
    try {
      const res = await fn();
      if (res.error || res.data === undefined) setError(true);
      else {
        setError(false);
        setData(res.data);
      }
    } catch {
      setError(true);
    }
    // `fn` cambia en cada render; la carga depende solo de `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, setData, error, reload, loading: !!key && !data && !error };
}
