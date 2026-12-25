import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WeddingForbiddenError,
  WeddingReviewNotFoundError,
  WeddingVenueNotFoundError,
} from '../../domain/errors/wedding.errors';
import { localDate } from '../../domain/services/reminders';
import {
  average,
  canReplyReviews,
  coupleNames,
  guestSummary,
  KEYS,
  textOf,
} from '../../domain/services/surveys';
import {
  canSeeVenue,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_SURVEY_REPOSITORY,
  type Review,
  type ReviewVenue,
  type WeddingSurveyRepositoryPort,
} from '../ports/wedding-survey-repository.port';
import { HistoryUseCases } from './history.use-cases';
import { venueReviewsUrl } from './survey.links';

/** Bodas de las que se enseñan notas de invitados y comentarios. */
const RECENT = 12;

export interface PublicReviews {
  venue: ReviewVenue;
  average: number | null;
  reviews: Review[];
}

export interface VenueReviewsView extends PublicReviews {
  url: string;
  canReply: boolean;
  guests: {
    weddingId: string;
    couple: string;
    date: Date;
    responses: number;
    ratings: { label: string; average: number }[];
  }[];
  improvements: { weddingId: string; couple: string; text: string }[];
}

/** Las reseñas de una finca: su página pública y la pestaña de la finca. */
@Injectable()
export class VenueReviewsUseCases {
  constructor(
    @Inject(WEDDING_SURVEY_REPOSITORY)
    private readonly surveys: WeddingSurveyRepositoryPort,
    private readonly history: HistoryUseCases,
    private readonly config: ConfigService,
  ) {}

  async public(slug: string): Promise<PublicReviews> {
    const venue = await this.surveys.venue({ slug });
    if (!venue) throw new WeddingVenueNotFoundError(slug);
    return this.of(venue);
  }

  async view(
    actor: WeddingActor,
    venueId: string,
    now = new Date(),
  ): Promise<VenueReviewsView> {
    const venue = await this.visible(actor, venueId);
    const weddings = (
      await this.surveys.venueWeddings(venueId, new Date(localDate(now)))
    ).slice(0, RECENT);
    const ids = weddings.map((w) => w.id);
    const [reviews, guests, couples] = await Promise.all([
      this.of(venue),
      this.surveys.responses(ids, 'GUESTS'),
      this.surveys.responses(ids, 'COUPLE'),
    ]);
    return {
      ...reviews,
      url: venueReviewsUrl(this.config, venue.slug),
      canReply: canReplyReviews(actor, venueId),
      guests: weddings.flatMap((w) => {
        const own = guests.filter((r) => r.weddingId === w.id);
        const ratings = (guestSummary(own) ?? []).flatMap((q) =>
          q.average === null ? [] : [{ label: q.label, average: q.average }],
        );
        return ratings.length
          ? [
              {
                weddingId: w.id,
                couple: coupleNames(w),
                date: w.date,
                responses: own.length,
                ratings,
              },
            ]
          : [];
      }),
      improvements: weddings.flatMap((w) => {
        const response = couples.find((r) => r.weddingId === w.id);
        const text = response && textOf(response.answers, KEYS.improve);
        return text ? [{ weddingId: w.id, couple: coupleNames(w), text }] : [];
      }),
    };
  }

  /** Publica la respuesta de la finca, la cambia o, vacía, la quita. */
  async reply(
    actor: WeddingActor,
    venueId: string,
    reviewId: string,
    input: string,
    now = new Date(),
  ): Promise<VenueReviewsView> {
    await this.visible(actor, venueId);
    if (!canReplyReviews(actor, venueId))
      throw new WeddingForbiddenError('reviews.reply');
    const review = await this.surveys.findReview(reviewId);
    if (!review || review.venueId !== venueId || review.withdrawnAt)
      throw new WeddingReviewNotFoundError();
    const text = input.trim() || null;
    if (text !== review.reply) {
      await this.surveys.setReply(reviewId, text, text ? now : null);
      await this.history.record({ actor }, review.weddingId, [
        {
          section: 'WEDDING',
          action: !text
            ? 'quitó su respuesta a la reseña'
            : review.reply
              ? 'cambió su respuesta a la reseña'
              : 'respondió a la reseña de la pareja',
        },
      ]);
    }
    return this.view(actor, venueId, now);
  }

  private async of(venue: ReviewVenue): Promise<PublicReviews> {
    const reviews = await this.surveys.venueReviews(venue.id);
    return { venue, average: average(reviews.map((r) => r.rating)), reviews };
  }

  private async visible(
    actor: WeddingActor,
    venueId: string,
  ): Promise<ReviewVenue> {
    const venue = await this.surveys.venue({ id: venueId });
    if (!venue || !canSeeVenue(actor, venueId))
      throw new WeddingVenueNotFoundError(venueId);
    return venue;
  }
}
