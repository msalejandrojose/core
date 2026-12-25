// Estrellas: para poner una nota y para leerla.

const STAR =
  'M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z';

function Star({ on, size }: { on: boolean; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={on ? '#D9A441' : '#FFFFFF'}
      stroke={on ? '#A9772B' : '#8A8079'}
      strokeWidth="1.5"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={STAR} />
    </svg>
  );
}

const range = (max: number) => Array.from({ length: max }, (_, i) => i + 1);

export function StarPicker({
  label,
  value,
  onPick,
  max = 5,
}: {
  label: string;
  value: number | null;
  onPick: (n: number) => void;
  max?: number;
}) {
  return (
    <div role="group" aria-label={label} className="-ml-1.5 flex flex-wrap">
      {range(max).map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={value === n}
          aria-label={`${n} de ${max}`}
          onClick={() => onPick(n)}
          className="flex size-12 cursor-pointer items-center justify-center border-0 bg-transparent p-0"
        >
          <Star on={n <= (value ?? 0)} size={36} />
        </button>
      ))}
    </div>
  );
}

const decimal = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
export const rateText = (n: number) => decimal.format(n);

export function StarsShown({ value, size }: { value: number; size: number }) {
  return (
    <span
      role="img"
      aria-label={`${rateText(value)} de 5 estrellas`}
      className="inline-flex flex-none gap-0.5"
    >
      {range(5).map((n) => (
        <Star key={n} on={n <= Math.round(value)} size={size} />
      ))}
    </span>
  );
}
