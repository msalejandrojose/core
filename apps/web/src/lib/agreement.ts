// Lo acordado con un proveedor (`/supplier-agreement`). Sin cuenta: el código
// del enlace viaja en una cabecera.
import { getApiUrl } from './api';

export type Section = 'INCLUDED' | 'EXTRA' | 'DEADLINE' | 'OTHER';

export interface AgreementItem {
  id: string;
  section: Section;
  text: string;
  amountCents: number | null;
  /** YYYY-MM-DD */
  dueDate: string | null;
  source: string | null;
  unclear: boolean;
  answer: 'OK' | 'CHANGE' | null;
  answerNote: string | null;
}

export interface Agreement {
  revision: number;
  state: 'DRAFT' | 'SENT' | 'ASKED' | 'CHANGED' | 'AGREED';
  coupleNames: string;
  date: string | null;
  name: string;
  totalCents: number | null;
  items: AgreementItem[];
  sentBy: string;
  sentAt: string;
  confirmedBy: string | null;
  confirmedAt: string | null;
  supplierNote: string | null;
}

export interface Answer {
  revision: number;
  name: string;
  answers: { itemId: string; answer: 'OK' | 'CHANGE'; note?: string }[];
  note?: string;
}

export class AgreementError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function agreementClient(token: string) {
  async function request(path: string, body?: Answer): Promise<Agreement> {
    let res: Response;
    try {
      res = await fetch(`${getApiUrl()}/supplier-agreement${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          'X-Agreement-Token': token,
          ...(body && { 'Content-Type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
      });
    } catch {
      throw new AgreementError(0, 'No hay conexión. Inténtalo otra vez.');
    }
    if (res.ok) return (await res.json()) as Agreement;
    const error = (await res.json().catch(() => null)) as {
      message?: unknown;
    } | null;
    throw new AgreementError(
      res.status,
      res.status === 429
        ? 'Vas muy deprisa. Espera un minuto y prueba otra vez.'
        : typeof error?.message === 'string'
          ? error.message
          : 'Algo ha fallado. Inténtalo otra vez.',
    );
  }
  return {
    view: () => request(''),
    answer: (body: Answer) => request('/answer', body),
  };
}
