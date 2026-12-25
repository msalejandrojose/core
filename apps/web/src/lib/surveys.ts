// Encuesta de los invitados (`/guest-survey`) y reseñas públicas de una finca
// (`/venue-reviews`). Sin cuenta: el código del enlace viaja en una cabecera.
import { getApiUrl } from './api';

export interface SurveyQuestion {
  key: string;
  label: string;
  kind: 'STARS' | 'TEXT' | 'YES_NO';
  required: boolean;
  /** Es el mensaje para los novios: lo leen ellos y nadie más. */
  isMessage: boolean;
}

export type SurveyAnswers = Record<string, string | number>;

export interface GuestSurvey {
  state: 'OPEN' | 'CLOSED' | 'NOT_YET';
  firstName: string;
  coupleNames: string;
  coverUrl: string | null;
  questions: SurveyQuestion[];
  answers: SurveyAnswers | null;
  albumUrl: string | null;
}

export interface VenueReviews {
  venueName: string;
  venueCity: string | null;
  average: number | null;
  reviews: {
    id: string;
    rating: number;
    text: string;
    signature: string;
    signsWithNames: boolean;
    /** YYYY-MM */
    month: string;
    reply: string | null;
  }[];
}

export class SurveyError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${getApiUrl()}${path}`, init);
  } catch {
    throw new SurveyError(0, 'No hay conexión. Inténtalo otra vez.');
  }
  if (res.ok) return res;
  const body = (await res.json().catch(() => null)) as {
    message?: unknown;
  } | null;
  throw new SurveyError(
    res.status,
    typeof body?.message === 'string'
      ? body.message
      : 'Algo ha fallado. Inténtalo otra vez.',
  );
}

export async function fetchSurvey(token: string): Promise<GuestSurvey> {
  const res = await request('/guest-survey', {
    headers: { 'X-Survey-Token': token },
  });
  return (await res.json()) as GuestSurvey;
}

export async function sendSurvey(token: string, answers: SurveyAnswers) {
  await request('/guest-survey', {
    method: 'PUT',
    headers: { 'X-Survey-Token': token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers }),
  });
}

export async function fetchVenueReviews(slug: string): Promise<VenueReviews> {
  const res = await request(`/venue-reviews/${encodeURIComponent(slug)}`);
  return (await res.json()) as VenueReviews;
}
