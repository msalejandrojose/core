// El presupuesto de una finca (`/couple-offer`). Sin cuenta: el código del
// enlace viaja en una cabecera.
import { getApiUrl } from './api';

export interface OfferLine {
  kind: 'SPACE' | 'MENU' | 'EXTRA' | 'FREE';
  name: string;
  unitCents: number;
  perGuest: boolean;
  quantity: number;
  totalCents: number;
  detail: string | null;
}

export interface CoupleOffer {
  revision: number;
  state:
    | 'DRAFT'
    | 'SENT'
    | 'VIEWED'
    | 'INTERESTED'
    | 'ACCEPTED'
    | 'DECLINED'
    | 'EXPIRED'
    | 'SIGNED'
    | 'CANCELLED';
  /** Lo está mirando la finca, para ver cómo queda. */
  preview: boolean;
  venueName: string;
  venuePhone: string | null;
  coupleNames: string;
  /** YYYY-MM-DD */
  date: string | null;
  guests: number;
  lines: OfferLine[];
  discountCents: number;
  totalCents: number;
  validUntil: string;
  asksSignature: boolean;
  depositCents: number | null;
  cancellationText: string | null;
  paymentText: string | null;
  signature: { name: string; email: string; canDownload: boolean } | null;
}

export interface Signer {
  revision: number;
  name: string;
  idNumber: string;
  email: string;
}

export class OfferError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Las llamadas de un enlace. */
export function offerClient(token: string, preview: boolean) {
  async function request(path: string, body?: unknown): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(`${getApiUrl()}/couple-offer${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          'X-Offer-Token': token,
          ...(preview && { 'X-Offer-Preview': '1' }),
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new OfferError(0, 'No hay conexión. Inténtalo otra vez.');
    }
    if (res.ok) return res;
    const error = (await res.json().catch(() => null)) as {
      message?: unknown;
    } | null;
    throw new OfferError(
      res.status,
      res.status === 429
        ? 'Vais muy deprisa. Esperad un minuto y probad otra vez.'
        : typeof error?.message === 'string'
          ? error.message
          : 'Algo ha fallado. Inténtalo otra vez.',
    );
  }
  const json = async (res: Promise<Response>) =>
    (await (await res).json()) as CoupleOffer;

  return {
    view: () => json(request('')),
    interested: () => request('/interested', {}),
    message: (text: string) => request('/message', { text }),
    /** Un enlace al correo para guardarlo en su cuenta. */
    account: (email: string) => request('/account', { email }),
    code: (signer: Signer) => request('/sign/code', signer),
    sign: (revision: number, code: string) =>
      json(request('/sign', { revision, code })),
    copy: () => request('/copy', {}),
    pdf: async () => (await request('/pdf')).blob(),
  };
}

export function euros(cents: number): string {
  const [int, dec] = (Math.abs(cents) / 100).toFixed(2).split('.');
  const miles = int.replace(/\B(?=(\d{3})+$)/g, '.');
  return `${cents < 0 ? '-' : ''}${miles}${dec === '00' ? '' : `,${dec}`} €`;
}

const format = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-ES', { ...options, timeZone: 'UTC' }).format(
    new Date(day),
  );

/** "Sábado, 26 de junio de 2027" */
export function longDay(day: string): string {
  const s = format(day, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/** "26 de junio" */
export const shortDay = (day: string) =>
  format(day, { day: 'numeric', month: 'long' });
/** "15 de enero de 2027" */
export const dayAndYear = (day: string) =>
  format(day, { day: 'numeric', month: 'long', year: 'numeric' });
