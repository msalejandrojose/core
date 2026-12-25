import { describe, expect, it } from 'vitest';
import {
  canSend,
  feedbackHint,
  feedbackSummary,
  isSurveyPending,
  mailsText,
  shortDay,
  type Feedback,
  type Survey,
  type SurveyQuestion,
} from './survey';

const q = (key: string, required: boolean) =>
  ({ key, required }) as SurveyQuestion;
const feedback = (n: number, over: Partial<Feedback> = {}) =>
  ({ askGuests: true, messages: Array(n).fill({}), ...over }) as Feedback;

describe('encuesta tras la boda', () => {
  it('se puede enviar con lo obligatorio y algo contestado', () => {
    const qs = [q('venue', true), q('app', false)];
    expect(canSend(qs, {})).toBe(false);
    expect(canSend(qs, { app: 4 })).toBe(false);
    expect(canSend(qs, { venue: 5 })).toBe(true);
    expect(canSend([q('improve', false)], { improve: '  ' })).toBe(false);
  });

  it('solo se pide mientras está abierta y sin contestar', () => {
    const s = (state: string, answers: unknown = null) =>
      ({ state, answers }) as Survey;
    expect(isSurveyPending(s('OPEN'))).toBe(true);
    expect(isSurveyPending(s('OPEN', { venue: 5 }))).toBe(false);
    expect(isSurveyPending(s('NOT_YET'))).toBe(false);
    expect(isSurveyPending(null)).toBe(false);
  });

  it('cuenta los mensajes', () => {
    expect(feedbackSummary(feedback(1), 'OPEN')).toBe(
      '1 invitado os ha escrito',
    );
    expect(feedbackSummary(feedback(31), 'OPEN')).toBe(
      '31 invitados os han escrito',
    );
    expect(feedbackSummary(feedback(0), 'NOT_YET')).toBe(
      'Llegarán después de la boda',
    );
    expect(feedbackHint(feedback(1))).toBe('1 mensaje');
    expect(feedbackHint(feedback(0, { askGuests: false }))).toBe(
      'No se les pregunta',
    );
  });

  it('dice cuándo salen los correos', () => {
    expect(mailsText({ firstDay: 2, reminderDay: 8 })).toBe(
      'Un correo dos días después de la boda y un solo recordatorio',
    );
    expect(mailsText({ firstDay: 7, reminderDay: null })).toBe(
      'Un correo 7 días después de la boda',
    );
    expect(shortDay('2027-01-11')).toBe('11 de enero');
  });
});
