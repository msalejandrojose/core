import { useNavigate } from 'react-router-dom';
import { queryClient } from '@/api/query-client';
import { useAuthStore } from '@/store/auth.store';

export function useSignOut() {
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  return () => {
    logout();
    queryClient.clear();
    navigate('/login', { replace: true });
  };
}
