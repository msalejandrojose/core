import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import { addDays, localDate } from '../../domain/services/reminders';
import {
  closesOn,
  coupleNames,
  daysSince,
  mailDue,
  SURVEY_DAYS,
  surveyRecipients,
  type SurveyAudience,
} from '../../domain/services/surveys';
import { SurveyTokenService } from '../../infrastructure/http/survey-token.service';
import {
  WEDDING_SURVEY_REPOSITORY,
  type PastWedding,
  type Survey,
  type SurveyMail,
  type WeddingSurveyRepositoryPort,
} from '../ports/wedding-survey-repository.port';
import { coupleAppUrl } from './album.links';
import { guestSurveyUrl } from './survey.links';

const MAX_ATTEMPTS = 3;

interface Person {
  id: string;
  email: string;
  firstName: string | null;
}

const longDay = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** Manda las encuestas: un correo y, si no contestan, un solo recordatorio. */
@Injectable()
export class SurveyMailUseCases {
  private readonly logger = new Logger(SurveyMailUseCases.name);

  constructor(
    @Inject(WEDDING_SURVEY_REPOSITORY)
    private readonly surveys: WeddingSurveyRepositoryPort,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly tokens: SurveyTokenService,
    private readonly config: ConfigService,
  ) {}

  async run(now = new Date()): Promise<void> {
    const today = localDate(now);
    const [weddings, couple, guests] = await Promise.all([
      this.surveys.weddingsBetween(
        new Date(addDays(today, -SURVEY_DAYS)),
        new Date(addDays(today, -1)),
      ),
      this.surveys.survey('COUPLE'),
      this.surveys.survey('GUESTS'),
    ]);
    for (const w of weddings)
      try {
        await this.wedding(w, couple, guests, now);
      } catch (e) {
        this.logger.error(`Encuestas de ${w.id} sin enviar: ${String(e)}`);
      }
  }

  private async wedding(
    w: PastWedding,
    couple: Survey,
    guests: Survey,
    now: Date,
  ): Promise<void> {
    const [answered, mails, choices] = await Promise.all([
      this.surveys.respondents(w.id),
      this.surveys.mails(w.id),
      this.surveys.choices(w.id),
    ]);
    // Contestan por los dos: con una respuesta basta.
    if (!answered.has(w.id))
      for (const p of await this.surveys.couple(w.id))
        await this.person(w, couple, p, mails, now);
    if (!choices.askGuests) return;
    for (const g of surveyRecipients(await this.surveys.groups(w.id)))
      if (!answered.has(g.id)) await this.person(w, guests, g, mails, now);
  }

  private async person(
    w: PastWedding,
    survey: Survey,
    p: Person,
    mails: SurveyMail[],
    now: Date,
  ): Promise<void> {
    const find = (isReminder: boolean) =>
      mails.find((m) => m.recipientId === p.id && m.isReminder === isReminder);
    const due = mailDue(
      survey,
      daysSince(w.date, now),
      find(false)?.sentAt ?? null,
      now,
    );
    if (!due) return;
    const isReminder = due === 'REMINDER';
    const before = find(isReminder);
    if (before?.sentAt || (before?.attempts ?? 0) >= MAX_ATTEMPTS) return;
    const guestId = survey.audience === 'GUESTS' ? p.id : null;
    const claimed = await this.surveys.claimMail(
      { weddingId: w.id, recipientId: p.id, guestId, isReminder },
      before?.attempts ?? 0,
    );
    if (!claimed) return;
    try {
      await this.mailer.send(this.email(w, survey.audience, p, isReminder));
      await this.surveys.mailSent(w.id, p.id, isReminder, now);
    } catch (e) {
      this.logger.error(`Correo de encuesta fallido en ${w.id}: ${String(e)}`);
    }
  }

  private email(
    w: PastWedding,
    audience: SurveyAudience,
    p: Person,
    isReminder: boolean,
  ) {
    const until = longDay.format(new Date(closesOn(w.date)));
    const names = coupleNames(w);
    const hello = p.firstName ? `Hola, ${p.firstName}. ` : '';
    const once = isReminder
      ? 'No te lo volveremos a recordar.'
      : 'Si no puedes, no pasa nada: solo te lo recordaremos una vez.';
    const guests = audience === 'GUESTS';
    const subject = guests
      ? `¿Qué tal la boda de ${names}?`
      : '¿Cómo fue vuestra boda?';
    const intro = guests
      ? `${hello}Cuéntanos en un minuto qué tal la boda de ${names}. Las notas llegan a la finca y a la organización sin tu nombre. Puedes contestar hasta el ${until}. ${once}`
      : `${hello}Nos gustaría saber cómo fue todo. Si queréis, también podéis dejar una reseña de la finca para otras parejas. Podéis contestar hasta el ${until}.`;
    const url = guests
      ? guestSurveyUrl(this.config, this.tokens.issue(p.id))
      : coupleAppUrl(this.config, '/tabs/home/encuesta');
    return {
      to: p.email,
      subject: isReminder ? `Recordatorio: ${subject}` : subject,
      html: renderActionEmail({
        title: subject,
        intro,
        cta: 'Contestar',
        url,
      }),
      text: `${intro}\n${url}`,
    };
  }
}
