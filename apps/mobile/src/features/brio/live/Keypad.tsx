import { useEffect, useRef } from 'react';
import { tapLight } from '../haptics';
import { stepValue } from './smart';

/**
 * Teclado del entreno: grande, siempre igual y sin el del sistema tapando la
 * pantalla. Números, ±2,5 (o ±1), «igual que la anterior», «siguiente» y
 * «hecha». La primera tecla sustituye el valor (como seleccionarlo todo).
 */
export function Keypad({
  label,
  value,
  kind,
  step,
  fresh,
  onChange,
  onSame,
  sameLabel,
  onNext,
  onDone,
  onClose,
}: {
  /** Qué se está editando, para el lector de pantalla y la cabecera: «Remo · Serie 2 · kg». */
  label: string;
  value: string;
  /** decimal: coma; time: dos puntos; int: solo números. */
  kind: 'decimal' | 'int' | 'time';
  /** Cuánto suben/bajan los botones ±; sin él no salen. */
  step?: number;
  /** Si la próxima tecla sustituye el valor. */
  fresh: boolean;
  onChange: (value: string, fresh: boolean) => void;
  onSame?: () => void;
  sameLabel?: string;
  onNext?: () => void;
  onDone?: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Al abrirse, lo que se edita queda a la vista por encima del teclado.
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  const press = (key: string) => {
    void tapLight();
    if (key === '⌫') {
      onChange(fresh ? '' : value.slice(0, -1), false);
      return;
    }
    const base = fresh ? '' : value;
    if ((key === ',' || key === ':') && base.includes(key)) return;
    if (base.length >= 7) return;
    onChange(base + key, false);
  };
  const extra = kind === 'decimal' ? ',' : kind === 'time' ? ':' : '';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', extra, '0', '⌫'];
  const fmtStep = step ? String(step).replace('.', ',') : '';

  return (
    <div
      ref={ref}
      className="kp"
      role="group"
      aria-label={`Teclado: ${label}`}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (/^[0-9]$/.test(e.key)) press(e.key);
        else if (e.key === 'Backspace') press('⌫');
        else if ((e.key === ',' || e.key === '.') && kind === 'decimal') press(',');
        else if (e.key === 'Enter') onNext?.();
        else if (e.key === 'Escape') onClose();
        else return;
        e.preventDefault();
      }}
    >
      <div className="kp__head">
        <span className="kp__label">{label}</span>
        <strong className="kp__value" aria-live="polite">
          {value || '—'}
        </strong>
        <button type="button" className="kp__close" onClick={onClose}>
          Cerrar
        </button>
      </div>
      <div className="kp__tools">
        {step ? (
          <>
            <button type="button" className="kp__tool" aria-label={`Restar ${fmtStep}`} onClick={() => onChange(stepValue(value, -step), true)}>
              −{fmtStep}
            </button>
            <button type="button" className="kp__tool" aria-label={`Sumar ${fmtStep}`} onClick={() => onChange(stepValue(value, step), true)}>
              +{fmtStep}
            </button>
          </>
        ) : null}
        {onSame ? (
          <button type="button" className="kp__tool kp__tool--wide" onClick={onSame}>
            {sameLabel ?? 'Igual que la anterior'}
          </button>
        ) : null}
      </div>
      <div className="kp__grid">
        {keys.map((k, n) =>
          k ? (
            <button key={k} type="button" className="kp__key" aria-label={k === '⌫' ? 'Borrar' : k} onClick={() => press(k)}>
              {k}
            </button>
          ) : (
            <span key={`empty-${n}`} aria-hidden="true" />
          ),
        )}
      </div>
      <div className="kp__actions">
        {onNext ? (
          <button type="button" className="kp__action" onClick={onNext}>
            Siguiente
          </button>
        ) : null}
        {onDone ? (
          <button type="button" className="kp__action kp__action--done" onClick={onDone}>
            ✓ Serie hecha
          </button>
        ) : null}
      </div>
    </div>
  );
}
