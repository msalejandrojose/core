import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { tapLift, tapLight } from '../haptics';
import { zoneAt, type DropZone } from './smart';

export interface DragItem {
  key: string;
  name: string;
  sub: string;
  /** «Superserie A · A1», «Escalera»… */
  tag?: string;
  look: 'ss' | 'ladder' | null;
  /** Va pegado al de arriba (misma superserie). */
  joinedAbove: boolean;
  joinedBelow: boolean;
  inGroup: boolean;
  /** Hecho: se ve, pero ni se mueve ni recibe. */
  locked: boolean;
}

const LONG_PRESS_MS = 320;

/**
 * Lista para ordenar arrastrando, con el dedo o el ratón. Por el asa se
 * arrastra al momento; por el resto de la fila, manteniendo pulsado.
 * Soltar en el borde de arriba o abajo de otra fila cambia el orden; soltar
 * en el centro la junta en superserie. Con teclado, el asa sube y baja con
 * las flechas.
 */
export function DragList({
  items,
  onDrop,
  onUnlink,
  initialLift,
}: {
  items: DragItem[];
  onDrop: (from: number, target: number, zone: DropZone) => void;
  onUnlink: (i: number) => void;
  /** Fila que llega ya levantada (pulsación larga en el entreno). */
  initialLift?: number | null;
}) {
  const rows = useRef(new Map<number, HTMLElement>());
  const [drag, setDrag] = useState<{ from: number; startY: number; dy: number } | null>(null);
  const [over, setOver] = useState<{ target: number; zone: DropZone } | null>(null);
  const press = useRef<{ timer: number; i: number; y: number } | null>(null);
  const liveRef = useRef({ drag, over });
  useLayoutEffect(() => {
    liveRef.current = { drag, over };
  });

  useEffect(() => {
    if (initialLift == null || items[initialLift]?.locked) return;
    setDrag({ from: initialLift, startY: 0, dy: 0 });
    // Solo al llegar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lift = (i: number, y: number) => {
    if (items[i]?.locked) return;
    void tapLift();
    setDrag({ from: i, startY: y, dy: 0 });
    setOver(null);
  };

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const cur = liveRef.current.drag;
      if (!cur) return;
      const startY = cur.startY || e.clientY;
      setDrag({ ...cur, startY, dy: e.clientY - startY });
      let hit: { target: number; zone: DropZone } | null = null;
      rows.current.forEach((el, i) => {
        if (i === cur.from || items[i]?.locked) return;
        const r = el.getBoundingClientRect();
        if (e.clientY >= r.top && e.clientY <= r.bottom) hit = { target: i, zone: zoneAt((e.clientY - r.top) / r.height) };
      });
      const prev = liveRef.current.over;
      const h = hit as { target: number; zone: DropZone } | null;
      if (h && (!prev || prev.target !== h.target || prev.zone !== h.zone)) void tapLight();
      setOver(h);
    };
    const up = () => {
      const { drag: d, over: o } = liveRef.current;
      if (d && o) onDrop(d.from, o.target, o.zone);
      setDrag(null);
      setOver(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [drag !== null, items, onDrop]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };

  const status = drag
    ? over
      ? over.zone === 'join'
        ? `Suelta para hacer superserie con ${items[over.target].name}`
        : 'Suelta para colocarlo aquí'
      : `Moviendo ${items[drag.from].name}`
    : 'Mantén pulsado un ejercicio (o arrastra el asa) para moverlo';

  return (
    <>
      <div className="dl__legend" aria-hidden="true">
        <span>
          <strong>Suelta entre dos</strong> para cambiar el orden
        </span>
        <span>
          <strong>Suelta encima</strong> para hacer superserie
        </span>
      </div>
      <p className="dl__status" role="status" aria-live="polite">
        {status}
      </p>
      <div className="dl">
        {items.map((it, i) => {
          const lifted = drag?.from === i;
          const cls = [
            'dl__row',
            it.joinedAbove ? 'is-joined' : '',
            it.joinedBelow ? 'is-top' : '',
            it.locked ? 'is-done' : '',
            lifted ? 'is-lifted' : '',
            over?.target === i ? `drop-${over.zone}` : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <div
              key={it.key}
              ref={(el) => {
                if (el) rows.current.set(i, el);
                else rows.current.delete(i);
              }}
              className={cls}
              style={lifted && drag ? { transform: `translateY(${drag.dy}px) scale(0.96)` } : undefined}
              onPointerDown={(e) => {
                if (it.locked || drag || (e.target as HTMLElement).closest('button')) return;
                const y = e.clientY;
                press.current = { i, y, timer: window.setTimeout(() => lift(i, y), LONG_PRESS_MS) };
              }}
              onPointerMove={(e) => {
                // Si se desplaza la lista antes de tiempo, no era una pulsación larga.
                if (press.current && Math.abs(e.clientY - press.current.y) > 8) cancelPress();
              }}
              onPointerUp={cancelPress}
              onPointerCancel={cancelPress}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span className={`dl__bar${it.look ? ` is-${it.look}` : ''}`} aria-hidden="true" />
              <span className="dl__main">
                {it.tag ? <span className={`dl__tag${it.look === 'ladder' ? ' is-ladder' : ''}`}>{it.tag}</span> : null}
                <span className="dl__name">{it.name}</span>
                <span className="dl__sub">{it.sub}</span>
              </span>
              {it.inGroup && !it.locked ? (
                <button type="button" className="dl__unlink" aria-label={`Sacar ${it.name} de la superserie`} onClick={() => onUnlink(i)}>
                  Sacar
                </button>
              ) : null}
              {it.locked ? null : (
                <button
                  type="button"
                  className="dl__handle"
                  aria-label={`Mover ${it.name}. Flechas arriba y abajo para cambiarlo de sitio.`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    lift(i, e.clientY);
                  }}
                  onKeyDown={(e) => {
                    const up = e.key === 'ArrowUp';
                    if (!up && e.key !== 'ArrowDown') return;
                    e.preventDefault();
                    const t = up ? i - 1 : i + 1;
                    if (t >= 0 && t < items.length && !items[t].locked) onDrop(i, t, up ? 'before' : 'after');
                  }}
                >
                  <span />
                  <span />
                  <span />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
