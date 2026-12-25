import { cn } from '@/lib/utils';

/** `own`, puesto a mano; si no, gris: viene heredado. `denied`, prohibido. */
export type SwitchTone = 'own' | 'inherited' | 'denied';

export function Switch({
  on,
  tone,
  label,
  disabled,
  onChange,
  className,
}: {
  on: boolean;
  tone: SwitchTone;
  label: string;
  disabled?: boolean;
  onChange: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        'focus-visible:ring-ring flex h-11 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 disabled:cursor-default disabled:opacity-45',
        className,
      )}
    >
      <span
        className={cn(
          'relative block h-7 w-[46px] rounded-full border-2 transition-colors motion-reduce:transition-none',
          on
            ? tone === 'own'
              ? 'border-primary bg-primary'
              : 'border-[#81756d] bg-[#81756d]'
            : tone === 'denied'
              ? 'border-destructive/60 bg-card'
              : 'bg-card border-[#a79d95] dark:border-[#81756d]',
        )}
      >
        <span
          className={cn(
            'absolute top-1/2 -translate-y-1/2 rounded-full transition-[left] motion-reduce:transition-none',
            on ? 'bg-card left-[21px] size-[18px]' : 'left-1 size-4',
            !on && (tone === 'denied' ? 'bg-destructive' : 'bg-[#81756d]'),
          )}
        />
      </span>
    </button>
  );
}
