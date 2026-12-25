import { useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { loginPath } from '@/lib/login-path';
import { useAuthStore } from '@/store/auth.store';

/**
 * Guarda de rutas: deja pasar solo si hay sesión; si no, redirige a /login
 * (y al entrar se vuelve a donde se iba).
 * Se usa como ruta `element` envolviendo a las rutas privadas.
 */
export function ProtectedRoute() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { pathname, search } = useLocation();
  // Si había sesión y se ha pulsado «Salir», el siguiente empieza por su inicio.
  const [hadSession] = useState(isAuthenticated);
  return isAuthenticated ? (
    <Outlet />
  ) : (
    <Navigate
      to={hadSession ? '/login' : loginPath(pathname + search)}
      replace
    />
  );
}
