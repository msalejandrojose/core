// La web de cada boda (`/wedding-sites/:slug`): la parte pública y, con la
// cuenta de cada invitado, lo suyo.
import { getApiUrl } from './api';
import type { GiveBody, GuestGiftList } from './wedding-gifts';
import type { AskSong, GuestMusic } from './wedding-music';
import type {
  AgeGroup,
  PortalInfo,
  PortalMenu,
  PortalMoment,
  RsvpStatus,
  RsvpView,
} from './rsvp';

export type SiteStyle = 'PLUM' | 'OLIVE' | 'NIGHT';

export interface SitePhoto {
  id: string;
  caption: string | null;
  width: number;
  height: number;
  url: string;
  thumbUrl: string;
}

export interface PublicSite {
  slug: string;
  style: SiteStyle;
  access: 'ANYONE' | 'GUESTS';
  partners: string[];
  /** Hay que entrar: lo demás viene vacío. */
  locked: boolean;
  isPreview: boolean;
  signedIn: boolean;
  date: string | null;
  isOver: boolean;
  coverUrl: string | null;
  venue: {
    name: string;
    city: string | null;
    address: string | null;
    mapUrl: string | null;
    text: string | null;
  } | null;
  moments: PortalMoment[];
  googleCalendarUrl: string | null;
  menus: PortalMenu[];
  photos: SitePhoto[];
  dressCode: string | null;
  transport: string | null;
  lodging: string | null;
  other: string | null;
}

export interface MySiteGuest {
  id: string;
  firstName: string;
  lastName: string | null;
  ageGroup: AgeGroup;
  rsvpStatus: RsvpStatus;
  needsBus: boolean;
  allergenIds: string[];
  table: string | null;
  menuId: string | null;
  /** Entre cuáles puede elegir. */
  optionIds: string[];
}

export interface MySite {
  isPreview: boolean;
  me: { guestId: string; firstName: string; email: string } | null;
  guests: MySiteGuest[];
  showMenu: boolean;
  showTables: boolean;
  menus: PortalMenu[];
  allergens: RsvpView['allergens'];
  picking: { until: string | null; open: boolean; enabled: boolean };
  gifts: string | null;
  /** Hay lista: está en `/boda/<slug>/regalos`. */
  hasGiftList: boolean;
  /** Se piden canciones: en `/boda/<slug>/canciones`. */
  hasMusic: boolean;
  contact: PortalInfo['contact'];
  rsvpUrl: string | null;
  rsvpOpen: boolean;
  albumUrl: string | null;
}

export interface Invitation {
  people: { id: string; firstName: string; hasAccount: boolean }[];
}

export class SiteError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

const NO_NETWORK =
  'No hay conexión. Comprueba tus datos o el wifi y vuelve a probar.';

/** Una foto: con el almacenamiento local, la dirección es relativa a la API. */
export const photoUrl = (url: string) =>
  url.startsWith('/') ? `${getApiUrl()}${url}` : url;

// ── La sesión ────────────────────────────────────────────────────────────

const memory = new Map<string, string>();
const keyOf = (slug: string) => `boda:${slug}`;

export function savedSession(slug: string): string | null {
  try {
    return localStorage.getItem(keyOf(slug)) ?? memory.get(slug) ?? null;
  } catch {
    return memory.get(slug) ?? null;
  }
}

export function saveSession(slug: string, session: string | null): void {
  if (session) memory.set(slug, session);
  else memory.delete(slug);
  try {
    if (session) localStorage.setItem(keyOf(slug), session);
    else localStorage.removeItem(keyOf(slug));
  } catch {
    // En modo privado vale hasta que se cierre la página.
  }
}

// ── La API ───────────────────────────────────────────────────────────────

export class SiteApi {
  constructor(
    readonly slug: string,
    /** Enlace de prueba de los novios. */
    readonly preview: string | null,
  ) {}

  site = () => this.call<PublicSite>('');
  mine = () => this.call<MySite>('/me');
  chooseMenu = (guestId: string, menuId: string) =>
    this.call<MySite>('/me/menu', { guestId, menuId });
  gifts = () => this.call<GuestGiftList>('/gifts');
  /** Por qué no puede poner esa cantidad; `null` si puede. */
  giftProblem = async (giftId: string, amountCents: number) =>
    (
      await this.call<{ problem: string | null }>(`/gifts/${giftId}/check`, {
        amountCents,
      })
    ).problem;
  giveGift = (giftId: string, body: GiveBody) =>
    this.call<GuestGiftList>(`/gifts/${giftId}`, body);
  cancelGift = (id: string) =>
    this.call<GuestGiftList>('/gifts/cancel', { id });
  music = () => this.call<GuestMusic>('/music');
  askSong = (body: AskSong) => this.call<GuestMusic>('/music', body);
  voteSong = (id: string, on: boolean) =>
    this.call<GuestMusic>(`/music/${id}/vote`, { on });
  removeSong = (id: string) => this.call<GuestMusic>(`/music/${id}/remove`, {});
  invitation = (token: string) =>
    this.call<Invitation>('/invitation', { token });
  forgot = (email: string) => this.call<void>('/forgot', { email });

  register = (body: {
    token: string;
    guestId: string;
    email: string;
    password: string;
  }) => this.enter('/register', body);
  login = (body: { email: string; password: string }) =>
    this.enter('/login', body);
  reset = (body: { token: string; password: string }) =>
    this.enter('/reset', body);

  async logout(): Promise<void> {
    // Aunque no haya conexión, aquí se sale.
    await this.call('/logout', {}).catch(() => undefined);
    saveSession(this.slug, null);
  }

  private async enter(path: string, body: object): Promise<void> {
    const { session } = await this.call<{ session: string }>(path, body);
    saveSession(this.slug, session);
  }

  private async call<T>(path: string, body?: object): Promise<T> {
    const session = savedSession(this.slug);
    let res: Response;
    try {
      res = await fetch(
        `${getApiUrl()}/wedding-sites/${encodeURIComponent(this.slug)}${path}`,
        {
          method: body ? 'POST' : 'GET',
          headers: {
            ...(body && { 'Content-Type': 'application/json' }),
            ...(session && { 'X-Guest-Session': session }),
            ...(this.preview && { 'X-Site-Preview': this.preview }),
          },
          body: body && JSON.stringify(body),
        },
      );
    } catch {
      throw new SiteError(0, NO_NETWORK);
    }
    const data = (await res.json().catch(() => null)) as
      (T & { message?: string; code?: string }) | null;
    if (res.ok) return data as T;
    if (res.status === 429)
      throw new SiteError(429, 'Demasiados intentos. Espera un minuto.');
    throw new SiteError(
      res.status,
      (res.status < 500 && data?.message) ||
        'Algo ha fallado por nuestra parte. Prueba en un momento.',
      data?.code,
    );
  }
}

// ── La dirección ─────────────────────────────────────────────────────────

/** `/boda/<slug>`; vacío si se abre la página sin boda. */
export const slugOf = (path: string) =>
  decodeURIComponent(/^\/boda\/([^/]+)/.exec(path)?.[1] ?? '').toLowerCase();

/** Lo que va en su propia dirección, para poder mandarla. */
export type SitePage = 'regalos' | 'canciones';

export const pageOf = (path: string) =>
  (/^\/boda\/[^/]+\/(regalos|canciones)\/?$/.exec(path)?.[1] ??
    null) as SitePage | null;

/**
 * Los códigos van detrás de `#`, que no llega a los registros de ningún
 * servidor: la invitación, el enlace para otra contraseña o el de prueba.
 */
export function hashCode(
  hash: string,
): { kind: 'invitacion' | 'clave' | 'ver'; token: string } | null {
  const m = /^#(invitacion|clave|ver)=([\w-]+)$/.exec(hash);
  return m && { kind: m[1] as 'invitacion', token: m[2] };
}

// ── El calendario ────────────────────────────────────────────────────────

/** El mismo evento que se manda a Google, como fichero para los demás. */
export function calendarFile(googleUrl: string): string {
  const q = new URL(googleUrl).searchParams;
  const [start, end] = (q.get('dates') ?? '').split('/');
  const day = start.length === 8 ? ';VALUE=DATE' : '';
  const text = (v: string | null) =>
    (v ?? '').replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Unaly//Boda//ES',
    'BEGIN:VEVENT',
    `UID:${start}-${encodeURIComponent(q.get('text') ?? '')}@unaly`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART${day}:${start}`,
    `DTEND${day}:${end}`,
    `SUMMARY:${text(q.get('text'))}`,
    `LOCATION:${text(q.get('location'))}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
