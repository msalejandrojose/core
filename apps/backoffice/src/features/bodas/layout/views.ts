import type { WeddingContext } from '../api';

/** Marca del producto. */
export const BRAND = 'Unaly';

/** Vistas que trabajan con la boda entera: organización y finca. */
export type WorkView = 'PLANNER' | 'VENUE';
/** El catering tiene sus propias pantallas y solo comparte mensajes y avisos. */
export type BodasView = WorkView | 'CATERER';

/** Direcciones que valen para cualquier vista. */
export const SHARED = new Set([
  '/',
  '/mensajes',
  '/avisos',
  '/citas',
  '/profile',
]);

export const HOME: Record<BodasView, string> = {
  PLANNER: '/bodas',
  VENUE: '/finca',
  CATERER: '/catering',
};

export const viewsOf = (ctx: WeddingContext): BodasView[] =>
  ctx.profiles.filter((p): p is BodasView => p !== 'COUPLE');

/** Vista principal de la cuenta: da el color, el nombre y el inicio. */
export const mainView = (ctx: WeddingContext): BodasView | null =>
  viewsOf(ctx)[0] ?? null;

/**
 * Con qué permisos se abre una pantalla. Nadie lo elige: con un solo perfil es
 * ese, y con varios manda la sección. Una pantalla que comparten se abre como
 * organización si su rol llega, y si no como finca. `?vista=finca` o
 * `?vista=catering` lo fija en los enlaces que salen de esas secciones.
 */
export function viewFor(
  ctx: WeddingContext,
  pathname: string,
  search = '',
): BodasView | null {
  const views = viewsOf(ctx);
  const main = views[0] ?? null;
  if (views.length < 2) return main;

  const asked = ASKED[new URLSearchParams(search).get('vista') ?? ''];
  if (asked && views.includes(asked) && ASKABLE[asked].has(pathname))
    return asked;
  if (pathname === '/catering' || pathname.startsWith('/catering/'))
    return views.includes('CATERER') ? 'CATERER' : main;

  const venue = views.includes('VENUE');
  if (!views.includes('PLANNER')) return venue ? 'VENUE' : main;

  const { areas, weddingIds } = ctx.permissions;
  if (pathname === '/mensajes' && areas.messages === 'NONE')
    return venue ? 'VENUE' : 'CATERER';
  if (!venue) return 'PLANNER';
  if (pathname === '/finca' || pathname.startsWith('/presupuestos'))
    return 'VENUE';
  if (pathname === '/facturacion' && areas.finance === 'NONE') return 'VENUE';
  if (pathname.startsWith('/fincas/') && areas.venues === 'NONE')
    return 'VENUE';
  const wedding = /^\/bodas\/([^/]+)/.exec(pathname)?.[1];
  if (
    wedding &&
    wedding !== 'nueva' &&
    weddingIds &&
    !weddingIds.includes(wedding)
  )
    return 'VENUE';
  return 'PLANNER';
}

const ASKED: Record<string, BodasView | undefined> = {
  finca: 'VENUE',
  catering: 'CATERER',
};

/** Pantallas que se pueden abrir con `?vista=`. */
const ASKABLE: Record<BodasView, Set<string>> = {
  PLANNER: new Set(),
  VENUE: new Set(['/asistente', '/mensajes', '/facturacion']),
  CATERER: new Set(['/mensajes']),
};

/** Nombre del rol de la organización, según lo que puede hacer. */
export function plannerRole(ctx: WeddingContext): string {
  const { areas } = ctx.permissions;
  if (areas.team === 'WRITE') return 'Administración';
  if (areas.weddings === 'WRITE') return 'Coordinación';
  if (areas.finance === 'WRITE') return 'Finanzas';
  return 'Colaboración';
}
