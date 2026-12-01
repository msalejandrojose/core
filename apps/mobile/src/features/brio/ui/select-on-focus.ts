import type { FocusEvent } from 'react';

/**
 * Al entrar en un campo numérico se selecciona todo el valor: cambiar un peso
 * es teclear encima, sin borrar antes. iOS deshace la selección al soltar el
 * dedo, así que se repite en el siguiente ciclo.
 */
export function selectOnFocus(e: FocusEvent<HTMLInputElement>): void {
  const el = e.currentTarget;
  el.select();
  window.setTimeout(() => el.setSelectionRange(0, el.value.length), 0);
}
