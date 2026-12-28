import { cn } from '@/lib/utils';

/** Isotipo de Unaly: la U que acuna un anillo (ver apps/web/public/brand). */
export function Logo({ inverse }: { inverse?: boolean }) {
  return (
    <span
      className={cn(
        'flex flex-none items-center justify-center',
        inverse
          ? 'text-role size-10 rounded-xl bg-white'
          : 'bg-primary size-[34px] rounded-[10px] text-[#fbf6f1]',
      )}
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M7 6.5V12.5A5 5 0 0 0 17 12.5V6.5"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle
          cx="12"
          cy="11.9"
          r="1.75"
          stroke={inverse ? '#a9772b' : '#e2b66d'}
          strokeWidth="1.3"
        />
      </svg>
    </span>
  );
}
