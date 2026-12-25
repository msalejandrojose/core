import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { WeddingContext } from '../api';

/** Vistas que trabajan con la boda entera: organización y finca. */
export type WorkView = 'PLANNER' | 'VENUE';
/** El catering tiene sus propias pantallas y solo comparte mensajes y avisos. */
export type BodasView = WorkView | 'CATERER';

interface ViewState {
  view: BodasView | null;
  setView: (v: BodasView) => void;
}

/** Vista elegida cuando el usuario tiene varias. */
export const useBodasView = create<ViewState>()(
  persist((set) => ({ view: null, setView: (view) => set({ view }) }), {
    name: 'bo-bodas-view',
    storage: createJSONStorage(() => sessionStorage),
  }),
);

export const viewsOf = (ctx: WeddingContext): BodasView[] =>
  ctx.profiles.filter((p): p is BodasView => p !== 'COUPLE');

/**
 * Vista efectiva: la elegida si el usuario la tiene, si no la principal. Quien
 * es de una finca y de un catering puede abrir un enlace de cualquiera de los
 * dos: manda la dirección.
 */
export function useActiveView(
  ctx: WeddingContext | undefined,
  pathname: string,
): BodasView | null {
  const chosen = useBodasView((s) => s.view);
  if (!ctx) return null;
  const available = viewsOf(ctx);
  const current = chosen && available.includes(chosen) ? chosen : available[0];
  if (!current || SHARED.has(pathname)) return current ?? null;
  const caterer = pathname.startsWith('/catering');
  if (caterer === (current === 'CATERER')) return current;
  return available.find((v) => (v === 'CATERER') === caterer) ?? current;
}

/** Direcciones que valen para cualquier vista. */
export const SHARED = new Set(['/', '/mensajes', '/avisos', '/citas']);

export const HOME: Record<BodasView, string> = {
  PLANNER: '/bodas',
  VENUE: '/finca',
  CATERER: '/catering',
};

export const VIEW_LABEL: Record<BodasView, string> = {
  PLANNER: 'Organizador',
  VENUE: 'Finca',
  CATERER: 'Catering',
};
