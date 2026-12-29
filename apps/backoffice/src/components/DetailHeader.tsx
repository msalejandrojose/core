import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';

/** Cabecera de un detalle: volver, el nombre en grande y lo que lo acompaña. */
export function DetailHeader({
  title,
  subtitle,
  back,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** El listado del que cuelga. Sin él, vuelve a la pantalla anterior. */
  back?: string;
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
          onClick={() => (back ? navigate(back) : navigate(-1))}
        >
          <ArrowLeft />
        </Button>
        <div className="min-w-0">
          <h1 className="m-0 text-[32px] leading-tight font-extrabold tracking-[-0.025em] break-words">
            {title}
          </h1>
          {subtitle && (
            <div className="text-muted-foreground m-0 mt-0.5 text-[15px] break-words">
              {subtitle}
            </div>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}
