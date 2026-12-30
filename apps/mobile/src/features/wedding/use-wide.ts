import { useSyncExternalStore } from 'react';

const query = window.matchMedia('(min-width: 900px)');
const listen = (on: () => void) => {
  query.addEventListener('change', on);
  return () => query.removeEventListener('change', on);
};

/** Pantalla de ordenador: cabe lo que en el móvil va una cosa tras otra. */
export const useWide = () => useSyncExternalStore(listen, () => query.matches);
