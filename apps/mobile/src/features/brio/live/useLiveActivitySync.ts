import { useEffect, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import { App } from '@capacitor/app';
import { useLiveStore } from './live.store';
import { mergeActivityState, sameActivity, toActivityState, type ActivityState } from './live-activity';
import { liveActivity, liveActivitySupported } from './live-activity.native';
import { LIVE_PATH } from './useLiveIsland';

/**
 * Mantiene la Live Activity de iOS al día con el entreno en vivo, en los dos
 * sentidos: lo que cambias en la app se ve en la pantalla bloqueada y en la
 * isla, y lo que tocas allí (serie hecha, peso, repes, ejercicio) se aplica al
 * entreno al volver a la app o en cuanto la app se entera. Montar una vez.
 */
export function useLiveActivitySync() {
  const workout = useLiveStore((s) => s.workout);
  const update = useLiveStore((s) => s.update);
  const history = useHistory();
  const rev = useRef(0);
  const active = useRef(false);
  /** Lo último que sabe la Live Activity (lo que mandamos o lo que nos mandó). */
  const known = useRef<ActivityState | null>(null);
  const pullRef = useRef<() => Promise<void>>(async () => undefined);

  // Recoger cambios hechos desde la Live Activity.
  useEffect(() => {
    if (!liveActivitySupported()) return;
    const pull = async () => {
      try {
        const { state, finish } = await liveActivity.takeChanges();
        if (state) {
          rev.current = Math.max(rev.current, state.rev);
          known.current = state;
          if (useLiveStore.getState().workout) update((w) => mergeActivityState(w, state));
        }
        // «Finalizar entreno» desde la pantalla bloqueada: abre el entreno y su ventana de terminar.
        if (finish && useLiveStore.getState().workout) {
          useLiveStore.getState().requestFinish();
          history.push(LIVE_PATH);
        }
      } catch {
        // Sin plugin o sin actividad: nada que recoger.
      }
    };
    pullRef.current = pull;
    void pull();
    const subs = [liveActivity.addListener('change', () => void pull()), App.addListener('resume', () => void pull())];
    return () => {
      for (const s of subs) void s.then((h) => h.remove());
    };
  }, [update, history]);

  // Empujar el estado del entreno (con un poco de calma: escribir un peso no
  // debe mandar una actualización por tecla).
  useEffect(() => {
    if (!liveActivitySupported()) return;
    if (!workout) {
      if (active.current) {
        active.current = false;
        void liveActivity.end().catch(() => undefined);
      }
      return;
    }
    const t = window.setTimeout(() => {
      const state = toActivityState(workout, rev.current);
      // Lo que acaba de llegar de la Live Activity y vuelve igual no se reenvía: cada
      // actualización de más puede pisar un toque nuevo y se nota como un tirón.
      if (active.current && known.current && sameActivity(known.current, state)) return;
      known.current = state;
      const call = active.current ? liveActivity.update({ state }) : liveActivity.start({ state });
      void call
        .then((r) => {
          active.current = r.active;
          // La Live Activity tenía toques sin recoger: se traen y el siguiente envío ya los lleva.
          if (r.skipped) {
            known.current = null;
            void pullRef.current();
          }
        })
        .catch(() => undefined);
    }, 300);
    return () => window.clearTimeout(t);
  }, [workout]);
}
