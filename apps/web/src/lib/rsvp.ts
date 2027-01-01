// Confirmación de asistencia a una boda (`GET/POST /rsvp/:token`). Sin login:
// el token del enlace identifica al grupo de invitados.
import { getApiUrl } from './api';
import type { AskSong, RsvpMusic } from './wedding-music';

export type AgeGroup = 'ADULT' | 'CHILD' | 'BABY';
export type Diet = 'VEGETARIAN' | 'VEGAN' | 'PESCATARIAN';
export type RsvpStatus = 'PENDING' | 'ATTENDING' | 'DECLINED';

export interface RsvpView {
  wedding: {
    coupleNames: string;
    date: string | null;
    venueName: string | null;
    venueCity: string | null;
    rsvpDeadline: string | null;
  };
  group: {
    name: string;
    allowedPlusOnes: number;
    respondedAt: string | null;
    responseNote: string | null;
    /** Ya dieron su permiso para guardar alergias, dieta y embarazo. */
    healthConsent: boolean;
  };
  guests: {
    id: string;
    firstName: string;
    lastName: string | null;
    ageGroup: AgeGroup;
    isPlusOne: boolean;
    rsvpStatus: RsvpStatus;
    dietaryNotes: string | null;
    diet: Diet | null;
    isPregnant: boolean;
    severeAllergy: boolean;
    /** Lo apuntó otra persona y falta que lo confirmen. */
    healthPending: boolean;
    needsBus: boolean;
    allergenIds: string[];
  }[];
  allergens: { id: string; code: string; name: string }[];
  isOpen: boolean;
  /** Huella de lo cargado: vuelve al enviar para no pisar otra respuesta. */
  version: string;
  /** La boda ya ha pasado. */
  isOver: boolean;
  /** Es el ejemplo que abren los novios. */
  isPreview: boolean;
  /** `null` si nadie del grupo viene o la boda ya pasó. */
  info: PortalInfo | null;
  /** La web de la boda, si está publicada: allí están su menú y su mesa. */
  site: { url: string; accountUrl: string } | null;
  /** Para pedir canciones; `null` si no viene nadie o ya no se puede. */
  music: RsvpMusic | null;
}

/** Una persona sola: de tú. Un grupo: de vosotros. */
export const isSolo = (v: RsvpView) =>
  v.guests.filter((g) => !g.isPlusOne).length === 1;

export type Course =
  'APPETIZER' | 'STARTER' | 'MAIN' | 'DESSERT' | 'CHILDREN' | 'OTHER';

export interface PortalMenu {
  id: string;
  name: string;
  courses: {
    course: Course;
    dishes: {
      name: string;
      description: string | null;
      allergenIds: string[];
    }[];
  }[];
}

export interface PortalMoment {
  id: string;
  title: string;
  place: string | null;
  mapUrl: string | null;
  state: 'PENDING' | 'LIVE' | 'DONE';
  plannedStartsAt: string;
  startsAt: string;
  endsAt: string | null;
}

/** Los detalles de la boda para este grupo. */
export interface PortalInfo {
  address: string | null;
  mapUrl: string | null;
  googleCalendarUrl: string | null;
  moments: PortalMoment[];
  dressCode: string | null;
  transport: string | null;
  lodging: string | null;
  other: string | null;
  contact: {
    name: string | null;
    phone: string;
    whatsappUrl: string | null;
  } | null;
  /** Solo si alguien del grupo ha confirmado. */
  attending: {
    gifts: string | null;
    showMenu: boolean;
    showTables: boolean;
    menus: PortalMenu[];
    guests: { id: string; menuId: string | null; table: string | null }[];
  } | null;
}

export interface RsvpAnswer {
  id: string;
  attending: boolean;
  dietaryNotes: string | null;
  diet: Diet | null;
  isPregnant: boolean;
  severeAllergy: boolean;
  needsBus: boolean;
  allergenIds: string[];
}

export interface RsvpPlusOne {
  /** Si ya venía en la respuesta anterior: conserva su menú y su mesa. */
  id?: string;
  firstName: string;
  lastName: string | null;
  ageGroup: AgeGroup;
  dietaryNotes: string | null;
  diet: Diet | null;
  isPregnant: boolean;
  severeAllergy: boolean;
  needsBus: boolean;
  allergenIds: string[];
}

export class RsvpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

async function call<T = RsvpView>(
  token: string,
  init?: RequestInit,
  path = '',
): Promise<T> {
  const url = `${getApiUrl()}/rsvp/${encodeURIComponent(token)}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!res.ok) {
    let code: string | undefined;
    let message = 'Algo ha fallado por nuestra parte. Prueba en un momento.';
    try {
      const body = (await res.json()) as { message?: string; code?: string };
      code = body.code;
      if (body.message && res.status < 500) message = body.message;
    } catch {
      // cuerpo vacío o no JSON: mensaje genérico
    }
    throw new RsvpError(res.status, message, code);
  }
  return res.json() as Promise<T>;
}

export function fetchRsvp(token: string): Promise<RsvpView> {
  return call(token);
}

export function submitRsvp(
  token: string,
  body: {
    guests: RsvpAnswer[];
    plusOnes: RsvpPlusOne[];
    note: string | null;
    healthConsent: boolean;
    version: string;
  },
): Promise<RsvpView> {
  return call(token, { method: 'POST', body: JSON.stringify(body) });
}

/** Confirma las alergias y dietas que apuntó otra persona. */
export const confirmDiets = (token: string, version: string) =>
  call(
    token,
    {
      method: 'POST',
      body: JSON.stringify({ version, healthConsent: true }),
    },
    '/confirm-diets',
  );

/** Una canción para la fiesta. */
export const askSong = (token: string, body: AskSong) =>
  call(token, { method: 'POST', body: JSON.stringify(body) }, '/songs');

export type DataRequestKind = 'ACCESS' | 'RECTIFY' | 'ERASE';

/** Pide ver, corregir o borrar los datos de una persona de la invitación. */
export function requestData(
  token: string,
  body: {
    kind: DataRequestKind;
    guestId: string;
    email: string;
    message: string | null;
  },
): Promise<{ dueDate: string }> {
  return call(
    token,
    { method: 'POST', body: JSON.stringify(body) },
    '/data-request',
  );
}

/** En Android el archivo se queda en Descargas: mejor Google Calendar. */
export function calendarUrl(token: string, info: PortalInfo): string | null {
  if (!info.googleCalendarUrl) return null;
  return /Android/i.test(navigator.userAgent)
    ? info.googleCalendarUrl
    : `${getApiUrl()}/rsvp/${encodeURIComponent(token)}/calendar.ics`;
}

// Lo último que se vio, para abrirlo sin cobertura el día de la boda. Sin las
// alergias ni las dietas: son datos de salud y ahí no hacen falta.
const keyOf = (token: string) => `unaly:invitado:${token}`;

export function saveView(token: string, v: RsvpView): void {
  try {
    if (!v.info?.attending || v.isPreview) {
      localStorage.removeItem(keyOf(token));
      return;
    }
    const safe: RsvpView = {
      ...v,
      guests: v.guests.map((g) => ({
        ...g,
        allergenIds: [],
        dietaryNotes: null,
        diet: null,
        isPregnant: false,
        severeAllergy: false,
        healthPending: false,
      })),
      group: { ...v.group, responseNote: null },
    };
    localStorage.setItem(keyOf(token), JSON.stringify(safe));
  } catch {
    // Sin espacio o en modo privado: solo se verá con conexión.
  }
}

export function savedView(token: string): RsvpView | null {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(token)) ?? '') as RsvpView;
    return v.info ? v : null;
  } catch {
    return null;
  }
}

export function forgetView(token: string): void {
  try {
    localStorage.removeItem(keyOf(token));
  } catch {
    // Nada guardado.
  }
}
