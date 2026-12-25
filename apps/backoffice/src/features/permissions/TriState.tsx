import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Tri } from './model';

const ON: Record<Tri, string> = {
  deny: 'bg-destructive text-white',
  inherit: 'bg-card text-foreground shadow-[0_1px_3px_rgba(31,27,26,0.22)]',
  allow: 'bg-primary text-primary-foreground',
};

/**
 * Un permiso de una persona: denegado, lo que diga su rol o aceptado. El centro
 * dice qué le toca si hereda. En ancho, solo los iconos; en móvil, con palabras.
 */
export function TriState({
  label,
  value,
  inherits,
  disabled,
  onPick,
}: {
  label: string;
  value: Tri;
  /** Lo que tendría heredando. */
  inherits: boolean;
  disabled?: boolean;
  onPick: (tri: Tri) => void;
}) {
  const word = inherits ? 'Sí' : 'No';
  const options: { tri: Tri; name: string; body: React.ReactNode }[] = [
    {
      tri: 'deny',
      name: 'Denegar',
      body: (
        <>
          <X className="hidden size-4 @4xl:block" strokeWidth={2.5} />
          <span className="@4xl:hidden">Denegar</span>
        </>
      ),
    },
    {
      tri: 'inherit',
      name: `Heredar: ${word.toLowerCase()}`,
      body: (
        <>
          <span className="hidden @4xl:inline">{word}</span>
          <span className="@4xl:hidden">Hereda: {word.toLowerCase()}</span>
        </>
      ),
    },
    {
      tri: 'allow',
      name: 'Aceptar',
      body: (
        <>
          <Check className="hidden size-4 @4xl:block" strokeWidth={2.5} />
          <span className="@4xl:hidden">Aceptar</span>
        </>
      ),
    },
  ];
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'bg-secondary flex min-w-0 flex-1 rounded-full p-0.5 @4xl:flex-none',
        disabled && 'opacity-50',
      )}
    >
      {options.map(({ tri, name, body }) => {
        const on = tri === value;
        return (
          <button
            key={tri}
            type="button"
            title={name}
            aria-label={name}
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onPick(tri)}
            className={cn(
              'flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-full px-1 text-sm whitespace-nowrap transition-colors disabled:cursor-default motion-reduce:transition-none @4xl:min-h-9 @4xl:w-[38px] @4xl:flex-none',
              on
                ? cn('font-extrabold', ON[tri])
                : 'text-muted-foreground font-semibold',
              !on && !disabled && 'hover:text-foreground',
            )}
          >
            {body}
          </button>
        );
      })}
    </div>
  );
}

/** Qué significa cada posición, y qué arrastra. */
export function TriLegend() {
  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-1 border-t px-4 py-2.5 text-[13px] @4xl:px-6">
      <span className="hidden items-center gap-1.5 @4xl:inline-flex">
        <X className="text-destructive size-4" strokeWidth={2.5} /> Denegar
      </span>
      <span className="hidden items-center gap-1.5 @4xl:inline-flex">
        <b className="text-foreground font-extrabold">Sí / No</b> Lo que hereda
      </span>
      <span className="hidden items-center gap-1.5 @4xl:inline-flex">
        <Check className="text-primary size-4" strokeWidth={2.5} /> Aceptar
      </span>
      <span>Para editar hace falta ver: si deniegas Ver, se deniega todo.</span>
    </div>
  );
}
