// Confirmación de asistencia a una boda (`GET/POST /rsvp/:token`). Sin login:
// el token del enlace identifica al grupo de invitados.
import { getApiUrl } from './api';

export type AgeGroup = 'ADULT' | 'CHILD' | 'BABY';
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
    /** Ya dieron su permiso para guardar alergias y menús especiales. */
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
    needsBus: boolean;
    allergenIds: string[];
  }[];
  allergens: { id: string; code: string; name: string }[];
  isOpen: boolean;
}

export interface RsvpAnswer {
  id: string;
  attending: boolean;
  dietaryNotes: string | null;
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
  allergenIds: string[];
}

export class RsvpError extends Error {
  constructor(
    readonly status: number,
    message: string,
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
    let message = 'No hemos podido cargar la invitación. Inténtalo de nuevo.';
    try {
      const body = (await res.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // cuerpo vacío o no JSON: mensaje genérico
    }
    throw new RsvpError(res.status, message);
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
  },
): Promise<RsvpView> {
  return call(token, { method: 'POST', body: JSON.stringify(body) });
}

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
