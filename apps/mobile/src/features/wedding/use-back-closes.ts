import { useEffect } from 'react';
import { useHistory } from 'react-router-dom';

/**
 * Con una ficha abierta, el «atrás» del navegador la cierra (y pregunta si hay
 * algo sin guardar) en vez de cambiar de página y perder lo escrito.
 */
export function useBackCloses(open: boolean, close: () => void) {
  const history = useHistory();
  useEffect(() => {
    if (!open) return;
    return history.block((_to, action) => {
      if (action !== 'POP') return;
      close();
      return false;
    });
  }, [open, close, history]);
}
