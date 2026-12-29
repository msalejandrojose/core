import {
  Bell,
  ChevronDown,
  ChevronLeft,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { WeddingContext, WeddingDetail } from '../api';
import { formatDay, initials, personName } from '../format';
import { useUnreadNotices } from '../notices/api';
import { StepsPill } from '../onboarding/StepBanner';
import { Logo } from './Logo';
import {
  canSettings,
  companyInitials,
  SETTINGS_HOME,
  type NavGroup,
  type NavItem,
} from './nav';
import { useSignOut } from './use-sign-out';
import { BRAND, HOME, plannerRole, type BodasView } from './views';

interface Active {
  group: NavGroup;
  item: NavItem;
}

/**
 * Cabecera. En escritorio, las pestañas y, pegadas debajo, las secciones de la
 * que está abierta; en pantallas estrechas, el menú lateral.
 */
export function TopNav({
  ctx,
  main,
  view,
  groups,
  active,
  wedding,
  inSettings,
  open,
  onOpen,
  onClose,
}: {
  ctx: WeddingContext;
  main: BodasView;
  view: BodasView;
  groups: NavGroup[];
  active: Active | null;
  /** La boda abierta, cuyas secciones sustituyen a las generales. */
  wedding: WeddingDetail | 'loading' | null;
  /** Están abiertos los ajustes, que también sustituyen a las generales. */
  inSettings: boolean;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const { title, subtitle } =
    wedding === 'loading'
      ? { title: 'Boda', subtitle: 'Cargando…' }
      : wedding
        ? {
            title: wedding.title,
            subtitle: [formatDay(wedding.date), wedding.venue?.name]
              .filter(Boolean)
              .join(' · '),
          }
        : inSettings
          ? { title: 'Ajustes', subtitle: BRAND }
          : accountOf(ctx, main);
  const settings = canSettings(ctx);
  // De dónde se sale con la flecha: de una boda o de los ajustes.
  const back = wedding
    ? 'Todas las bodas'
    : inSettings
      ? `Volver a ${BRAND}`
      : null;
  const label = wedding
    ? 'Secciones de la boda'
    : inSettings
      ? 'Secciones de los ajustes'
      : 'Principal';
  const names = (
    <span className="flex min-w-0 flex-col">
      <span className="truncate text-lg leading-tight font-extrabold tracking-[-0.015em]">
        {title}
      </span>
      <span className="truncate text-[13px] font-semibold">{subtitle}</span>
    </span>
  );

  return (
    <header className="bg-role sticky top-0 z-30 text-white print:hidden">
      <div className="mx-auto flex max-w-[1320px] items-center gap-3 px-4 py-2.5 lg:px-10 lg:pt-3.5 lg:pb-0">
        <button
          type="button"
          aria-label="Abrir menú"
          aria-expanded={open}
          onClick={onOpen}
          className="flex size-11 flex-none items-center justify-center rounded-[10px] border border-white/40 lg:hidden"
        >
          <Menu size={20} />
        </button>
        {back ? (
          <>
            <Link
              to="/bodas"
              aria-label={back}
              title={back}
              className="hidden size-11 flex-none items-center justify-center rounded-[10px] border border-white/40 hover:bg-white/15 lg:flex"
            >
              <ChevronLeft size={20} />
            </Link>
            <span className="flex min-h-11 min-w-0 items-center">{names}</span>
          </>
        ) : (
          <Link
            to={HOME[main]}
            className="flex min-h-11 min-w-0 items-center gap-3"
          >
            {main === 'PLANNER' ? (
              <Logo inverse />
            ) : (
              <span
                aria-hidden="true"
                className="text-role hidden size-10 flex-none items-center justify-center rounded-xl bg-white text-[15px] font-extrabold sm:flex"
              >
                {companyInitials(title)}
              </span>
            )}
            {names}
          </Link>
        )}

        <div className="ml-auto flex flex-none items-center gap-1 sm:gap-2">
          {/* En el móvil no cabe junto al nombre de la boda. */}
          <span className={cn(wedding && 'hidden sm:block')}>
            <StepsPill view={view} />
          </span>
          {main !== 'CATERER' && (
            <NavLink
              to="/asistente"
              aria-label="Asistente"
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border text-[15px] font-bold lg:px-4',
                  isActive
                    ? 'bg-background text-primary border-transparent'
                    : 'border-white/45 hover:bg-white/15',
                )
              }
            >
              <Sparkles size={18} />
              <span className="hidden lg:inline">Asistente</span>
            </NavLink>
          )}
          <NoticesBell />
          <AccountMenu ctx={ctx} settings={settings} />
        </div>
      </div>

      <TabRow label={label} className="hidden pt-2 lg:block">
        {groups.map((g) => (
          <GroupTab key={g.label} group={g} on={g === active?.group} />
        ))}
      </TabRow>
      {active && active.group.items.length > 1 && (
        <TabRow
          label={`Dentro de ${active.group.label}`}
          className="bg-card text-foreground hidden border-b lg:block"
        >
          {active.group.items.map((i) => (
            <SectionTab key={i.to} item={i} on={i === active.item} />
          ))}
        </TabRow>
      )}

      {open && (
        <Drawer
          label={back ? label : 'Menú'}
          title={title}
          subtitle={subtitle}
          back={back}
          groups={groups}
          active={active}
          settings={settings}
          onClose={onClose}
        />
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

// ── Pestañas (escritorio) ────────────────────────────────────────────────

/** Fila de pestañas. Si no caben todas, la activa queda siempre a la vista. */
function TabRow({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = nav.current;
    const on = el?.querySelector<HTMLElement>('[aria-current]');
    if (el && on)
      el.scrollLeft =
        on.offsetLeft - el.offsetLeft - (el.clientWidth - on.clientWidth) / 2;
  });
  return (
    <div className={className}>
      <nav
        ref={nav}
        aria-label={label}
        className="mx-auto flex max-w-[1320px] items-stretch gap-1 overflow-x-auto px-7 [scrollbar-width:none]"
      >
        {children}
      </nav>
    </div>
  );
}

function GroupTab({ group, on }: { group: NavGroup; on: boolean }) {
  const many = group.items.length > 1;
  return (
    <>
      {group.sep && (
        <span
          aria-hidden="true"
          className="mx-2 my-3 w-px flex-none bg-white/35"
        />
      )}
      <Link
        to={group.items[0].to}
        aria-current={on ? (many ? 'true' : 'page') : undefined}
        className={cn(
          'flex min-h-[46px] flex-none items-center gap-2 rounded-t-xl px-3.5 text-[15px] whitespace-nowrap xl:px-[18px]',
          on
            ? cn(
                'text-primary font-extrabold',
                // Blanca cuando sigue en la fila de debajo.
                many ? 'bg-card' : 'bg-background',
              )
            : 'font-semibold hover:bg-white/15',
        )}
      >
        <Mark group={group} />
        {group.label}
        <Badge n={badgeOf(group)} inverse={!on} />
      </Link>
    </>
  );
}

function SectionTab({ item, on }: { item: NavItem; on: boolean }) {
  return (
    <Link
      to={item.to}
      aria-current={on ? 'page' : undefined}
      className={cn(
        'flex min-h-12 flex-none items-center gap-2 border-b-[3px] px-3.5 text-[15px] whitespace-nowrap xl:px-[18px]',
        on
          ? 'border-primary text-primary font-extrabold'
          : 'text-body hover:text-foreground border-transparent font-semibold',
      )}
    >
      {item.label}
      <Badge n={item.badge} />
    </Link>
  );
}

const badgeOf = (group: NavGroup) =>
  group.items.reduce((n, i) => n + (i.badge ?? 0), 0);

function Badge({ n, inverse }: { n?: number; inverse?: boolean }) {
  if (!n) return null;
  return (
    <span
      className={cn(
        'flex-none rounded-full px-[7px] py-px text-xs font-extrabold',
        inverse ? 'text-role bg-white' : 'bg-primary-soft text-primary',
      )}
    >
      {n}
    </span>
  );
}

function Mark({ group }: { group: NavGroup }) {
  if (!group.mark) return null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-[22px] flex-none items-center justify-center rounded-[7px] text-[12px] font-extrabold text-white ring-[1.5px] ring-white/75',
        group.mark.className,
      )}
    >
      {group.mark.text}
    </span>
  );
}

// ── Menú lateral (móvil) ─────────────────────────────────────────────────

/** Las pestañas, en vertical: al tocar una se despliegan sus secciones. */
function Drawer({
  label,
  title,
  subtitle,
  back,
  groups,
  active,
  settings,
  onClose,
}: {
  label: string;
  title: string;
  subtitle: string;
  /** Texto para salir de una boda o de los ajustes. */
  back: string | null;
  groups: NavGroup[];
  active: Active | null;
  settings: boolean;
  onClose: () => void;
}) {
  const signOut = useSignOut();
  // Una abierta a la vez; al entrar, la de la pantalla en la que se está.
  const [expanded, setExpanded] = useState(active?.group.label ?? null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex lg:hidden">
      <nav
        aria-label={label}
        className="bg-card text-foreground flex h-full w-[310px] max-w-[84%] flex-col overflow-y-auto overscroll-contain pb-5"
      >
        <div className="bg-role mb-2 flex flex-none items-center justify-between gap-3 py-3.5 pr-3.5 pl-6 text-white">
          <span className="min-w-0">
            <span className="block text-lg leading-tight font-extrabold tracking-[-0.015em]">
              {title}
            </span>
            <span className="block text-[13px] font-semibold">{subtitle}</span>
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
        {back && (
          <Link
            to="/bodas"
            onClick={onClose}
            className="text-primary flex min-h-12 flex-none items-center gap-2 px-6 text-[15px] font-bold"
          >
            <ChevronLeft size={16} /> {back}
          </Link>
        )}
        {groups.map((g) => (
          <DrawerGroup
            key={g.label}
            group={g}
            active={g === active?.group ? active.item : null}
            expanded={expanded === g.label}
            onToggle={() => setExpanded(expanded === g.label ? null : g.label)}
            onClose={onClose}
          />
        ))}
        <span
          aria-hidden="true"
          className="bg-border mx-6 my-3 h-px flex-none"
        />
        <Link to="/profile" onClick={onClose} className={minor}>
          Mi perfil
        </Link>
        {settings && (
          <Link to={SETTINGS_HOME} onClick={onClose} className={minor}>
            Ajustes
          </Link>
        )}
        <button type="button" onClick={signOut} className={minor}>
          Cerrar sesión
        </button>
      </nav>
      <button
        type="button"
        aria-label="Cerrar menú"
        onClick={onClose}
        className="flex-1 bg-black/40"
      />
    </div>
  );
}

const minor =
  'text-body flex min-h-11 flex-none items-center px-6 text-left text-[15px] font-semibold';

function DrawerGroup({
  group,
  active,
  expanded,
  onToggle,
  onClose,
}: {
  group: NavGroup;
  /** Su sección abierta, si es el grupo de la pantalla. */
  active: NavItem | null;
  expanded: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const many = group.items.length > 1;
  const row = cn(
    'flex min-h-[54px] w-full flex-none items-center gap-2.5 pr-5 pl-6 text-left text-lg font-extrabold tracking-[-0.015em]',
    active && 'text-primary',
    active && !many && 'bg-primary-soft',
  );
  const inside = (
    <>
      <Mark group={group} />
      <span className="flex-1">{group.label}</span>
      <Badge n={many && expanded ? 0 : badgeOf(group)} />
    </>
  );
  return (
    <>
      {group.sep && (
        <span
          aria-hidden="true"
          className="bg-border mx-6 my-2 h-px flex-none"
        />
      )}
      {many ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={onToggle}
          className={row}
        >
          {inside}
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={cn(
              'flex-none transition-transform motion-reduce:transition-none',
              expanded && 'rotate-180',
            )}
          />
        </button>
      ) : (
        <Link
          to={group.items[0].to}
          onClick={onClose}
          aria-current={active ? 'page' : undefined}
          className={row}
        >
          {inside}
        </Link>
      )}
      {many && expanded && (
        <div className="flex flex-none flex-col px-3 pt-0.5 pb-2.5">
          {group.items.map((i) => (
            <Link
              key={i.to}
              to={i.to}
              onClick={onClose}
              aria-current={i === active ? 'page' : undefined}
              className={cn(
                'flex min-h-[46px] items-center gap-2.5 rounded-[10px] pr-3 pl-7 text-[15px]',
                i === active
                  ? 'bg-primary-soft text-primary font-extrabold'
                  : 'text-body font-semibold',
              )}
            >
              <span className="flex-1">{i.label}</span>
              <Badge n={i.badge} />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

// ── Cuenta y avisos ──────────────────────────────────────────────────────

/** En el móvil estas opciones están al final del menú lateral. */
function AccountMenu({
  ctx,
  settings,
}: {
  ctx: WeddingContext;
  settings: boolean;
}) {
  const signOut = useSignOut();
  const name = personName(ctx.user);
  const item = 'min-h-11 gap-2.5 rounded-lg px-3 text-[15px] font-semibold';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Tu cuenta"
        title={name}
        className="hidden min-h-11 items-center gap-2.5 rounded-full lg:flex"
      >
        <span className="hidden max-w-[180px] truncate text-sm font-semibold xl:inline">
          {name}
        </span>
        <span className="flex size-10 flex-none items-center justify-center rounded-full bg-black/25 text-[13px] font-extrabold">
          {initials(name)}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[230px] rounded-xl p-1.5">
        <DropdownMenuItem asChild className={item}>
          <Link to="/profile">
            <UserRound /> Mi perfil
          </Link>
        </DropdownMenuItem>
        {settings && (
          <DropdownMenuItem asChild className={item}>
            <Link to={SETTINGS_HOME}>
              <Settings /> Ajustes
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={signOut} className={item}>
          <LogOut /> Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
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
