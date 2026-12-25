import { rate } from './api';

const STAR =
  'M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z';

/** Una nota en estrellas. Sin `value`, cinco vacías de muestra. */
export function StarsShown({ value, size }: { value?: number; size: number }) {
  return (
    <span
      role="img"
      aria-label={
        value ? `${rate(value)} de 5 estrellas` : 'De 1 a 5 estrellas'
      }
      className="inline-flex flex-none gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <svg
          key={n}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill={value && n <= Math.round(value) ? '#D9A441' : 'transparent'}
          stroke="#A9772B"
          strokeWidth="1.6"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={STAR} />
        </svg>
      ))}
    </span>
  );
}
