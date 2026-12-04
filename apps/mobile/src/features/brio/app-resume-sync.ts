import { useEffect } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useBrioStore } from './brio.store';

/** Dos avisos seguidos (resume y visibilidad llegan juntos en el móvil) cuentan como uno. */
const MIN_GAP_MS = 2000;
let last = 0;

function syncNow() {
  if (Date.now() - last < MIN_GAP_MS) return;
  last = Date.now();
  const s = useBrioStore.getState();
  if (s.profileStatus === 'ready' && s.dayStatus === 'ready') void s.sync();
}

/**
 * Al volver a la app (desde segundo plano o a la pestaña del navegador), el
 * día se vuelve a pedir: lo que apuntaste en otro dispositivo, con el coach o
 * lo que llegó de Garmin o Salud sale en Hoy, Entrenos y Comida a la vez, y si
 * pasó la medianoche, Hoy pasa al nuevo día.
 */
export function useResumeSync() {
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncNow();
    };
    document.addEventListener('visibilitychange', onVisible);
    const sub = Capacitor.isNativePlatform() ? App.addListener('resume', syncNow) : null;
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void sub?.then((h) => h.remove());
    };
  }, []);
}
