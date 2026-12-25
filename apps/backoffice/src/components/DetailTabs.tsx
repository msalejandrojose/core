import { cn } from '@/lib/utils';

/** Pestañas de un detalle, con la activa subrayada. */
export function DetailTabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="flex gap-6 border-b">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              '-mb-px min-h-[46px] cursor-pointer border-b-[3px] px-0.5 text-[15px]',
              on
                ? 'border-primary font-extrabold'
                : 'text-muted-foreground hover:text-foreground border-transparent font-semibold',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
