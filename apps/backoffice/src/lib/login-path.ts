/** Dirección del acceso que recuerda a dónde se iba. */
export function loginPath(from: string): string {
  return from === '/' ? '/login' : `/login?volver=${encodeURIComponent(from)}`;
}

/** A dónde ir tras entrar. Solo rutas propias, nunca otra web. */
export function returnPath(search: string): string {
  const to = new URLSearchParams(search).get('volver') ?? '/';
  return /^\/(?![/\\])/.test(to) && !to.startsWith('/login') ? to : '/';
}
