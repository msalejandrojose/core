import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
  WeddingReviewNotFoundError,
  WeddingSurveyClosedError,
} from '../../domain/errors/wedding.errors';
import type { ChangeEntry } from '../../domain/services/history';
import {
  cleanAnswers,
  closesOn,
  isCouple,
  KEYS,
  signatures,
  surveyState,
  textOf,
  type SurveyAnswers,
  type SurveyField,
  type SurveyState,
} from '../../domain/services/surveys';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import {
  WEDDING_REPOSITORY,
  type WeddingDetail,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import {
  WEDDING_SURVEY_REPOSITORY,
  type Review,
  type SurveyChoices,
  type WeddingSurveyRepositoryPort,
} from '../ports/wedding-survey-repository.port';
import { assertAnswers } from './guest-survey.use-cases';
import { HistoryUseCases } from './history.use-cases';
import { venueReviewsUrl } from './survey.links';

export interface CoupleSurveyView {
  state: SurveyState;
  closesOn: string | null;
  fields: SurveyField[];
  answers: SurveyAnswers | null;
  /** De qué finca es la reseña; `null` si la boda no tiene finca. */
  venueName: string | null;
  signatures: { names: string; anonymous: string } | null;
  review: Review | null;
  /** Página pública de la finca. */
  reviewsUrl: string | null;
}

export interface GuestMessage {
  id: string;
  name: string;
  text: string;
  at: Date;
}

export interface GuestFeedbackView extends SurveyChoices {
  messages: GuestMessage[];
  /** Cuántos han contestado, con mensaje o sin él. */
  responses: number;
  /** Cuándo sale el correo y cuándo el recordatorio, en días tras la boda. */
  firstDay: number;
  reminderDay: number | null;
}

export interface ReviewInput {
  rating: number;
  text: string;
  signsWithNames: boolean;
}

/** Lo que hacen los novios: contestar, publicar su reseña y leer mensajes. */
@Injectable()
export class CoupleSurveyUseCases {
  constructor(
    @Inject(WEDDING_SURVEY_REPOSITORY)
    private readonly surveys: WeddingSurveyRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    private readonly history: HistoryUseCases,
    private readonly config: ConfigService,
  ) {}

  async view(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<CoupleSurveyView> {
    const wedding = await this.own(actor, weddingId);
    const [survey, response, [review]] = await Promise.all([
      this.surveys.survey('COUPLE'),
      this.surveys.findResponse(weddingId),
      this.surveys.reviewsOfWeddings([weddingId]),
    ]);
    const venueId = review?.venueId ?? wedding.venue?.id;
    const venue = venueId ? await this.surveys.venue({ id: venueId }) : null;
    const { date } = wedding;
    return {
      state: surveyState(wedding, now),
      closesOn: date && closesOn(date),
      fields: survey.schema.fields,
      answers: response?.answers ?? null,
      venueName: venue?.name ?? null,
      signatures: date && signatures({ ...wedding, date }),
      review: review ?? null,
      reviewsUrl: venue && venueReviewsUrl(this.config, venue.slug),
    };
  }

  async answer(
    actor: WeddingActor,
    weddingId: string,
    input: SurveyAnswers,
    now = new Date(),
  ): Promise<CoupleSurveyView> {
    await this.open(actor, weddingId, now);
    const { schema } = await this.surveys.survey('COUPLE');
    const answers = cleanAnswers(schema, input);
    assertAnswers(schema, answers);
    await this.surveys.saveResponse({
      weddingId,
      guestId: null,
      answers,
      schema,
    });
    return this.view(actor, weddingId, now);
  }

  // ── Reseña ─────────────────────────────────────────────────────────────

  async publish(
    actor: WeddingActor,
    weddingId: string,
    input: ReviewInput,
    now = new Date(),
  ): Promise<CoupleSurveyView> {
    const { wedding, date } = await this.open(actor, weddingId, now);
    if (!wedding.venue)
      throw new WeddingInvalidError('Vuestra boda no tiene finca.');
    const text = input.text.trim();
    if (!text) throw new WeddingInvalidError('Escribid algo en la reseña.');
    const [before] = await this.surveys.reviewsOfWeddings([weddingId]);
    if (before?.withdrawnAt)
      throw new WeddingSurveyClosedError(
        'Unaly ha retirado esta reseña. Escribidnos si creéis que es un error.',
      );
    const signed = signatures({ ...wedding, date });
    await this.surveys.saveReview({
      weddingId,
      venueId: before?.venueId ?? wedding.venue.id,
      rating: input.rating,
      text,
      signsWithNames: input.signsWithNames,
      signature: input.signsWithNames ? signed.names : signed.anonymous,
      weddingDate: date,
    });
    await this.record(actor, weddingId, {
      section: 'WEDDING',
      action: before
        ? 'cambió su reseña de la finca'
        : 'publicó su reseña de la finca',
    });
    return this.view(actor, weddingId, now);
  }

  /** Cuando quieran, también con la encuesta cerrada. */
  async removeReview(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<CoupleSurveyView> {
    await this.own(actor, weddingId);
    const [review] = await this.surveys.reviewsOfWeddings([weddingId]);
    if (!review) throw new WeddingReviewNotFoundError();
    await this.surveys.deleteReview(review.id);
    await this.record(actor, weddingId, {
      section: 'WEDDING',
      action: 'borró su reseña de la finca',
    });
    return this.view(actor, weddingId, now);
  }

  // ── Los invitados ──────────────────────────────────────────────────────

  async feedback(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<GuestFeedbackView> {
    await this.own(actor, weddingId);
    const [choices, survey, responses] = await Promise.all([
      this.surveys.choices(weddingId),
      this.surveys.survey('GUESTS'),
      this.surveys.responses([weddingId], 'GUESTS'),
    ]);
    return {
      ...choices,
      askMessage: choices.askGuests && choices.askMessage,
      firstDay: survey.firstDay,
      reminderDay: survey.reminderDay,
      responses: responses.length,
      messages: responses.flatMap((r) => {
        const text = textOf(r.answers, KEYS.message);
        return text
          ? [{ id: r.id, name: r.guestName ?? '', text, at: r.updatedAt }]
          : [];
      }),
    };
  }

  async saveChoices(
    actor: WeddingActor,
    weddingId: string,
    input: Partial<SurveyChoices>,
  ): Promise<GuestFeedbackView> {
    await this.own(actor, weddingId);
    const before = await this.surveys.choices(weddingId);
    await this.surveys.saveChoices(weddingId, input);
    const texts: [keyof SurveyChoices, string][] = [
      ['askGuests', 'si se pregunta a los invitados qué tal la boda'],
      ['askMessage', 'si se pide un mensaje a los invitados'],
    ];
    const yesNo = (v: boolean) => (v ? 'Sí' : 'No');
    await this.record(
      actor,
      weddingId,
      ...texts.flatMap(([key, what]): ChangeEntry[] => {
        const after = input[key];
        return after === undefined || after === before[key]
          ? []
          : [
              {
                section: 'WEDDING',
                action: `cambió ${what}`,
                before: yesNo(before[key]),
                after: yesNo(after),
              },
            ];
      }),
    );
    return this.feedback(actor, weddingId);
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private record(
    actor: WeddingActor,
    weddingId: string,
    ...entries: ChangeEntry[]
  ): Promise<void> {
    return this.history.record({ actor }, weddingId, entries);
  }

  private async open(
    actor: WeddingActor,
    weddingId: string,
    now: Date,
  ): Promise<{ wedding: WeddingDetail; date: Date }> {
    const wedding = await this.own(actor, weddingId);
    const state = surveyState(wedding, now);
    if (state === 'NOT_YET' || !wedding.date)
      throw new WeddingSurveyClosedError(
        'Podréis contestar desde el día siguiente a la boda.',
      );
    if (state === 'CLOSED') throw new WeddingSurveyClosedError();
    return { wedding, date: wedding.date };
  }

  /** Solo la pareja: los mensajes son suyos y la encuesta la contestan ellos. */
  private async own(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<WeddingDetail> {
    const wedding = await this.weddings.findById(weddingId);
    if (!wedding) throw new WeddingNotFoundError(weddingId);
    if (!isCouple(actor, weddingId))
      throw new WeddingForbiddenError('surveys.couple');
    return wedding;
  }
}
