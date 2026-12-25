import { Inject, Injectable } from '@nestjs/common';
import { validateFormAnswers } from '../../../dynamic-forms/application/validators/form-answers.validator';
import type { PersistedFormSchema } from '../../../dynamic-forms/application/validators/field-spec';
import {
  WeddingInvalidError,
  WeddingSurveyClosedError,
  WeddingSurveyLinkError,
} from '../../domain/errors/wedding.errors';
import {
  cleanAnswers,
  closesOn,
  coupleNames,
  KEYS,
  surveyState,
  type SurveyAnswers,
  type SurveyField,
  type SurveyState,
} from '../../domain/services/surveys';
import { SurveyTokenService } from '../../infrastructure/http/survey-token.service';
import {
  WEDDING_ALBUM_REPOSITORY,
  type WeddingAlbumRepositoryPort,
} from '../ports/wedding-album-repository.port';
import {
  WEDDING_SITE_REPOSITORY,
  type WeddingSiteRepositoryPort,
} from '../ports/wedding-site-repository.port';
import {
  WEDDING_SURVEY_REPOSITORY,
  type WeddingSurveyRepositoryPort,
} from '../ports/wedding-survey-repository.port';
import { AlbumFiles } from './album-files';
import { SiteFiles } from './site-files';

export interface GuestSurveyView {
  state: SurveyState;
  firstName: string;
  coupleNames: string;
  closesOn: string;
  fields: SurveyField[];
  /** Lo que contestó, para poder cambiarlo. */
  answers: SurveyAnswers | null;
  coverUrl: string | null;
  albumUrl: string | null;
}

/** Las preguntas de una boda: sin el mensaje, si los novios no lo piden. */
export function questionsFor(
  schema: PersistedFormSchema,
  askMessage: boolean,
): PersistedFormSchema {
  return askMessage
    ? schema
    : {
        ...schema,
        fields: schema.fields.filter((f) => f.key !== KEYS.message),
      };
}

/** Lanza el primer error, con el nombre de la pregunta. */
export function assertAnswers(
  schema: PersistedFormSchema,
  answers: SurveyAnswers,
): void {
  const { valid, errors } = validateFormAnswers(schema, answers);
  if (valid) return;
  const [key, error] = Object.entries(errors)[0];
  const label = schema.fields.find((f) => f.key === key)?.label;
  throw new WeddingInvalidError(label ? `${label}: ${error}.` : `${error}.`);
}

/** La encuesta de un invitado, sin cuenta: la abre el enlace del correo. */
@Injectable()
export class GuestSurveyUseCases {
  constructor(
    @Inject(WEDDING_SURVEY_REPOSITORY)
    private readonly surveys: WeddingSurveyRepositoryPort,
    @Inject(WEDDING_ALBUM_REPOSITORY)
    private readonly albums: WeddingAlbumRepositoryPort,
    @Inject(WEDDING_SITE_REPOSITORY)
    private readonly sites: WeddingSiteRepositoryPort,
    private readonly tokens: SurveyTokenService,
    private readonly albumFiles: AlbumFiles,
    private readonly siteFiles: SiteFiles,
  ) {}

  async view(token: string, now = new Date()): Promise<GuestSurveyView> {
    const { guest, wedding, schema, state } = await this.load(token, now);
    const [response, album, cover] = await Promise.all([
      this.surveys.findResponse(guest.id),
      this.albums.find(wedding.id),
      this.sites.publishedCover(wedding.id),
    ]);
    return {
      state,
      firstName: guest.firstName,
      coupleNames: coupleNames(wedding),
      closesOn: closesOn(wedding.date),
      fields: state === 'OPEN' ? schema.fields : [],
      answers: response?.answers ?? null,
      coverUrl: cover && (await this.siteFiles.url(cover)),
      albumUrl:
        album && !album.purgedAt && album.guestsSeeAll
          ? this.albumFiles.publicUrl('album', album.token)
          : null,
    };
  }

  async submit(
    token: string,
    input: SurveyAnswers,
    now = new Date(),
  ): Promise<void> {
    const { guest, wedding, schema, state } = await this.load(token, now);
    if (state !== 'OPEN') throw new WeddingSurveyClosedError();
    const answers = cleanAnswers(schema, input);
    assertAnswers(schema, answers);
    await this.surveys.saveResponse({
      weddingId: wedding.id,
      guestId: guest.id,
      answers,
      schema,
    });
  }

  private async load(token: string, now: Date) {
    const guest = await this.surveys.findGuest(this.tokens.verify(token));
    const wedding = guest && (await this.surveys.pastWedding(guest.weddingId));
    if (!wedding) throw new WeddingSurveyLinkError();
    const [survey, choices] = await Promise.all([
      this.surveys.survey('GUESTS'),
      this.surveys.choices(wedding.id),
    ]);
    return {
      guest,
      wedding,
      schema: questionsFor(survey.schema, choices.askMessage),
      state: choices.askGuests ? surveyState(wedding, now) : 'CLOSED',
    } as const;
  }
}
