import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';

/** Cabecera de un detalle: volver, el nombre en grande y lo que lo acompaña. */
export function DetailHeader({
  title,
  subtitle,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3.5">
      <div className="flex min-w-0 items-start gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Volver"
          className="-ml-2 size-11 shrink-0"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft />
        </Button>
        <div className="min-w-0">
          <h1 className="m-0 text-[28px] leading-tight font-extrabold tracking-[-0.025em] break-words lg:text-[34px]">
            {title}
          </h1>
          {subtitle && (
            <p className="text-body m-0 mt-0.5 text-base break-words">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}
