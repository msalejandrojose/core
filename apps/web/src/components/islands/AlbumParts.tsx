import { useEffect, useRef, type ReactNode } from 'react';
import type { AlbumQr } from '../../lib/album';

// Piezas comunes de las páginas del álbum: iconos, flores, QR y avisos.

const PATHS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  plus: 'M12 5v14M5 12h14',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  flag: 'M6 21V4h12l-3 4 3 4H6',
  camera:
    'M4 8h3l2-3h6l2 3h3v11H4zM12 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
} as const;

export function Icon({
  name,
  size = 20,
}: {
  name: keyof typeof PATHS;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Una flor de cuatro pétalos de radio `r`, dentro de un `<svg>`. */
export function Flower({
  x,
  y,
  r,
  color,
}: {
  x: number;
  y: number;
  r: number;
  color: string;
}) {
  const d = r * 1.128;
  return (
    <>
      {[
        [d, 0],
        [-d, 0],
        [0, d],
        [0, -d],
      ].map(([dx, dy]) => (
        <circle
          key={`${dx} ${dy}`}
          cx={x + dx}
          cy={y + dy}
          r={r}
          fill={color}
        />
      ))}
      <circle cx={x} cy={y} r={r * 0.725} fill="#F4C76B" />
    </>
  );
}

export function QrImage({
  qr,
  label,
  className,
}: {
  qr: AlbumQr;
  label: string;
  className?: string;
}) {
  return (
    <svg
      viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={className}
    >
      <path
        d={`M-2 -2h${qr.size + 4}v${qr.size + 4}h-${qr.size + 4}z`}
        fill="#FFFFFF"
      />
      <path d={qr.path} fill="#1F1B1A" />
    </svg>
  );
}

export const primary =
  'flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-[14px] bg-[#8C3B55] px-4 text-base font-extrabold text-white disabled:opacity-60';
export const secondary =
  'flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#E7E2DC] bg-white px-4 text-[15px] font-bold text-[#1F1B1A] disabled:opacity-60';
export const round =
  'flex size-11 flex-none items-center justify-center rounded-full border border-[#E7E2DC] bg-white text-[#1F1B1A]';

/** Página entera con un mensaje: enlace que no vale, sin conexión… */
export function Message({
  title,
  children,
  onRetry,
}: {
  title: string;
  children: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-svh max-w-[560px] flex-col items-center justify-center gap-3 px-7 text-center text-[#1F1B1A]">
      <h1 className="m-0 text-[1.75rem] font-extrabold tracking-[-0.025em]">
        {title}
      </h1>
      <p className="m-0 max-w-sm text-base leading-relaxed text-[#3D3734]">
        {children}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className={`${primary} mt-2 max-w-56`}
        >
          Reintentar
        </button>
      )}
    </main>
  );
}

/** Hoja que sube desde abajo. Se cierra con Escape o tocando fuera. */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-0 mx-auto mt-auto w-full max-w-[560px] rounded-t-[22px] bg-white p-0 text-[#1F1B1A] backdrop:bg-[#1F1B1A]/60"
    >
      <div className="flex max-h-[85svh] flex-col gap-3.5 overflow-y-auto px-5 pt-6 pb-7">
        <h2 className="m-0 text-[21px] font-black">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

export const readToken = () =>
  decodeURIComponent(window.location.hash.slice(1)).trim();

/** Atrás del móvil cierra lo que esté abierto en vez de salir de la página. */
export function useBackCloses(close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    window.history.pushState({ album: true }, '');
    let popped = false;
    const pop = () => {
      popped = true;
      latest.current();
    };
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('popstate', pop);
      if (!popped) window.history.back();
    };
  }, []);
}
