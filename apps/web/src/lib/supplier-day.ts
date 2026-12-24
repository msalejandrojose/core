// El día de la boda para un proveedor (`/supplier-day`). Sin login: el token
// del enlace lo identifica y viaja en una cabecera, nunca en la dirección.
import { getApiUrl } from './api';

export type DayState = 'PENDING' | 'LATE' | 'LIVE' | 'DONE';

export interface SupplierDay {
  now: string;
  open: boolean;
  supplierName: string;
  arrivedAt: string | null;
  wedding: {
    title: string;
    date: string | null;
    venueName: string | null;
    venueCity: string | null;
  };
  items: {
    id: string;
    title: string;
    description: string | null;
    place: string | null;
    mine: boolean;
    state: DayState;
    plannedStartsAt: string;
    expectedStartsAt: string;
    expectedEndsAt: string | null;
  }[];
}

export interface Arrival {
  id: string;
  at: string;
}

export class SupplierDayError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call(
  token: string,
  path = '',
  body?: Arrival,
): Promise<SupplierDay> {
  const res = await fetch(`${getApiUrl()}/supplier-day${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'X-Day-Token': token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let message = 'No se ha podido cargar. Inténtalo de nuevo.';
    try {
      const b = (await res.json()) as { message?: unknown };
      if (typeof b.message === 'string') message = b.message;
    } catch {
      // cuerpo vacío o no JSON: mensaje genérico
    }
    throw new SupplierDayError(res.status, message);
  }
  return res.json() as Promise<SupplierDay>;
}

export const fetchSupplierDay = (token: string) => call(token);
export const sendArrival = (token: string, a: Arrival) =>
  call(token, '/arrived', a);
