import {
  AlarmClock,
  Bell,
  Bot,
  Building2,
  CalendarDays,
  CalendarHeart,
  CalendarRange,
  Handshake,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  Receipt,
  Scale,
  Settings,
  Sparkles,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Link,
  Navigate,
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
import { dueCount, useReminders } from '../assistant/api';
import { AcceptLegal } from '../legal/AcceptLegal';
import { canManageLegal } from '../legal/model';
import { useUnreadNotices } from '../notices/api';
import { StepBanner, StepsPill } from '../onboarding/StepBanner';
import { useUnreadThreads } from '../operations/api';
import { initials, personName } from '../format';
import {
  HOME,
  SHARED,
  useActiveView,
  useBodasView,
  VIEW_LABEL,
  viewsOf,
  type BodasView,
  type WorkView,
} from './view-store';

/** Marca del producto. */
export const BRAND = 'Unaly';

/**
 * Shell del backoffice de bodas: cabecera con pestañas en escritorio y, en
 * pantallas estrechas, un botón ☰ que abre el menú lateral. Las pestañas
 * cambian según el perfil (organizador, finca o catering), como en el prototipo.
 */
export function BodasLayout() {
  const { data: ctx, isLoading, isError } = useWeddingContext();
  const { pathname } = useLocation();
  const view = useActiveView(ctx, pathname);
  const { view: chosen, setView } = useBodasView();
  // Un enlace de otra vista la deja elegida para lo que se abra después.
  useEffect(() => {
    if (view && view !== chosen) setView(view);
  }, [view, chosen, setView]);
  // El menú se abre en una ruta y se cierra solo al navegar a otra.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const signOut = useSignOut();
  const open = openAt === pathname;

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
        text="Pide al administrador que te dé acceso como organizador, finca o catering."
      />
    );
  }

  if (ctx.legal.pending.length > 0) {
    return (
      <AcceptLegal
        ctx={ctx}
        brand={
          <>
            <Logo />
            <span className="text-[19px] font-extrabold tracking-[-0.02em]">
              {BRAND}
            </span>
          </>
        }
        onSignOut={signOut}
      />
    );
  }

  // Lo que no es suyo no se lo daría la API: mejor su panel que un error.
  const catering = pathname.startsWith('/catering');
  if (
    catering ? view !== 'CATERER' : view === 'CATERER' && !SHARED.has(pathname)
  )
    return <Navigate to={HOME[view]} replace />;

  // El asistente ocupa todo el ancho en el móvil, como un chat.
  const chat = pathname === '/asistente';

  return (
    <div className="bg-background flex min-h-svh flex-col">
      <TopNav
        ctx={ctx}
        view={view}
        open={open}
        onOpen={() => setOpenAt(pathname)}
        onClose={() => setOpenAt(null)}
      />
      <main
        key={pathname}
        className={cn(
          'mx-auto flex w-full max-w-[1320px] flex-1 flex-col gap-6',
          chat ? 'p-0 lg:px-10 lg:py-7' : 'px-5 py-7 sm:px-10',
        )}
      >
        <StepBanner view={view} />
        <Outlet context={{ ctx, view }} />
      </main>
    </div>
  );
}

function useSignOut() {
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  return () => {
    logout();
    queryClient.clear();
    navigate('/login', { replace: true });
  };
}

export interface BodasOutletContext {
  ctx: WeddingContext;
  /** En las pantallas de la boda nunca es CATERER: el layout lo lleva a su panel. */
  view: WorkView;
}

/** Contexto en las pantallas que también abre el catering. */
export interface SharedOutletContext {
  ctx: WeddingContext;
  view: BodasView;
}

interface Tab {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
  badge?: number;
  /** Raya separadora antes. */
  sep?: boolean;
}

function useTabs(ctx: WeddingContext, view: BodasView): Tab[] {
  const unread = useUnreadThreads().data?.threads ?? 0;
  const due = dueCount(useReminders(view === 'CATERER' ? null : view).data);
  if (view === 'CATERER')
    return [
      { to: '/catering', label: 'Panel', icon: <LayoutGrid size={16} /> },
      {
        to: '/mensajes',
        label: 'Mensajes',
        icon: <MessageCircle size={16} />,
        badge: unread,
      },
    ];
  if (view === 'PLANNER') {
    // Cada pestaña según el nivel del rol en su área.
    const can = (area: keyof WeddingContext['permissions']['areas']) =>
      ctx.permissions.areas[area] !== 'NONE';
    const tabs: (Tab | false)[] = [
      { to: '/bodas', label: 'Bodas', icon: <CalendarHeart size={16} /> },
      { to: '/asistente', label: 'Asistente', icon: <Sparkles size={16} /> },
      {
        to: '/calendario',
        label: 'Calendario',
        icon: <CalendarDays size={16} />,
      },
      can('venues') && {
        to: '/fincas',
        label: 'Fincas',
        icon: <Building2 size={16} />,
      },
      {
        to: '/recordatorios',
        label: 'Recordatorios',
        icon: <AlarmClock size={16} />,
        badge: due,
      },
      {
        to: '/proveedores',
        label: 'Proveedores',
        icon: <Handshake size={16} />,
        sep: true,
      },
      can('messages') && {
        to: '/mensajes',
        label: 'Mensajes',
        icon: <MessageCircle size={16} />,
        badge: unread,
      },
      can('finance') && {
        to: '/facturacion',
        label: 'Facturación',
        icon: <Receipt size={16} />,
      },
      can('team') && {
        to: '/equipo',
        label: 'Equipo',
        icon: <Users size={16} />,
      },
      canManageLegal(ctx) && {
        to: '/legal',
        label: 'Legal',
        icon: <Scale size={16} />,
      },
      ctx.canManageAgents && {
        to: '/agentes',
        label: 'Agentes',
        icon: <Bot size={16} />,
      },
    ];
    return tabs.filter((t): t is Tab => Boolean(t));
  }
  const venue = ctx.venues[0];
  const one = ctx.venues.length === 1;
  return [
    { to: '/finca', label: 'Panel', icon: <LayoutGrid size={16} />, end: true },
    { to: '/asistente', label: 'Asistente', icon: <Sparkles size={16} /> },
    { to: '/bodas', label: 'Bodas', icon: <CalendarHeart size={16} /> },
    {
      to: '/calendario',
      label: 'Calendario',
      icon: <CalendarDays size={16} />,
    },
    ...ctx.venues.map((v) => ({
      to: `/fincas/${v.id}`,
      label: one ? 'Ficha y espacios' : v.name,
      icon: <Building2 size={16} />,
    })),
    ...(one
      ? [
          {
            to: `/fincas/${venue.id}?tab=disponibilidad`,
            label: 'Disponibilidad',
            icon: <CalendarRange size={16} />,
          },
          {
            to: `/fincas/${venue.id}?tab=personal`,
            label: 'Personal',
            icon: <UserRound size={16} />,
          },
        ]
      : []),
    {
      to: '/mensajes',
      label: 'Mensajes',
      icon: <MessageCircle size={16} />,
      badge: unread,
      sep: true,
    },
    ...(ctx.venues.some((v) => v.role === 'MANAGER')
      ? [
          {
            to: '/facturacion',
            label: 'Facturación',
            icon: <Receipt size={16} />,
          },
        ]
      : []),
  ];
}

function TopNav({
  ctx,
  view,
  open,
  onOpen,
  onClose,
}: {
  ctx: WeddingContext;
  view: BodasView;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const tabs = useTabs(ctx, view);
  const setView = useBodasView((s) => s.setView);
  const signOut = useSignOut();
  const navigate = useNavigate();
  const name = personName(ctx.user);
  const venue = ctx.venues[0];
  const views = viewsOf(ctx);
  const canSwitch = views.length > 1;
  const roleLabel =
    view === 'PLANNER'
      ? 'Administración'
      : view === 'CATERER'
        ? ctx.caterers.map((c) => c.name).join(' · ')
        : ctx.venues.length === 1
          ? venue.name
          : 'Portal de fincas';

  function switchTo(v: BodasView) {
    setView(v);
    onClose();
    navigate(HOME[v]);
  }

  return (
    <header className="bg-card sticky top-0 z-30 border-b print:hidden">
      <div className="mx-auto flex max-w-[1320px] items-center gap-3 px-4 py-2.5 lg:gap-5 lg:px-10 lg:pt-3.5 lg:pb-0">
        <button
          type="button"
          aria-label="Abrir menú"
          aria-expanded={open}
          onClick={onOpen}
          className="flex size-11 flex-none items-center justify-center rounded-[10px] border lg:hidden"
        >
          <Menu size={20} />
        </button>
        <Link
          to={HOME[view]}
          className="flex min-h-11 min-w-0 items-center gap-2.5"
        >
          <Logo />
          <span className="text-[19px] font-extrabold tracking-[-0.02em]">
            {BRAND}
          </span>
          <span className="bg-secondary text-muted-foreground hidden truncate rounded-full px-2.5 py-0.5 text-xs font-semibold sm:inline">
            {roleLabel}
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-2 lg:gap-3">
          {canSwitch && (
            <div
              role="group"
              aria-label="Cambiar de vista"
              className="bg-background hidden gap-0.5 rounded-[10px] border p-[3px] lg:flex"
            >
              {views.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => switchTo(v)}
                  aria-pressed={v === view}
                  className={cn(
                    'min-h-[34px] rounded-lg px-3 text-[13px]',
                    v === view
                      ? 'bg-card font-bold shadow-[0_1px_2px_rgba(31,27,26,.08)]'
                      : 'text-body font-medium',
                  )}
                >
                  {VIEW_LABEL[v]}
                </button>
              ))}
            </div>
          )}
          {view === 'PLANNER' && ctx.permissions.areas.team === 'WRITE' && (
            <Link
              to="/dashboard"
              aria-label="Ajustes avanzados"
              title="Ajustes avanzados"
              className="text-muted-foreground hover:text-foreground hidden size-10 items-center justify-center rounded-[10px] lg:flex"
            >
              <Settings size={18} />
            </Link>
          )}
          <StepsPill view={view} />
          <NoticesBell />
          <Link
            to="/profile"
            title={name}
            aria-label="Mi perfil"
            className="bg-success-soft text-success flex size-9 items-center justify-center rounded-full text-[13px] font-bold"
          >
            {initials(name)}
          </Link>
          <button
            type="button"
            onClick={signOut}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="text-muted-foreground hover:text-foreground hidden size-10 items-center justify-center rounded-[10px] sm:flex"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>

      <nav
        aria-label="Principal"
        className="mx-auto hidden max-w-[1320px] items-stretch gap-0.5 overflow-x-auto px-7 pt-1.5 lg:flex"
      >
        {tabs.map((t) => (
          <span key={t.to} className="flex items-stretch">
            {t.sep && (
              <span aria-hidden="true" className="bg-border mx-2 my-3 w-px" />
            )}
            <TabLink tab={t} />
          </span>
        ))}
      </nav>

      {open && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <nav
            aria-label="Menú"
            className="bg-card flex h-full w-[290px] max-w-[85%] flex-col gap-1.5 overflow-y-auto px-3.5 pt-4.5 pb-6 shadow-[0_10px_30px_rgba(31,27,26,.18)]"
          >
            <div className="flex items-center justify-between px-1.5 pb-3">
              <span className="flex items-center gap-2.5">
                <Logo />
                <span>
                  <span className="block text-lg font-extrabold">{BRAND}</span>
                  <span className="text-muted-foreground block text-xs">
                    {roleLabel}
                  </span>
                </span>
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar menú"
                className="bg-secondary flex size-11 items-center justify-center rounded-full"
              >
                <X size={16} />
              </button>
            </div>
            {tabs.map((t) => (
              <span key={t.to} className="flex flex-col">
                {t.sep && (
                  <span
                    aria-hidden="true"
                    className="bg-secondary mx-1.5 my-2 h-px"
                  />
                )}
                <TabLink tab={t} drawer onClick={onClose} />
              </span>
            ))}
            {view === 'PLANNER' && (
              <TabLink
                tab={{
                  to: '/dashboard',
                  label: 'Ajustes avanzados',
                  icon: <Settings size={16} />,
                }}
                drawer
                onClick={onClose}
              />
            )}
            <div className="mt-auto flex flex-col gap-1 pt-4">
              {canSwitch && (
                <>
                  <div className="text-muted-foreground px-3 pb-1 text-xs font-bold tracking-[0.08em] uppercase">
                    Cambiar de vista
                  </div>
                  {views.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => switchTo(v)}
                      className={cn(
                        'min-h-10 rounded-lg px-3 text-left text-sm',
                        v === view
                          ? 'bg-background font-bold'
                          : 'text-body font-medium',
                      )}
                    >
                      {VIEW_LABEL[v]}
                    </button>
                  ))}
                </>
              )}
              <button
                type="button"
                onClick={signOut}
                className="text-body flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium"
              >
                <LogOut size={16} /> Cerrar sesión
              </button>
            </div>
          </nav>
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={onClose}
            className="flex-1 bg-black/40"
          />
        </div>
      )}
    </header>
  );
}

function NoticesBell() {
  const n = useUnreadNotices().data?.count ?? 0;
  return (
    <NavLink
      to="/avisos"
      aria-label={n ? `Avisos, ${n} sin leer` : 'Avisos'}
      title="Avisos"
      className={({ isActive }) =>
        cn(
          'relative flex size-11 items-center justify-center rounded-[10px]',
          isActive
            ? 'bg-primary-soft text-primary'
            : 'text-body hover:text-foreground',
        )
      }
    >
      <Bell size={20} />
      {n > 0 && (
        <span
          aria-hidden="true"
          className="bg-primary text-primary-foreground absolute top-0.5 right-0 min-w-[18px] rounded-full px-1 text-center text-[11px] leading-[18px] font-bold"
        >
          {n > 99 ? '99+' : n}
        </span>
      )}
    </NavLink>
  );
}

/** Isotipo de Unaly: la U que acuna un anillo (ver apps/web/public/brand). */
function Logo() {
  return (
    <span className="bg-primary flex size-[34px] flex-none items-center justify-center rounded-[10px]">
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M7 6.5V12.5A5 5 0 0 0 17 12.5V6.5"
          stroke="#fbf6f1"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="12" cy="11.9" r="1.75" stroke="#e2b66d" strokeWidth="1.3" />
      </svg>
    </span>
  );
}

function TabLink({
  tab,
  drawer,
  onClick,
}: {
  tab: Tab;
  drawer?: boolean;
  onClick?: () => void;
}) {
  const { pathname, search } = useLocation();
  // Los enlaces a una pestaña de la finca (?tab=…) solo se marcan en esa
  // pestaña; el de la ficha, en el resto.
  const [path, query] = tab.to.split('?');
  const current = new URLSearchParams(search).get('tab');
  const isVenueLink = path.startsWith('/fincas/');
  const tabActive =
    pathname === path &&
    (query
      ? new URLSearchParams(query).get('tab') === current
      : !TAB_ITEMS.has(current ?? ''));
  return (
    <NavLink
      to={tab.to}
      end={tab.end}
      onClick={onClick}
      className={({ isActive }) => {
        const on = isVenueLink ? tabActive : isActive;
        return drawer
          ? cn(
              'flex min-h-11 items-center gap-2.5 rounded-[10px] px-3 text-[15px]',
              on
                ? 'bg-primary-soft text-primary font-bold'
                : 'text-body font-medium',
            )
          : cn(
              'box-border flex min-h-12 flex-none items-center gap-[7px] border-b-[3px] px-3 text-sm whitespace-nowrap',
              on
                ? 'border-primary text-primary font-bold'
                : 'text-body hover:text-foreground border-transparent font-medium',
            );
      }}
    >
      {tab.icon}
      {tab.label}
      {tab.badge ? (
        <span
          className={cn(
            'bg-primary-soft text-primary rounded-full px-[7px] py-px text-xs font-bold',
            drawer && 'ml-auto',
          )}
        >
          {tab.badge}
        </span>
      ) : null}
    </NavLink>
  );
}

/** Pestañas de la finca con entrada propia en el menú de la finca. */
const TAB_ITEMS = new Set(['disponibilidad', 'personal']);

function NoAccess({ title, text }: { title: string; text: string }) {
  const signOut = useSignOut();
  return (
    <div className="bg-background flex min-h-svh items-center justify-center p-6">
      <div className="bg-card flex max-w-md flex-col items-start gap-3 rounded-[18px] border p-8">
        <h1 className="text-2xl font-extrabold tracking-[-0.02em]">{title}</h1>
        <p className="text-body text-[15px] leading-relaxed">{text}</p>
        <Button variant="outline" onClick={signOut}>
          Volver al acceso
        </Button>
      </div>
    </div>
  );
}
