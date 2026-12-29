import type { WeddingContext } from '../api';
import { dueCount, useReminders } from '../assistant/api';
import { initials } from '../format';
import { useWaiting } from '../instagram/api';
import { canManageLegal } from '../legal/model';
import { useUnreadThreads } from '../operations/api';
import { mainView, viewsOf, type BodasView, type WorkView } from './views';

/** Una sección: lo que se abre al tocar una entrada del menú. */
export interface NavItem {
  to: string;
  label: string;
  badge?: number;
  /** Solo esa dirección, no las que cuelgan de ella. */
  end?: boolean;
  /** Direcciones que también son de esta sección. */
  also?: string[];
}

/** Una pestaña principal. Con varias secciones abre una segunda fila. */
export interface NavGroup {
  label: string;
  items: NavItem[];
  /** Raya separadora antes. */
  sep?: boolean;
  /** Iniciales y color de una sección que es de otra empresa. */
  mark?: { text: string; className: string };
}

type MaybeItem = NavItem | false;

/**
 * Agrupa las secciones que ve la cuenta. Sin ninguna no hay pestaña, y si solo
 * queda una la pestaña lleva su nombre.
 */
function group(label: string, ...items: MaybeItem[]): NavGroup[] {
  const own = items.filter((i): i is NavItem => Boolean(i));
  if (!own.length) return [];
  return [{ label: own.length === 1 ? own[0].label : label, items: own }];
}

/** Menú de la cuenta: el de su perfil y, detrás, lo que tenga de otros. */
export function useNav(ctx: WeddingContext, main: BodasView): NavGroup[] {
  const unread = useUnreadThreads().data?.threads ?? 0;
  const due = dueCount(useReminders(main === 'CATERER' ? null : main).data);
  const waiting =
    useWaiting(main === 'PLANNER' && ctx.canManageAgents).data?.waiting ?? 0;
  const own =
    main === 'PLANNER'
      ? plannerNav(ctx, unread, due, waiting)
      : main === 'VENUE'
        ? venueNav(ctx, unread)
        : catererNav(unread);
  return [...own, ...otherProfiles(ctx, main)];
}

function plannerNav(
  ctx: WeddingContext,
  unread: number,
  due: number,
  /** Conversaciones de Instagram que esperan a una persona. */
  waiting: number,
): NavGroup[] {
  // Cada sección según el nivel del rol en su área, o si le toca por su finca
  // o su catering.
  const can = (area: keyof WeddingContext['permissions']['areas']) =>
    ctx.permissions.areas[area] !== 'NONE';
  const views = viewsOf(ctx);
  const manager = ctx.venues.some((v) => v.role === 'MANAGER');
  return [
    ...group('Bodas', { to: '/bodas', label: 'Bodas' }),
    ...group(
      'Agenda',
      { to: '/calendario', label: 'Calendario' },
      { to: '/citas', label: 'Citas' },
      { to: '/recordatorios', label: 'Recordatorios', badge: due },
    ),
    ...group(
      'Mensajes',
      (can('messages') || views.length > 1) && {
        to: '/mensajes',
        label: 'Mensajes',
        badge: unread,
      },
      canSettings(ctx) && { to: '/whatsapp', label: 'WhatsApp' },
      ctx.canManageAgents && {
        to: '/instagram',
        label: 'Instagram',
        badge: waiting,
      },
      canSettings(ctx) && { to: '/leads', label: 'Interesados' },
    ),
    ...group(
      'Fincas y proveedores',
      can('venues') && {
        to: '/fincas',
        label: 'Fincas',
        // Los presupuestos de una finca se abren desde su ficha.
        also: views.includes('VENUE') ? undefined : ['/presupuestos'],
      },
      { to: '/proveedores', label: 'Proveedores' },
    ),
    ...group(
      'Gestión',
      (can('finance') || manager) && {
        to: '/facturacion',
        label: 'Facturación',
      },
      { to: '/encuestas', label: 'Encuestas' },
      ctx.canManageAgents && { to: '/agentes', label: 'Agentes' },
      canManageLegal(ctx) && { to: '/legal', label: 'Legal' },
      // Quien entra en los ajustes lo tiene allí, junto a los usuarios.
      can('team') && !canSettings(ctx) && { to: '/equipo', label: 'Equipo' },
    ),
  ];
}

/** Quién entra en los ajustes: la administración. */
export const canSettings = (ctx: WeddingContext) =>
  mainView(ctx) === 'PLANNER' && ctx.permissions.areas.team === 'WRITE';

/** Menú de los ajustes, que sustituye al general mientras están abiertos. */
export const SETTINGS_NAV: NavGroup[] = [
  ...group(
    'Usuarios',
    { to: '/users', label: 'Usuarios' },
    { to: '/equipo', label: 'Equipo' },
    { to: '/roles', label: 'Roles' },
  ),
  ...group(
    'Envíos',
    // Tipos de cuenta y Webhooks son técnicas: se abren por su dirección.
    {
      to: '/notifications/deliveries',
      label: 'Enviados',
      also: ['/notifications/webhooks'],
    },
    { to: '/notifications/message-types', label: 'Plantillas' },
    {
      to: '/notifications/accounts',
      label: 'Cuentas de envío',
      also: ['/notifications/account-types'],
    },
  ),
  ...group(
    'Contenido',
    { to: '/forms', label: 'Formularios' },
    { to: '/files', label: 'Archivos' },
  ),
  // Lo que solo se toca de vez en cuando y pide saber del tema.
  ...group(
    'Técnico',
    // La ficha y el editor de un workflow cuelgan de /workflows/:key.
    {
      to: '/workflows/definitions',
      label: 'Workflows',
      also: ['/workflows'],
    },
    { to: '/workflows/runs', label: 'Ejecuciones' },
    { to: '/workflows/events', label: 'Eventos' },
    { to: '/ai/models', label: 'Modelos' },
    { to: '/ai/usage', label: 'Consumo' },
  ),
];

export const SETTINGS_HOME = '/users';

/** Lleva la gerencia de una sola finca: sus precios caben en el menú. */
export const managesOne = (ctx: WeddingContext) =>
  ctx.venues.filter((v) => v.role === 'MANAGER').length === 1;

function venueNav(ctx: WeddingContext, unread: number): NavGroup[] {
  const manager = ctx.venues.some((v) => v.role === 'MANAGER');
  // Con varias fincas, cada una es una sección y su ficha lleva sus pestañas.
  const one = ctx.venues.length === 1 ? ctx.venues[0] : null;
  const tab = (t: string) => `/fincas/${one?.id}?tab=${t}`;
  return [
    ...group('Panel', { to: '/finca', label: 'Panel', end: true }),
    ...group('Bodas', {
      to: '/bodas',
      label: 'Bodas',
      also: one ? [tab('bodas')] : undefined,
    }),
    ...group(
      'Agenda',
      { to: '/calendario', label: 'Calendario' },
      one !== null && { to: tab('disponibilidad'), label: 'Disponibilidad' },
      { to: '/citas', label: 'Citas' },
    ),
    ...group(
      'Ventas',
      manager && { to: '/presupuestos', label: 'Presupuestos' },
      // Con varias fincas hay que saber de cuál: se abre desde Presupuestos.
      managesOne(ctx) && {
        to: '/presupuestos/precios',
        label: 'Precios y condiciones',
      },
      manager && { to: '/facturacion', label: 'Comisiones de Unaly' },
    ),
    ...group('Mensajes', { to: '/mensajes', label: 'Mensajes', badge: unread }),
    ...(one
      ? group(
          'Mi finca',
          { to: tab('ficha'), label: 'Ficha' },
          { to: tab('espacios'), label: 'Espacios' },
          { to: tab('carta'), label: 'Carta' },
          { to: tab('personal'), label: 'Personal' },
          manager && { to: tab('equipo'), label: 'Accesos' },
          { to: tab('resenas'), label: 'Reseñas' },
        )
      : group(
          'Mis fincas',
          ...ctx.venues.map((v) => ({ to: `/fincas/${v.id}`, label: v.name })),
        )),
  ];
}

function catererNav(unread: number): NavGroup[] {
  return [
    ...group('Panel', { to: '/catering', label: 'Panel' }),
    ...group('Mensajes', { to: '/mensajes', label: 'Mensajes', badge: unread }),
    ...group('Citas', { to: '/citas', label: 'Citas' }),
  ];
}

/** La finca o el catering de quien entra con otro perfil, al final del menú. */
function otherProfiles(ctx: WeddingContext, main: BodasView): NavGroup[] {
  const others = viewsOf(ctx).filter((v) => v !== main);
  const extra: NavGroup[] = [];
  if (others.includes('VENUE')) {
    const [venue] = ctx.venues;
    const one = ctx.venues.length === 1;
    const label = one ? venue.name : 'Mis fincas';
    extra.push({
      label,
      items: [
        {
          to: '/finca',
          label,
          // Sin acceso al listado de fincas, la ficha de la suya cuelga de aquí.
          also: [
            '/presupuestos',
            ...(ctx.permissions.areas.venues === 'NONE'
              ? ctx.venues.map((v) => `/fincas/${v.id}`)
              : []),
          ],
        },
      ],
      mark: {
        text: one ? companyInitials(venue.name) : 'F',
        className: 'bg-role-venue',
      },
    });
  }
  if (others.includes('CATERER')) {
    const [caterer] = ctx.caterers;
    const one = ctx.caterers.length === 1;
    const label = one ? caterer.name : 'Mis caterings';
    extra.push({
      label,
      items: [{ to: '/catering', label }],
      mark: {
        text: one ? companyInitials(caterer.name) : 'C',
        className: 'bg-role-caterer',
      },
    });
  }
  return extra.map((g, i) => ({ ...g, sep: i === 0 }));
}

/** Menú de una boda, que sustituye al general mientras está abierta. */
export function weddingNav(
  ctx: WeddingContext,
  view: WorkView,
  id: string,
): NavGroup[] {
  // Como organizador, cada área según el rol (Finanzas no ve invitados…).
  const { areas, specials } = ctx.permissions;
  const planner = view === 'PLANNER';
  const guests = !planner || areas.guests !== 'NONE';
  const to = (path: string) => `/bodas/${id}/${path}`;
  return [
    ...group('Resumen', { to: `/bodas/${id}`, label: 'Resumen', end: true }),
    ...group(
      'Preparativos',
      { to: to('tareas'), label: 'Tareas' },
      { to: to('documentos'), label: 'Documentos' },
      (!planner || specials.history) && {
        to: to('historial'),
        label: 'Historial',
      },
    ),
    // La finca no ve importes de la pareja.
    ...group(
      'Presupuesto',
      planner &&
        areas.finance !== 'NONE' && {
          to: to('presupuesto'),
          label: 'Presupuesto',
        },
    ),
    ...group(
      'Invitados',
      guests && { to: to('invitados'), label: 'Lista' },
      guests && { to: to('invitaciones'), label: 'Invitaciones' },
    ),
    ...group(
      'Banquete',
      { to: to('menus'), label: 'Menús' },
      guests && { to: to('mesas'), label: 'Mesas' },
      guests && { to: to('entregas'), label: 'Entregas' },
    ),
    ...group(
      'El día',
      { to: to('cronograma'), label: 'Cronograma' },
      { to: to('operativa'), label: 'Espacios y personal' },
      // La finca y el catering no entran en el álbum ni en la música.
      planner && guests && { to: to('musica'), label: 'Música' },
      { to: to('directo'), label: 'En directo' },
      planner && guests && { to: to('album'), label: 'Álbum' },
    ),
    ...group(
      'Mensajes',
      (!planner || areas.messages !== 'NONE') && {
        to: to('mensajes'),
        label: 'Mensajes',
      },
    ),
  ];
}

/** La boda abierta, si la pantalla es de una. */
export function weddingIdOf(pathname: string): string | undefined {
  const id = /^\/bodas\/([^/]+)/.exec(pathname)?.[1];
  return id === 'nueva' ? undefined : id;
}

/** Con una sola finca, las pestañas de su ficha están en el menú. */
export const venueTabsInMenu = (
  ctx: WeddingContext,
  main: BodasView | null,
  venueId: string,
) =>
  main === 'VENUE' && ctx.venues.length === 1 && ctx.venues[0].id === venueId;

/** Grupo y sección de la pantalla abierta. */
export function activeNav(
  groups: NavGroup[],
  pathname: string,
  search: string,
): { group: NavGroup; item: NavItem } | null {
  const find = (on: (item: NavItem) => boolean | undefined) => {
    let best: { group: NavGroup; item: NavItem } | null = null;
    for (const g of groups)
      for (const item of g.items)
        // Si una sección cuelga de otra, la más concreta.
        if (on(item) && (!best || item.to.length > best.item.to.length))
          best = { group: g, item };
    return best;
  };
  // Antes la sección de esa dirección que otra a la que también pertenezca.
  return (
    find((i) => matches(i.to, i.end, pathname, search)) ??
    find((i) => i.also?.some((to) => matches(to, false, pathname, search)))
  );
}

function matches(
  to: string,
  end: boolean | undefined,
  pathname: string,
  search: string,
): boolean {
  const [path, query] = to.split('?');
  // Las secciones de la ficha de la finca se distinguen por ?tab=.
  if (query)
    return (
      pathname === path &&
      new URLSearchParams(query).get('tab') ===
        (new URLSearchParams(search).get('tab') ?? 'ficha')
    );
  return pathname === path || (!end && pathname.startsWith(`${path}/`));
}

/** "Finca El Olivar" → "EO": lo genérico del nombre no distingue. */
export function companyInitials(name: string): string {
  const own = initials(
    name.replace(/^(finca|catering|hacienda|masía|pazo)\s+/i, ''),
  );
  return own.length > 1 ? own : initials(name);
}
