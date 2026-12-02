import { useRef } from 'react';

/** Lo que tiene que moverse el dedo para contar como arrastre y no como toque. */
const DRAG_PX = 10;

/**
 * Cierra el teclado al arrastrar la lista con el dedo, como `keyboardDismissMode
 * = onDrag` en iOS. Va por toque y no por scroll: el scroll también se mueve
 * solo (al plegarse la cabecera cuando enfocas el buscador) y ahí el teclado
 * tiene que seguir abierto.
 */
export function useDragDismissKeyboard() {
  const startY = useRef<number | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      startY.current = e.touches[0]?.clientY ?? null;
    },
    onTouchMove: (e: React.TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (startY.current === null || y === undefined || Math.abs(y - startY.current) < DRAG_PX) return;
      startY.current = null;
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.blur();
    },
  };
}
