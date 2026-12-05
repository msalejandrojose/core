import {
  Building2,
  CalendarRange,
  MessageCircle,
  UserRound,
  CalendarDays,
  CalendarHeart,
  Heart,
  Handshake,
  Receipt,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth.store';
import { queryClient } from '@/api/query-client';
import { useWeddingContext, type WeddingContext } from '../api';
import { useUnreadThreads } from '../operations/api';
import { initials, personName } from '../format';
import { useActiveView, useBodasView, type BodasView } from './view-store';

/**
 * Shell del backoffice de bodas: menú lateral según el perfil (organizador o
 * finca) y el contenido a la derecha, como en el prototipo.
 */
export function BodasLayout() {
  const { data: ctx, isLoading, isError } = useWeddingContext();
  const view = useActiveView(ctx);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <Loader2 className="text-muted-foreground animate-spin" size={24} />
      </div>
    );
  }
  if (isError || !ctx) {
    return (
      <NoAccess
        title="No hemos podido cargar tu perfil"
        text="Prueba a recargar la página."
      />
    );
  }
  if (!view) {
    return ctx.profiles.includes('COUPLE') ? (
      <NoAccess
        title="Vuestra boda está en la app"
        text="Los novios entráis desde la app de la boda, con el enlace que os llega por email."
      />
    ) : (
      <NoAccess
        title="Tu cuenta no tiene acceso a bodas"
        text="Pide al administrador que te dé acceso como organizador o como finca."
      />
    );
  }

  return (
    <div className="bg-background flex min-h-svh">
      <aside
        className={cn(
          'bg-sidebar fixed inset-y-0 left-0 z-40 w-[248px] flex-none border-r transition-transform lg:sticky lg:top-0 lg:h-svh lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <Sidebar ctx={ctx} view={view} onNavigate={() => setOpen(false)} />
      </aside>
      {open && (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-30 bg-black/30 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="bg-card flex h-14 items-center gap-3 border-b px-4 lg:hidden">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Abrir menú"
            onClick={() => setOpen(true)}
          >
            <Menu />
          </Button>
          <span className="font-bold">Bodas</span>
        </div>
        <main
          key={pathname}
          className="mx-auto flex w-full max-w-[1240px] flex-col gap-6 px-5 py-7 sm:px-10"
        >
          <Outlet context={{ ctx, view }} />
        </main>
      </div>
    </div>
  );
}

export interface BodasOutletContext {
  ctx: WeddingContext;
  view: BodasView;
}

function Sidebar({
  ctx,
  view,
  onNavigate,
}: {
  ctx: WeddingContext;
  view: BodasView;
  onNavigate: () => void;
}) {
  const setView = useBodasView((s) => s.setView);
  const unread = useUnreadThreads().data?.threads ?? 0;
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const name = personName(ctx.user);
  const venue = ctx.venues[0];
  const canSwitch =
    ctx.profiles.includes('PLANNER') && ctx.profiles.includes('VENUE');

  function signOut() {
    logout();
    queryClient.clear();
    navigate('/login', { replace: true });
  }

  return (
    <nav
      aria-label="Principal"
      className="flex h-full flex-col gap-6 overflow-y-auto p-4"
    >
      <div className="flex items-center gap-3 px-2 pt-2">
        <span className="bg-primary flex size-9 items-center justify-center rounded-[10px] text-white">
          <Heart size={18} />
        </span>
        <div className="min-w-0">
          <div className="truncate text-[15px] font-extrabold tracking-[-0.01em]">
            Bodas
          </div>
          <div className="text-muted-foreground text-xs font-medium">
            {view === 'PLANNER' ? 'Administración' : 'Portal de fincas'}
          </div>
        </div>
        <button
          type="button"
          aria-label="Cerrar menú"
          onClick={onNavigate}
          className="text-muted-foreground ml-auto lg:hidden"
        >
          <X size={18} />
        </button>
      </div>

      {view === 'PLANNER' ? (
        <NavGroup title="Gestión">
          <Item
            to="/bodas"
            icon={<CalendarHeart size={18} />}
            onNavigate={onNavigate}
          >
            Bodas
          </Item>
          <Item
            to="/calendario"
            icon={<CalendarDays size={18} />}
            onNavigate={onNavigate}
          >
            Calendario
          </Item>
          <Item
            to="/fincas"
            icon={<Building2 size={18} />}
            onNavigate={onNavigate}
          >
            Fincas
          </Item>
          <Item
            to="/proveedores"
            icon={<Handshake size={18} />}
            onNavigate={onNavigate}
          >
            Proveedores
          </Item>
          <Item
            to="/mensajes"
            icon={<MessageCircle size={18} />}
            badge={unread}
            onNavigate={onNavigate}
          >
            Mensajes
          </Item>
          <Item
            to="/facturacion"
            icon={<Receipt size={18} />}
            onNavigate={onNavigate}
          >
            Facturación
          </Item>
        </NavGroup>
      ) : (
        <NavGroup title={ctx.venues.length === 1 ? venue.name : 'Mis fincas'}>
          <Item
            to="/finca"
            end
            icon={<LayoutGrid size={18} />}
            onNavigate={onNavigate}
          >
            Panel
          </Item>
          <Item
            to="/bodas"
            icon={<CalendarHeart size={18} />}
            onNavigate={onNavigate}
          >
            Bodas
          </Item>
          <Item
            to="/calendario"
            icon={<CalendarDays size={18} />}
            onNavigate={onNavigate}
          >
            Calendario
          </Item>
          {ctx.venues.map((v) => (
            <Item
              key={v.id}
              to={`/fincas/${v.id}`}
              icon={<Building2 size={18} />}
              onNavigate={onNavigate}
            >
              {ctx.venues.length === 1 ? 'Ficha y espacios' : v.name}
            </Item>
          ))}
          {ctx.venues.length === 1 && (
            <>
              <Item
                to={`/fincas/${venue.id}?tab=disponibilidad`}
                icon={<CalendarRange size={18} />}
                onNavigate={onNavigate}
              >
                Disponibilidad
              </Item>
              <Item
                to={`/fincas/${venue.id}?tab=personal`}
                icon={<UserRound size={18} />}
                onNavigate={onNavigate}
              >
                Personal
              </Item>
            </>
          )}
          <Item
            to="/mensajes"
            icon={<MessageCircle size={18} />}
            badge={unread}
            onNavigate={onNavigate}
          >
            Mensajes
          </Item>
          {ctx.venues.some((v) => v.role === 'MANAGER') && (
            <Item
              to="/facturacion"
              icon={<Receipt size={18} />}
              onNavigate={onNavigate}
            >
              Facturación
            </Item>
          )}
        </NavGroup>
      )}

      {view === 'PLANNER' && (
        <NavGroup title="Plataforma">
          <Item to="/users" icon={<Users size={18} />} onNavigate={onNavigate}>
            Usuarios y roles
          </Item>
          <Item
            to="/dashboard"
            icon={<Settings size={18} />}
            onNavigate={onNavigate}
          >
            Ajustes avanzados
          </Item>
        </NavGroup>
      )}

      <div className="mt-auto flex flex-col gap-3">
        {canSwitch && (
          <div className="bg-secondary flex flex-col gap-1 rounded-xl p-1.5">
            <div className="text-muted-foreground px-2 pt-1 text-[11px] font-bold tracking-wide uppercase">
              Cambiar de vista
            </div>
            {(['PLANNER', 'VENUE'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  setView(v);
                  onNavigate();
                  navigate(v === 'PLANNER' ? '/bodas' : '/finca');
                }}
                className={cn(
                  'rounded-lg px-2.5 py-2 text-left text-[13px]',
                  v === view
                    ? 'bg-card text-foreground font-bold shadow-[0_1px_2px_rgba(31,27,26,.08)]'
                    : 'text-body font-medium',
                )}
              >
                {v === 'PLANNER' ? 'Organizador' : 'Finca'}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-3 rounded-xl border p-2.5">
          <span className="bg-primary-soft text-primary flex size-9 flex-none items-center justify-center rounded-full text-[13px] font-bold">
            {initials(name)}
          </span>
          <Link to="/profile" className="min-w-0 flex-1" onClick={onNavigate}>
            <div className="truncate text-sm font-semibold">{name}</div>
            <div className="text-muted-foreground truncate text-xs">
              {view === 'PLANNER'
                ? 'Organizador'
                : venue?.role === 'MANAGER'
                  ? 'Gerente de la finca'
                  : 'Equipo de la finca'}
            </div>
          </Link>
          <button
            type="button"
            onClick={signOut}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="text-muted-foreground hover:text-foreground flex size-9 items-center justify-center rounded-lg"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </nav>
  );
}

function NavGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="text-muted-foreground truncate px-3 pb-1 text-[11px] font-bold tracking-wide uppercase">
        {title}
      </div>
      {children}
    </div>
  );
}

function Item({
  to,
  icon,
  children,
  end,
  badge,
  onNavigate,
}: {
  to: string;
  icon: ReactNode;
  children: ReactNode;
  end?: boolean;
  /** Número a la derecha (p. ej. mensajes sin leer). */
  badge?: number;
  onNavigate: () => void;
}) {
  const { pathname, search } = useLocation();
  // Los enlaces a una pestaña de la finca (?tab=…) solo se marcan en esa
  // pestaña; el de la ficha, en el resto.
  const [path, query] = to.split('?');
  const tab = new URLSearchParams(search).get('tab');
  const isVenueLink = path.startsWith('/fincas/');
  const tabActive =
    pathname === path &&
    (query
      ? new URLSearchParams(query).get('tab') === tab
      : !TAB_ITEMS.has(tab ?? ''));
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-sm transition-colors',
          (isVenueLink ? tabActive : isActive)
            ? 'bg-primary-soft text-primary font-semibold'
            : 'text-body hover:bg-secondary font-medium',
        )
      }
    >
      {icon}
      <span className="flex-1 truncate">{children}</span>
      {badge ? (
        <span className="bg-primary rounded-full px-1.5 text-[11px] font-bold text-white">
          {badge}
        </span>
      ) : null}
    </NavLink>
  );
}

/** Pestañas de la finca con entrada propia en el menú de la finca. */
const TAB_ITEMS = new Set(['disponibilidad', 'personal']);

function NoAccess({ title, text }: { title: string; text: string }) {
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  return (
    <div className="bg-background flex min-h-svh items-center justify-center p-6">
      <div className="bg-card flex max-w-md flex-col items-start gap-3 rounded-[18px] border p-8">
        <h1 className="text-2xl font-extrabold tracking-[-0.02em]">{title}</h1>
        <p className="text-body text-[15px] leading-relaxed">{text}</p>
        <Button
          variant="outline"
          onClick={() => {
            logout();
            queryClient.clear();
            navigate('/login', { replace: true });
          }}
        >
          Volver al acceso
        </Button>
      </div>
    </div>
  );
}
