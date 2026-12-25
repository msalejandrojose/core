import {
  AlarmClock,
  Bell,
  Bot,
  Building2,
  CalendarDays,
  CalendarClock,
  CalendarHeart,
  CalendarRange,
  ChefHat,
  FileText,
  Handshake,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  MessagesSquare,
  Receipt,
  Scale,
  Settings,
  Sparkles,
  Star,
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
import { useWaiting } from '../instagram/api';
import { useUnreadThreads } from '../operations/api';
import { initials, personName } from '../format';
import {
  HOME,
  mainView,
  plannerRole,
  SHARED,
  viewFor,
  viewsOf,
  type BodasView,
  type WorkView,
} from './views';

/** Marca del producto. */
export const BRAND = 'Unaly';

/**
 * Shell del backoffice de bodas: cabecera con pestañas en escritorio y, en
 * pantallas estrechas, un botón ☰ que abre el menú lateral. El color, el nombre
 * y las secciones salen de los permisos de la cuenta: nadie elige perfil.
 */
export function BodasLayout() {
  const { data: ctx, isLoading, isError } = useWeddingContext();
  const { pathname, search } = useLocation();
  const main = ctx ? mainView(ctx) : null;
  const view = ctx ? viewFor(ctx, pathname, search) : null;
  useRoleColor(main);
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
  if (!view || !main) {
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
            <span className="text-[18px] font-extrabold tracking-[-0.02em]">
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
        main={main}
        view={view}
        open={open}
        onOpen={() => setOpenAt(pathname)}
        onClose={() => setOpenAt(null)}
      />
      <main
        key={`${view}${pathname}`}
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

/** Tiñe el panel con el color del rol (ver `data-role` en index.css). */
function useRoleColor(main: BodasView | null) {
  useEffect(() => {
    if (!main) return;
    const root = document.documentElement;
    root.dataset.role = main.toLowerCase();
    return () => {
      delete root.dataset.role;
    };
  }, [main]);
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
  /** Iniciales y color de una sección que es de otra empresa. */
  mark?: { text: string; className: string };
  /** Direcciones que también son de esta sección. */
  also?: string[];
}

/** Menú de la cuenta: el de su perfil y, detrás, lo que tenga de otros. */
function useTabs(ctx: WeddingContext, main: BodasView): Tab[] {
  const tabs = useMainTabs(ctx, main);
  const others = viewsOf(ctx).filter((v) => v !== main);
  const extra: Tab[] = [];
  if (others.includes('VENUE')) {
    const [venue] = ctx.venues;
    const one = ctx.venues.length === 1;
    extra.push({
      to: '/finca',
      label: one ? venue.name : 'Mis fincas',
      icon: <Building2 size={16} />,
      mark: {
        text: one ? companyInitials(venue.name) : 'F',
        className: 'bg-role-venue',
      },
      // Sin acceso al listado de fincas, la ficha de la suya cuelga de aquí.
      also: [
        '/presupuestos',
        ...(ctx.permissions.areas.venues === 'NONE'
          ? ctx.venues.map((v) => `/fincas/${v.id}`)
          : []),
      ],
    });
  }
  if (others.includes('CATERER')) {
    const [caterer] = ctx.caterers;
    const one = ctx.caterers.length === 1;
    extra.push({
      to: '/catering',
      label: one ? caterer.name : 'Mis caterings',
      icon: <ChefHat size={16} />,
      mark: {
        text: one ? companyInitials(caterer.name) : 'C',
        className: 'bg-role-caterer',
      },
    });
  }
  return [...tabs, ...extra.map((t, i) => ({ ...t, sep: i === 0 }))];
}

/** "Finca El Olivar" → "EO": lo genérico del nombre no distingue. */
function companyInitials(name: string): string {
  const own = initials(
    name.replace(/^(finca|catering|hacienda|masía|pazo)\s+/i, ''),
  );
  return own.length > 1 ? own : initials(name);
}

function useMainTabs(ctx: WeddingContext, view: BodasView): Tab[] {
  const unread = useUnreadThreads().data?.threads ?? 0;
  const waiting =
    useWaiting(view === 'PLANNER' && ctx.canManageAgents).data?.waiting ?? 0;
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
      { to: '/citas', label: 'Citas', icon: <CalendarClock size={16} /> },
    ];
  if (view === 'PLANNER') {
    // Cada pestaña según el nivel del rol en su área, o si le toca por su
    // finca o su catering.
    const can = (area: keyof WeddingContext['permissions']['areas']) =>
      ctx.permissions.areas[area] !== 'NONE';
    const views = viewsOf(ctx);
    const manager = ctx.venues.some((v) => v.role === 'MANAGER');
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
      (can('messages') || views.length > 1) && {
        to: '/mensajes',
        label: 'Mensajes',
        icon: <MessageCircle size={16} />,
        badge: unread,
      },
      {
        to: '/encuestas',
        label: 'Encuestas',
        icon: <Star size={16} />,
      },
      (can('finance') || manager) && {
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
      ctx.canManageAgents && {
        to: '/instagram',
        label: 'Instagram',
        icon: <MessagesSquare size={16} />,
        badge: waiting,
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
    ...(ctx.venues.some((v) => v.role === 'MANAGER')
      ? [
          {
            to: '/presupuestos',
            label: 'Presupuestos',
            icon: <FileText size={16} />,
          },
        ]
      : []),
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
          {
            to: `/fincas/${venue.id}?tab=resenas`,
            label: 'Reseñas',
            icon: <Star size={16} />,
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
  main,
  view,
  open,
  onOpen,
  onClose,
}: {
  ctx: WeddingContext;
  main: BodasView;
  view: BodasView;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const tabs = useTabs(ctx, main);
  const signOut = useSignOut();
  const name = personName(ctx.user);
  const { title, subtitle } = accountOf(ctx, main);
  const settings = main === 'PLANNER' && ctx.permissions.areas.team === 'WRITE';

  return (
    <header className="bg-role sticky top-0 z-30 text-white print:hidden">
      <div className="mx-auto flex max-w-[1320px] items-center gap-3 px-4 py-2.5 lg:gap-5 lg:px-10 lg:pt-3.5 lg:pb-0">
        <button
          type="button"
          aria-label="Abrir menú"
          aria-expanded={open}
          onClick={onOpen}
          className="flex size-11 flex-none items-center justify-center rounded-[10px] border border-white/40 lg:hidden"
        >
          <Menu size={20} />
        </button>
        <Link
          to={HOME[main]}
          className="flex min-h-11 min-w-0 items-center gap-3"
        >
          {main === 'PLANNER' ? (
            <Logo inverse />
          ) : (
            <span
              aria-hidden="true"
              className="text-role flex size-10 flex-none items-center justify-center rounded-xl bg-white text-[15px] font-extrabold"
            >
              {companyInitials(title)}
            </span>
          )}
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-lg leading-tight font-extrabold tracking-[-0.015em]">
              {title}
            </span>
            <span className="truncate text-xs font-semibold">{subtitle}</span>
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-2 lg:gap-3">
          {settings && (
            <Link
              to="/dashboard"
              aria-label="Ajustes avanzados"
              title="Ajustes avanzados"
              className="hidden size-11 items-center justify-center rounded-[10px] hover:bg-white/15 lg:flex"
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
            className="flex min-h-11 items-center gap-2.5"
          >
            <span className="hidden max-w-[180px] truncate text-sm font-semibold xl:inline">
              {name}
            </span>
            <span className="flex size-9 flex-none items-center justify-center rounded-full bg-black/25 text-[13px] font-bold">
              {initials(name)}
            </span>
          </Link>
          <button
            type="button"
            onClick={signOut}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="hidden size-11 items-center justify-center rounded-[10px] hover:bg-white/15 sm:flex"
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
              <span aria-hidden="true" className="mx-2 my-3 w-px bg-white/35" />
            )}
            <TabLink tab={t} view={view} plain={tabs.length > 9} />
          </span>
        ))}
      </nav>

      {open && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <nav
            aria-label="Menú"
            className="bg-card text-foreground flex h-full w-[290px] max-w-[85%] flex-col gap-1.5 overflow-y-auto px-3.5 pb-6 shadow-[0_10px_30px_rgba(31,27,26,.18)]"
          >
            <div className="bg-role -mx-3.5 mb-1.5 flex items-center justify-between gap-3 px-5 py-4 text-white">
              <span className="min-w-0">
                <span className="block text-lg leading-tight font-extrabold">
                  {title}
                </span>
                <span className="block text-[13px]">{subtitle}</span>
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar menú"
                className="flex size-11 flex-none items-center justify-center rounded-full bg-white/20"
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
                <TabLink tab={t} view={view} drawer onClick={onClose} />
              </span>
            ))}
            {settings && (
              <TabLink
                view={view}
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

/** Quién es la cuenta: la organización ve su rol; el resto, su empresa. */
function accountOf(ctx: WeddingContext, main: BodasView) {
  if (main === 'PLANNER') return { title: BRAND, subtitle: plannerRole(ctx) };
  const own = main === 'VENUE' ? ctx.venues : ctx.caterers;
  return {
    title:
      own.length === 1
        ? own[0].name
        : main === 'VENUE'
          ? 'Tus fincas'
          : 'Tus caterings',
    subtitle: `en ${BRAND}`,
  };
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
            ? 'bg-background text-primary'
            : 'text-white hover:bg-white/15',
        )
      }
    >
      <Bell size={20} />
      {n > 0 && (
        <span
          aria-hidden="true"
          className="text-role absolute top-0.5 right-0 min-w-[18px] rounded-full bg-white px-1 text-center text-[12px] leading-[18px] font-bold"
        >
          {n > 99 ? '99+' : n}
        </span>
      )}
    </NavLink>
  );
}

/** Isotipo de Unaly: la U que acuna un anillo (ver apps/web/public/brand). */
function Logo({ inverse }: { inverse?: boolean }) {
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

function TabLink({
  tab,
  view,
  drawer,
  plain,
  onClick,
}: {
  tab: Tab;
  view: BodasView;
  drawer?: boolean;
  /** Sin icono: con muchas pestañas, las últimas no caben ni se ven. */
  plain?: boolean;
  onClick?: () => void;
}) {
  const { pathname, search } = useLocation();
  const on = isTabActive(tab, view, pathname, search);
  return (
    <Link
      to={tab.to}
      onClick={onClick}
      aria-current={on ? 'page' : undefined}
      className={
        drawer
          ? cn(
              'flex min-h-11 items-center gap-2.5 rounded-[10px] px-3 text-[15px]',
              on
                ? 'bg-primary-soft text-primary font-bold'
                : 'text-body font-medium',
            )
          : cn(
              'box-border flex min-h-[46px] flex-none items-center gap-1.5 rounded-t-xl px-2 text-sm min-[1400px]:gap-[7px] min-[1400px]:px-[9px] whitespace-nowrap',
              on
                ? 'bg-background text-primary font-extrabold'
                : 'font-semibold text-white hover:bg-white/15',
            )
      }
    >
      {tab.mark ? (
        <span
          aria-hidden="true"
          className={cn(
            'flex size-[22px] flex-none items-center justify-center rounded-[7px] text-[12px] font-extrabold text-white ring-[1.5px] ring-white/75',
            tab.mark.className,
          )}
        >
          {tab.mark.text}
        </span>
      ) : (
        !plain && tab.icon
      )}
      {tab.label}
      {tab.badge ? (
        <span
          className={cn(
            'rounded-full px-[7px] py-px text-xs font-bold',
            drawer || on
              ? 'bg-primary-soft text-primary'
              : 'text-role bg-white',
            drawer && 'ml-auto',
          )}
        >
          {tab.badge}
        </span>
      ) : null}
    </Link>
  );
}

function isTabActive(
  tab: Tab,
  view: BodasView,
  pathname: string,
  search: string,
): boolean {
  if (tab.also?.includes(pathname)) return true;
  const [path, query] = tab.to.split('?');
  // Los enlaces a una pestaña de la finca (?tab=…) solo se marcan en esa
  // pestaña; el de la ficha, en el resto.
  if (path.startsWith('/fincas/')) {
    const current = new URLSearchParams(search).get('tab');
    return (
      pathname === path &&
      (query
        ? new URLSearchParams(query).get('tab') === current
        : !(view === 'VENUE' && TAB_ITEMS.has(current ?? '')))
    );
  }
  return pathname === path || (!tab.end && pathname.startsWith(`${path}/`));
}

/** Pestañas de la finca con entrada propia en el menú de la finca. */
const TAB_ITEMS = new Set(['disponibilidad', 'personal', 'resenas']);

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
