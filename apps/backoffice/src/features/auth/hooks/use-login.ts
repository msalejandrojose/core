import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from '@/lib/toast';
import { apiClient } from '@/api/client';
import { returnPath } from '@/lib/login-path';
import { useAuthStore } from '@/store/auth.store';

interface LoginCredentials {
  email: string;
  password: string;
}

/**
 * Mutación de login. En éxito guarda token + usuario en el store y vuelve a
 * donde se iba o al inicio (bodas o panel de la finca, según el perfil); en error muestra un toast. La API responde `{ accessToken, user }`.
 */
export function useLogin() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);

  return useMutation({
    mutationFn: async (credentials: LoginCredentials) => {
      const { data, error } = await apiClient.POST('/auth/login', {
        body: credentials,
      });
      if (error) throw error;
      return data;
    },
    onSuccess(data) {
      login(data.accessToken, data.user);
      navigate(returnPath(window.location.search));
    },
    onError() {
      toast.error('Credenciales inválidas');
    },
  });
}
