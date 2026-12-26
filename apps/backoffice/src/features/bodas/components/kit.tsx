import { useContext, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { STATUS_META, TONE_CLASSES, type Tone } from '../format';
import type { WeddingStatus } from '../api';
import { NavGroupContext } from '../layout/nav-group';

// Piezas de interfaz del backoffice de bodas, con las medidas del prototipo:
// tarjetas blancas de radio 18px, títulos 800 con tracking negativo, píldoras
// de estado y controles de 44-46px de alto.

export function Pill({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: WeddingStatus }) {
  const meta = STATUS_META[status];
  return <Pill tone={meta.tone}>{meta.label}</Pill>;
}

export function Panel({
  title,
  action,
  children,
  className,
  padded = true,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section
      className={cn(
        'bg-card flex flex-col gap-4 rounded-[18px] border',
        padded && 'p-6',
        className,
      )}
    >
      {(title || action) && (
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-3',
            !padded && 'px-6 pt-6',
          )}
        >
          {title && (
            <h2 className="text-lg font-extrabold tracking-[-0.02em]">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageTitle({
  title,
  subtitle,
  actions,
  crumbs,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  crumbs?: { label: string; to?: string }[];
}) {
  // En el móvil no hay pestañas a la vista: se dice de qué grupo es.
  const group = useContext(NavGroupContext);
  return (
    <header className="flex flex-col gap-3">
      {crumbs && crumbs.length > 0 && (
        <nav
          aria-label="Ruta"
          className="text-muted-foreground flex items-center gap-2 text-sm"
        >
          {crumbs.map((c, i) => (
            <span key={`${c.label}-${i}`} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              {c.to ? (
                <Link to={c.to} className="text-primary hover:underline">
                  {c.label}
                </Link>
              ) : (
                <span className="text-foreground font-medium">{c.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          {group && !crumbs?.length && (
            <div className="text-muted-foreground text-sm font-bold lg:hidden print:hidden">
              {group}
            </div>
          )}
          <h1 className="text-[32px] leading-tight font-extrabold tracking-[-0.025em] text-balance">
            {title}
          </h1>
          {subtitle && (
            <div className="text-muted-foreground text-[15px]">{subtitle}</div>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
    </header>
  );
}

/** Pestañas tipo "segmented control" del prototipo (fondo gris, activa en blanco). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="bg-secondary inline-flex flex-wrap gap-1 rounded-xl p-1"
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-[9px] px-3.5 text-sm transition-colors',
              on
                ? 'bg-card text-foreground font-semibold shadow-[0_1px_2px_rgba(31,27,26,.08)]'
                : 'text-body hover:text-foreground font-medium',
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className="text-muted-foreground text-xs font-semibold">
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="bg-card flex flex-col gap-1 rounded-[18px] border p-5">
      <div className="text-muted-foreground text-[13px] font-semibold">
        {label}
      </div>
      <div className="text-[26px] leading-tight font-extrabold tracking-[-0.02em]">
        {value}
      </div>
      {hint && <div className="text-muted-foreground text-[13px]">{hint}</div>}
    </div>
  );
}

export function Row({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex justify-between gap-4 border-t border-[#F1EEEA] py-2.5 text-sm first:border-t-0 dark:border-border">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-semibold">{children}</span>
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <div className="text-base font-bold">{title}</div>
      {children && (
        <div className="text-muted-foreground max-w-md text-sm">{children}</div>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Avatar({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'bg-primary-soft text-primary inline-flex size-9 flex-none items-center justify-center rounded-full text-[13px] font-bold',
        className,
      )}
    >
      {text}
    </span>
  );
}

/** Barra de progreso fina. */
export function Progress({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="bg-secondary h-1.5 w-20 overflow-hidden rounded-full">
        <div
          className="bg-primary h-full rounded-full"
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      </div>
      <span className="text-muted-foreground text-xs font-semibold">
        {value}%
      </span>
    </div>
  );
}

/** Clases para inputs grandes como los del prototipo. */
export const fieldClass =
  'h-11 rounded-[10px] bg-card px-3.5 text-base md:text-[15px]';
