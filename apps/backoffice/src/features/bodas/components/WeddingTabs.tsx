import { useEffect, useRef } from 'react';
import { NavLink, useLocation, useOutletContext } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { BodasOutletContext } from '../layout/BodasLayout';

/** Pestañas de la boda (como en el prototipo). Se irán sumando por fases. */
export function WeddingTabs({ id }: { id: string }) {
  const { view, ctx } = useOutletContext<BodasOutletContext>();
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  // En el móvil no caben todas: la activa siempre a la vista.
  useEffect(() => {
    const el = nav.current;
    const active = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && active)
      el.scrollLeft =
        active.offsetLeft -
        el.offsetLeft -
        (el.clientWidth - active.clientWidth) / 2;
  }, [pathname]);
  // Como organizador, cada área según el rol (Finanzas no ve invitados…).
  const areas = ctx.permissions.areas;
  const planner = view === 'PLANNER';
  const guests = !planner || areas.guests !== 'NONE';
  const tabs = [
    { to: `/bodas/${id}`, label: 'Resumen', end: true },
    ...(guests
      ? [
          { to: `/bodas/${id}/invitados`, label: 'Invitados' },
          { to: `/bodas/${id}/invitaciones`, label: 'Invitaciones' },
        ]
      : []),
    // La finca y el catering no entran en el álbum ni en la música.
    ...(planner && guests
      ? [
          { to: `/bodas/${id}/album`, label: 'Álbum' },
          { to: `/bodas/${id}/musica`, label: 'Música' },
        ]
      : []),
    { to: `/bodas/${id}/menus`, label: 'Menús' },
    ...(guests
      ? [
          { to: `/bodas/${id}/mesas`, label: 'Mesas' },
          { to: `/bodas/${id}/entregas`, label: 'Entregas' },
        ]
      : []),
    { to: `/bodas/${id}/tareas`, label: 'Tareas' },
    { to: `/bodas/${id}/cronograma`, label: 'Cronograma' },
    { to: `/bodas/${id}/directo`, label: 'En directo' },
    { to: `/bodas/${id}/documentos`, label: 'Documentos' },
    { to: `/bodas/${id}/operativa`, label: 'Operativa' },
    ...(!planner || areas.messages !== 'NONE'
      ? [{ to: `/bodas/${id}/mensajes`, label: 'Mensajes' }]
      : []),
    // La finca no ve importes de la pareja.
    ...(planner && areas.finance !== 'NONE'
      ? [{ to: `/bodas/${id}/presupuesto`, label: 'Presupuesto' }]
      : []),
    ...(!planner || ctx.permissions.specials.history
      ? [{ to: `/bodas/${id}/historial`, label: 'Historial' }]
      : []),
  ];
  return (
    <nav
      ref={nav}
      aria-label="Secciones de la boda"
      className="flex gap-1 overflow-x-auto border-b print:hidden"
    >
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) =>
            cn(
              '-mb-px border-b-2 px-3 py-3 text-sm whitespace-nowrap',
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
