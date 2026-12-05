import { NavLink, useOutletContext } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { BodasOutletContext } from '../layout/BodasLayout';

/** Pestañas de la boda (como en el prototipo). Se irán sumando por fases. */
export function WeddingTabs({ id }: { id: string }) {
  const { view } = useOutletContext<BodasOutletContext>();
  const tabs = [
    { to: `/bodas/${id}`, label: 'Resumen', end: true },
    { to: `/bodas/${id}/invitados`, label: 'Invitados' },
    { to: `/bodas/${id}/invitaciones`, label: 'Invitaciones' },
    { to: `/bodas/${id}/menus`, label: 'Menús' },
    { to: `/bodas/${id}/mesas`, label: 'Mesas' },
    { to: `/bodas/${id}/tareas`, label: 'Tareas' },
    { to: `/bodas/${id}/cronograma`, label: 'Cronograma' },
    { to: `/bodas/${id}/documentos`, label: 'Documentos' },
    { to: `/bodas/${id}/operativa`, label: 'Operativa' },
    { to: `/bodas/${id}/mensajes`, label: 'Mensajes' },
    // La finca no ve importes de la pareja.
    ...(view === 'PLANNER'
      ? [{ to: `/bodas/${id}/presupuesto`, label: 'Presupuesto' }]
      : []),
  ];
  return (
    <nav
      aria-label="Secciones de la boda"
      className="flex gap-1 overflow-x-auto border-b"
    >
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) =>
            cn(
              '-mb-px border-b-2 px-3.5 py-3 text-sm whitespace-nowrap',
              isActive
                ? 'border-primary text-primary font-semibold'
                : 'text-body hover:text-foreground border-transparent font-medium',
            )
          }
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}
