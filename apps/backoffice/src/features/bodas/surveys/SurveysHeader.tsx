import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { PageTitle } from '../components/kit';

/** Título de Encuestas y sus apartados. */
export function SurveysHeader({
  canManage,
  children,
}: {
  /** Preguntas y envíos: solo administración. */
  canManage: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      <PageTitle title="Encuestas" />
      {canManage && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Apartados de encuestas"
            className="bg-secondary inline-flex flex-wrap gap-1 rounded-xl p-1"
          >
            {[
              { to: '/encuestas', label: 'Respuestas' },
              { to: '/encuestas/preguntas', label: 'Preguntas y envíos' },
            ].map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end
                className={({ isActive }) =>
                  cn(
                    'inline-flex min-h-11 items-center rounded-[9px] px-4 text-sm',
                    isActive
                      ? 'bg-card text-foreground font-bold shadow-[0_1px_2px_rgba(31,27,26,.08)]'
                      : 'text-body hover:text-foreground font-medium',
                  )
                }
              >
                {t.label}
              </NavLink>
            ))}
          </nav>
          {children}
        </div>
      )}
    </>
  );
}
