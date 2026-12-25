import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { parseDay } from './format';
import { useLoad } from './use-load';

type S = components['schemas'];
export type Survey = S['CoupleSurveyDto'];
export type SurveyQuestion = S['SurveyQuestionDto'];
export type SurveyAnswers = Record<string, string | number>;
export type ReviewInput = S['PublishReviewDto'];
export type Feedback = S['GuestFeedbackDto'];
export type FeedbackPatch = S['UpdateGuestFeedbackDto'];

const wedding = (id: string) => ({ params: { path: { id } } });

export function useSurvey(weddingId: string | undefined) {
  return useLoad<Survey>(weddingId, () =>
    apiClient.GET('/weddings/{id}/survey', wedding(weddingId!)),
  );
}

export function sendSurvey(weddingId: string, answers: SurveyAnswers) {
  return apiClient.PUT('/weddings/{id}/survey', {
    ...wedding(weddingId),
    body: { answers },
  });
}

export function publishReview(weddingId: string, body: ReviewInput) {
  return apiClient.PUT('/weddings/{id}/review', {
    ...wedding(weddingId),
    body,
  });
}

export function deleteReview(weddingId: string) {
  return apiClient.DELETE('/weddings/{id}/review', wedding(weddingId));
}

/** Lo que han escrito los invitados y si se les pregunta. */
export function useFeedback(weddingId: string | undefined) {
  return useLoad<Feedback>(weddingId, () =>
    apiClient.GET('/weddings/{id}/guest-feedback', wedding(weddingId!)),
  );
}

export function saveFeedback(weddingId: string, body: FeedbackPatch) {
  return apiClient.PATCH('/weddings/{id}/guest-feedback', {
    ...wedding(weddingId),
    body,
  });
}

/** Pregunta de la que sale la nota de la reseña. */
export const VENUE_QUESTION = 'venue';
/** «¿Qué mejoraríais?»: la única que también lee la finca con su nombre. */
export const IMPROVE_QUESTION = 'improve';

export const isFilled = (v: string | number | undefined) =>
  typeof v === 'string' ? v.trim() !== '' : v !== undefined;

export const canSend = (
  questions: SurveyQuestion[],
  answers: SurveyAnswers,
): boolean =>
  questions.every((q) => !q.required || isFilled(answers[q.key])) &&
  questions.some((q) => isFilled(answers[q.key]));

/** "11 de enero" */
export const shortDay = (value: string) =>
  parseDay(value).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
  });

/** Ha pasado la boda y aún no han contestado. */
export const isSurveyPending = (s: Survey | null): s is Survey =>
  s?.state === 'OPEN' && !s.answers;

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export function feedbackSummary(f: Feedback, state: Survey['state']): string {
  const n = f.messages.length;
  if (n) return plural(n, 'invitado os ha escrito', 'invitados os han escrito');
  if (state === 'NOT_YET') return 'Llegarán después de la boda';
  return 'Todavía no hay mensajes';
}

/** Resumen para la portada. */
export function feedbackHint(f: Feedback | null): string {
  if (!f) return 'De los invitados';
  if (f.messages.length)
    return plural(f.messages.length, 'mensaje', 'mensajes');
  return f.askGuests ? 'Llegarán tras la boda' : 'No se les pregunta';
}

const DAYS = ['un día', 'dos días', 'tres días', 'cuatro días', 'cinco días'];

/** "Un correo dos días después de la boda y un solo recordatorio" */
export function mailsText(f: Pick<Feedback, 'firstDay' | 'reminderDay'>) {
  const when = DAYS[f.firstDay - 1] ?? `${f.firstDay} días`;
  return `Un correo ${when} después de la boda${f.reminderDay === null ? '' : ' y un solo recordatorio'}`;
}

export const WITHDRAWN: Record<
  NonNullable<S['ReviewDto']['withdrawnReason']>,
  string
> = {
  INSULTS: 'tiene insultos',
  PERSONAL_DATA: 'cuenta datos de otras personas',
  NOT_REAL: 'no es de una boda real',
  REQUESTED: 'nos lo pedisteis',
};
