export const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

export const clamp = (n: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, n));

/**
 * Avisa del avance de `el` por la pantalla mientras se ve, una vez por fotograma.
 * `pinned`: 0 cuando su borde de arriba toca el de la ventana y 1 cuando lo hace
 * el de abajo. Si no, 0 al asomar y 1 al salir.
 */
export function onProgress(
  el: HTMLElement,
  pinned: boolean,
  fn: (p: number) => void,
): void {
  let frame = 0;
  const measure = () => {
    frame = 0;
    const box = el.getBoundingClientRect();
    const h = window.innerHeight;
    fn(
      pinned
        ? clamp(-box.top / Math.max(1, box.height - h))
        : clamp((h - box.top) / (h + box.height)),
    );
  };
  const ask = () => {
    if (!frame) frame = requestAnimationFrame(measure);
  };
  new IntersectionObserver(([entry]) => {
    const verb = entry.isIntersecting
      ? 'addEventListener'
      : 'removeEventListener';
    window[verb]('scroll', ask);
    ask();
  }).observe(el);
  window.addEventListener('resize', ask);
  measure();
}
