import { useEffect, useState } from 'react';
import { phase, type Motion } from './motion';

/** ¿Tiene el sistema activado «reducir movimiento»? */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduced;
}

/** Avance del movimiento (0 a 1) en bucle mientras está montado y en marcha. */
export function useLoop(motion: Motion | null, running: boolean): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!motion || !running) return;
    const ms = motion.ms ?? 3000;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      setT(phase((now - start) / ms));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [motion, running]);
  return t;
}
