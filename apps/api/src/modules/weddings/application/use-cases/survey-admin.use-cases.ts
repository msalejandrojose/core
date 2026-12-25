import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  FORM_REPOSITORY,
  type FormRepositoryPort,
} from '../../../dynamic-forms/application/ports/form-repository.port';
import { validateFormSchema } from '../../../dynamic-forms/application/validators/form-schema.validator';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import { ConfigService } from '@nestjs/config';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
  WeddingReviewNotFoundError,
} from '../../domain/errors/wedding.errors';
import { localDate } from '../../domain/services/reminders';
import {
  answerText,
  canHandleRating,
  canManageSurveys,
  closesOn,
  coupleNames,
  guestAverage,
  guestSummary,
  KEYS,
  LOW_RATING,
  REMINDER_GAP_DAYS,
  starsOf,
  SURVEY_AUDIENCES,
  SURVEY_DAYS,
  surveyState,
  textOf,
  toFields,
  WITHDRAWAL_LABEL,
  type Question,
  type QuestionSummary,
  type SurveyAudience,
  type SurveyState,
  type WithdrawalReason,
} from '../../domain/services/surveys';
import {
  plannerCan,
  plannerSeesAll,
  type WeddingActor,
  type WeddingScope,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_SURVEY_REPOSITORY,
  type PastWedding,
  type Review,
  type Survey,
  type WeddingSurveyRepositoryPort,
} from '../ports/wedding-survey-repository.port';
import { coupleAppUrl } from './album.links';
import { HistoryUseCases } from './history.use-cases';

const DAY_MS = 86_400_000;
/** Una nota baja más antigua que esto ya no pide una llamada. */
const ALERT_DAYS = 90;
const ALERT_WEDDINGS = 500;

export interface SurveyRow {
  wedding: { id: string; couple: string; date: Date; venueName: string | null };
  state: SurveyState;
  closesOn: string;
  /** Notas de la pareja; `null` si no ha contestado. */
  ratings: {
    venue: number | null;
    food: number | null;
    organization: number | null;
    app: number | null;
  } | null;
  guestResponses: number;
  /** `null` con menos de cinco respuestas. */
  guestAverage: number | null;
  review: Review | null;
}

export interface SurveyAlert {
  weddingId: string;
  couple: string;
  rating: number;
  comment: string | null;
  canHandle: boolean;
}

export interface SurveyOverview {
  items: SurveyRow[];
  total: number;
  alerts: SurveyAlert[];
  canManage: boolean;
}

export interface SurveyDetail extends SurveyRow {
  couple: { label: string; answer: string }[];
  guests: QuestionSummary[] | null;
}

export interface SurveyPlanInput {
  questions: Question[];
  firstDay: number;
  reminderDay: number | null;
}

/** Encuestas para la organización: respuestas, preguntas y envíos. */
@Injectable()
export class SurveyAdminUseCases {
  private readonly logger = new Logger(SurveyAdminUseCases.name);

  constructor(
    @Inject(WEDDING_SURVEY_REPOSITORY)
    private readonly surveys: WeddingSurveyRepositoryPort,
    @Inject(FORM_REPOSITORY) private readonly forms: FormRepositoryPort,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly history: HistoryUseCases,
    private readonly config: ConfigService,
  ) {}

  async overview(
    actor: WeddingActor,
    page: { page: number; limit: number },
    now = new Date(),
  ): Promise<SurveyOverview> {
    const scope = this.scope(actor);
    const today = new Date(localDate(now));
    const [{ items, total }, alerts] = await Promise.all([
      this.surveys.pastWeddings(scope, today, page),
      this.alerts(actor, scope, today, now),
    ]);
    return {
      items: await this.rows(items, now),
      total,
      alerts,
      canManage: canManageSurveys(actor),
    };
  }

  /** Todo lo contestado en una boda, menos los mensajes para los novios. */
  async detail(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<SurveyDetail> {
    const wedding = await this.wedding(actor, weddingId);
    const [[row], [couple], guests] = await Promise.all([
      this.rows([wedding], now),
      this.surveys.responses([weddingId], 'COUPLE'),
      this.surveys.responses([weddingId], 'GUESTS'),
    ]);
    return {
      ...row,
      couple: (couple?.schema.fields ?? []).flatMap((f) => {
        const answer = answerText(f, couple.answers);
        return answer ? [{ label: f.label ?? f.key, answer }] : [];
      }),
      guests: guestSummary(guests),
    };
  }

  /** «Ya está hablado»: la nota baja deja de avisar. */
  async handled(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<void> {
    await this.wedding(actor, weddingId);
    if (!canHandleRating(actor, weddingId))
      throw new WeddingForbiddenError('surveys.handle');
    await this.surveys.setHandled(weddingId, actor.userId, now);
  }

  // ── Preguntas y envíos ─────────────────────────────────────────────────

  async plans(actor: WeddingActor): Promise<Survey[]> {
    this.assertManage(actor);
    return Promise.all(SURVEY_AUDIENCES.map((a) => this.surveys.survey(a)));
  }

  async savePlan(
    actor: WeddingActor,
    audience: SurveyAudience,
    input: SurveyPlanInput,
  ): Promise<Survey[]> {
    this.assertManage(actor);
    const { questions, firstDay, reminderDay } = input;
    if (!questions.length)
      throw new WeddingInvalidError('Deja al menos una pregunta.');
    if (questions.some((q) => !q.label.trim()))
      throw new WeddingInvalidError('Hay una pregunta sin texto.');
    if (
      reminderDay !== null &&
      (reminderDay < firstDay + REMINDER_GAP_DAYS || reminderDay >= SURVEY_DAYS)
    )
      throw new WeddingInvalidError(
        `El recordatorio va al menos ${REMINDER_GAP_DAYS} días después del primer correo y antes de que se cierre la encuesta.`,
      );
    const { formId, schema } = await this.surveys.survey(audience);
    const next = {
      version: schema.version + 1,
      fields: toFields(
        questions,
        schema.fields,
        () => `q_${randomBytes(5).toString('hex')}`,
      ),
    };
    const invalid = validateFormSchema(next);
    if (invalid) throw new WeddingInvalidError(invalid);
    await this.forms.update(formId, { schema: next });
    await this.surveys.savePlan(audience, { firstDay, reminderDay });
    return this.plans(actor);
  }

  // ── Retirar una reseña ─────────────────────────────────────────────────

  async withdraw(
    actor: WeddingActor,
    reviewId: string,
    input: { reason: WithdrawalReason; note: string | null },
    now = new Date(),
  ): Promise<void> {
    const review = await this.review(actor, reviewId);
    if (review.withdrawnAt) return;
    await this.surveys.setWithdrawn(reviewId, {
      at: now,
      byId: actor.userId,
      reason: input.reason,
      note: input.note?.trim() || null,
    });
    await this.history.record({ actor }, review.weddingId, [
      {
        section: 'WEDDING',
        action: 'retiró la reseña de la pareja',
        after: WITHDRAWAL_LABEL[input.reason],
      },
    ]);
    if (input.reason !== 'REQUESTED') await this.tellCouple(review.weddingId);
  }

  async restore(actor: WeddingActor, reviewId: string): Promise<void> {
    const review = await this.review(actor, reviewId);
    if (!review.withdrawnAt) return;
    await this.surveys.setWithdrawn(reviewId, null);
    await this.history.record({ actor }, review.weddingId, [
      {
        section: 'WEDDING',
        action: 'volvió a publicar la reseña de la pareja',
      },
    ]);
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async rows(weddings: PastWedding[], now: Date): Promise<SurveyRow[]> {
    const ids = weddings.map((w) => w.id);
    const [couples, guests, reviews] = await Promise.all([
      this.surveys.responses(ids, 'COUPLE'),
      this.surveys.responses(ids, 'GUESTS'),
      this.surveys.reviewsOfWeddings(ids),
    ]);
    return weddings.map((w) => {
      const answers = couples.find((r) => r.weddingId === w.id)?.answers;
      const own = guests.filter((r) => r.weddingId === w.id);
      return {
        wedding: {
          id: w.id,
          couple: coupleNames(w),
          date: w.date,
          venueName: w.venue?.name ?? null,
        },
        state: surveyState(w, now),
        closesOn: closesOn(w.date),
        ratings: answers
          ? {
              venue: starsOf(answers, KEYS.venue),
              food: starsOf(answers, KEYS.food),
              organization: starsOf(answers, KEYS.organization),
              app: starsOf(answers, KEYS.app),
            }
          : null,
        guestResponses: own.length,
        guestAverage: guestAverage(own),
        review: reviews.find((r) => r.weddingId === w.id) ?? null,
      };
    });
  }

  private async alerts(
    actor: WeddingActor,
    scope: WeddingScope,
    today: Date,
    now: Date,
  ): Promise<SurveyAlert[]> {
    const { items } = await this.surveys.pastWeddings(scope, today, {
      page: 1,
      limit: ALERT_WEDDINGS,
    });
    const recent = items.filter(
      (w) =>
        !w.handledAt && now.getTime() - w.date.getTime() <= ALERT_DAYS * DAY_MS,
    );
    const responses = await this.surveys.responses(
      recent.map((w) => w.id),
      'COUPLE',
    );
    return responses.flatMap((r) => {
      const rating = starsOf(r.answers, KEYS.organization);
      const wedding = recent.find((w) => w.id === r.weddingId);
      return rating !== null && rating <= LOW_RATING && wedding
        ? [
            {
              weddingId: r.weddingId,
              couple: coupleNames(wedding),
              rating,
              comment: textOf(r.answers, KEYS.improve),
              canHandle: canHandleRating(actor, r.weddingId),
            },
          ]
        : [];
    });
  }

  private async tellCouple(weddingId: string): Promise<void> {
    const intro =
      'Hemos retirado vuestra reseña de la finca porque no cumple las normas de publicación. En la app podéis ver el motivo y, si creéis que es un error, escribirnos.';
    const url = coupleAppUrl(this.config, '/tabs/home/encuesta');
    for (const person of await this.surveys.couple(weddingId))
      try {
        await this.mailer.send({
          to: person.email,
          subject: 'Hemos retirado vuestra reseña',
          html: renderActionEmail({
            title: 'Vuestra reseña',
            intro,
            cta: 'Ver el motivo',
            url,
          }),
          text: `${intro}\n${url}`,
        });
      } catch (e) {
        this.logger.error(`Aviso de reseña retirada fallido: ${String(e)}`);
      }
  }

  private async review(actor: WeddingActor, id: string): Promise<Review> {
    this.assertManage(actor);
    const review = await this.surveys.findReview(id);
    if (!review) throw new WeddingReviewNotFoundError();
    return review;
  }

  private async wedding(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<PastWedding> {
    const wedding = await this.surveys.pastWedding(weddingId);
    if (!wedding || !plannerCan(actor, 'weddings', 'READ', weddingId))
      throw new WeddingNotFoundError(weddingId);
    return wedding;
  }

  /** Solo la organización, y cada uno sus bodas. */
  private scope(actor: WeddingActor): WeddingScope {
    if (!plannerCan(actor, 'weddings', 'READ'))
      throw new WeddingForbiddenError('surveys.read');
    return plannerSeesAll(actor)
      ? { all: true }
      : {
          all: false,
          venueIds: [],
          weddingIds: actor.planner.onlyWeddingIds ?? [],
        };
  }

  private assertManage(actor: WeddingActor): void {
    if (!canManageSurveys(actor))
      throw new WeddingForbiddenError('surveys.manage');
  }
}
