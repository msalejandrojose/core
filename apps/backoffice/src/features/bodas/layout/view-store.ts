import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { WeddingContext } from '../api';

export type BodasView = 'PLANNER' | 'VENUE';

interface ViewState {
  view: BodasView | null;
  setView: (v: BodasView) => void;
}

/** Vista elegida (organizador o finca) cuando el usuario tiene las dos. */
export const useBodasView = create<ViewState>()(
  persist((set) => ({ view: null, setView: (view) => set({ view }) }), {
    name: 'bo-bodas-view',
    storage: createJSONStorage(() => sessionStorage),
  }),
);

/** Vista efectiva: la elegida si el usuario la tiene, si no la principal. */
export function useActiveView(
  ctx: WeddingContext | undefined,
): BodasView | null {
  const chosen = useBodasView((s) => s.view);
  if (!ctx) return null;
  const available = ctx.profiles.filter((p): p is BodasView => p !== 'COUPLE');
  if (chosen && available.includes(chosen)) return chosen;
  return available[0] ?? null;
}
