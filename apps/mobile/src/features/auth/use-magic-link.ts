import { useEffect, useRef, useState } from 'react';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/auth.store';

/** Pide un enlace de acceso: `POST /auth/magic-link` (204 exista o no la cuenta). */
export function useRequestMagicLink() {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(email: string): Promise<void> {
    setLoading(true);
    setError(null);
    try {
      const { response } = await apiClient.POST('/auth/magic-link', {
        body: { email },
      });
      if (!response.ok) {
        setError(
          'No hemos podido enviar el enlace. Inténtalo en unos minutos.',
        );
        return;
      }
      setDone(true);
    } catch {
      setError('No hemos podido enviar el enlace. Inténtalo en unos minutos.');
    } finally {
      setLoading(false);
    }
  }

  return { submit, loading, done, error, reset: () => setDone(false) };
}

export type MagicLinkStatus = 'idle' | 'verifying' | 'ok' | 'error';

/**
 * Canjea el token del enlace (`POST /auth/magic-link/verify`) y abre sesión.
 * El token es de un solo uso: se envía una sola vez aunque el efecto se repita.
 */
export function useVerifyMagicLink(token: string): MagicLinkStatus {
  const login = useAuthStore((s) => s.login);
  const [status, setStatus] = useState<MagicLinkStatus>(
    token ? 'verifying' : 'idle',
  );
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    apiClient
      .POST('/auth/magic-link/verify', { body: { token } })
      .then(({ data, error }) => {
        if (error || !data) {
          setStatus('error');
          return;
        }
        login(data.accessToken, data.user, data.refreshToken);
        setStatus('ok');
      })
      .catch(() => setStatus('error'));
  }, [token, login]);

  return status;
}
