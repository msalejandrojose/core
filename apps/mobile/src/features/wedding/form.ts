import { createContext, use, useState } from 'react';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';

/** Lo que un formulario le dice a la ventana que lo lleva. */
export const FormContext = createContext({
  close: () => {},
  /** Al salir con algo escrito se pregunta antes. */
  dirty: () => {},
});
export const useForm = () => use(FormContext);

/** Guardar de un formulario: ocupado, qué ha fallado y el aviso al acabar. */
export function useSave() {
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  async function run<T>(
    send: () => Promise<{ data?: T; error?: unknown }>,
    text: string,
    done: (data: T | undefined) => void,
  ) {
    setSaving(true);
    setProblem('');
    try {
      const { data, error } = await send();
      if (error) return setProblem(apiMessage(error, 'No se pudo guardar'));
      toast.success(text);
      done(data);
    } catch {
      setProblem('Sin conexión: no se ha guardado. Probad otra vez.');
    } finally {
      setSaving(false);
    }
  }
  return { saving, problem, setProblem, run };
}
