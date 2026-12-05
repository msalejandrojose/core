import { useMutation } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/auth.store';

/** Pide un enlace de acceso por email. La API responde 204 exista o no la cuenta. */
export function useRequestMagicLink() {
  return useMutation({
    mutationFn: async (email: string) => {
      const { error } = await apiClient.POST('/auth/magic-link', {
        body: { email },
      });
      if (error) throw error;
    },
  });
}

/** Canjea el token del enlace por una sesión y la guarda en el store. */
export function useVerifyMagicLink() {
  const login = useAuthStore((s) => s.login);
  return useMutation({
    mutationFn: async (token: string) => {
      const { data, error } = await apiClient.POST('/auth/magic-link/verify', {
        body: { token },
      });
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      login(data.accessToken, data.user);
    },
  });
}
