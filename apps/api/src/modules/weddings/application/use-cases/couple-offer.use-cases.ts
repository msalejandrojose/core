import {
  createHash,
  createHmac,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  escapeHtml,
  renderActionEmail,
} from '../../../iam/domain/services/action-email';
import {
  MAGIC_LINK_TTL_MS,
  MagicLinkUseCase,
} from '../../../iam/application/use-cases/magic-link.use-case';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import { UploadFileUseCase } from '../../../storage/application/use-cases/upload-file.use-case';
import {
  WeddingInvalidError,
  WeddingOfferChangedError,
  WeddingOfferLinkError,
  WeddingUserTypeConflictError,
} from '../../domain/errors/wedding.errors';
import {
  CODE_ATTEMPTS,
  CODE_MINUTES,
  CODE_SENDS_PER_DAY,
  CODE_WAIT_SECONDS,
  COPY_MINUTES,
  euros,
  isExpired,
  longDay,
  MAX_MESSAGES,
  offerState,
  parseIdNumber,
  type OfferState,
} from '../../domain/services/offers';
import { localDate } from '../../domain/services/reminders';
import { renderOfferPdf } from '../../infrastructure/pdf/offer-pdf';
import {
  WEDDING_LEGAL_REPOSITORY,
  type WeddingLegalRepositoryPort,
} from '../ports/wedding-legal-repository.port';
import {
  WEDDING_OFFER_REPOSITORY,
  type Offer,
  type OfferSignature,
  type WeddingOfferRepositoryPort,
} from '../ports/wedding-offer-repository.port';
import { NoticesUseCases } from './notices.use-cases';
import { offerFileName, offerUrl } from './offer.links';
import { OffersUseCases, type PdfFile } from './offers.use-cases';
import { WeddingActorResolver } from './wedding-actor.resolver';

const MINUTE = 60_000;
const NOT_NOW = 'Este presupuesto ya no se puede firmar.';

export interface CoupleOfferView {
  offer: Offer;
  state: OfferState;
  /** Quien lo mira es la finca, para ver cómo queda. */
  preview: boolean;
  /** Acaban de firmar: la copia se puede bajar aquí y no solo del correo. */
  canDownloadSigned: boolean;
}

export interface SignerInput {
  revision: number;
  name: string;
  idNumber: string;
  email: string;
}

/** Lo que hace la pareja con su enlace, sin cuenta: ver, contestar y firmar. */
@Injectable()
export class CoupleOfferUseCases {
  private readonly logger = new Logger(CoupleOfferUseCases.name);

  constructor(
    @Inject(WEDDING_OFFER_REPOSITORY)
    private readonly offers: WeddingOfferRepositoryPort,
    private readonly finca: OffersUseCases,
    private readonly notices: NoticesUseCases,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    private readonly files: UploadFileUseCase,
    @Inject(WEDDING_LEGAL_REPOSITORY)
    private readonly legal: WeddingLegalRepositoryPort,
    private readonly config: ConfigService,
    private readonly actors: WeddingActorResolver,
    private readonly magicLink: MagicLinkUseCase,
  ) {}

  async view(
    token: string,
    preview = false,
    now = new Date(),
  ): Promise<CoupleOfferView> {
    const offer = await this.byToken(token, preview);
    if (offer.status === 'SENT' && !preview && !offer.viewedAt)
      await this.offers.markFirst(offer.id, 'viewedAt', now);
    return {
      offer,
      state: offerState(offer, localDate(now)),
      preview,
      canDownloadSigned: justSigned(offer, now),
    };
  }

  /**
   * El firmado lleva el DNI y el enlace puede haber pasado por más gente:
   * desde aquí solo se baja un rato después de firmar.
   */
  async pdf(
    token: string,
    preview = false,
    now = new Date(),
  ): Promise<PdfFile> {
    const offer = await this.byToken(token, preview);
    if (offer.signature && !justSigned(offer, now))
      throw new WeddingInvalidError(
        'La copia firmada está en el correo de quien firmó.',
      );
    return this.finca.pdfOf(offer);
  }

  async interested(token: string, now = new Date()): Promise<void> {
    const offer = await this.byToken(token);
    if (offer.status !== 'SENT' || isExpired(offer, localDate(now)))
      throw new WeddingOfferChangedError('Este presupuesto ha caducado.');
    if (offer.acceptedAt || offer.declinedAt)
      throw new WeddingOfferChangedError(
        'Ya le habéis contestado desde vuestra cuenta. Podéis cambiarlo allí.',
      );
    if (await this.offers.markFirst(offer.id, 'interestedAt', now))
      await this.tell(offer, 'INTERESTED', now);
  }

  async message(token: string, text: string, now = new Date()): Promise<void> {
    const offer = await this.byToken(token);
    const body = text.trim();
    if (!body) throw new WeddingInvalidError('Escribe el mensaje.');
    if ((await this.offers.countMessages(offer.id)) >= MAX_MESSAGES)
      throw new WeddingInvalidError(
        'Ya habéis mandado muchos mensajes desde aquí. Llamad a la finca.',
      );
    await this.offers.event(offer.id, 'MESSAGE', body);
    await this.tell(offer, 'MESSAGE', now);
  }

  /**
   * Un enlace a su correo para guardarlo en su cuenta, que se crea si no la
   * tienen. No se guarda nada hasta que entran: así nadie mete un presupuesto
   * en la cuenta de otro. Responde igual tengan cuenta o no.
   */
  async account(token: string, input: { email: string }): Promise<void> {
    const offer = await this.byToken(token);
    const email = input.email.trim().toLowerCase();
    try {
      const user = await this.actors.findOrCreateUser({
        email,
        userType: 'APP',
        firstName: null,
        lastName: null,
      });
      if (user.isDeactivated()) return;
      await this.magicLink.send(
        user,
        {
          subject: `Guardad el presupuesto de ${offer.venue.name}`,
          title: 'Vuestro presupuesto, en vuestra cuenta',
          intro: `Con este enlace entráis en vuestra cuenta de Unaly, sin contraseña, y guardáis el presupuesto de ${offer.venue.name} para compararlo con otros. La finca no ve vuestra cuenta. El enlace dura 30 minutos. Si no lo habéis pedido, no hagáis nada.`,
          cta: 'Guardar el presupuesto',
        },
        MAGIC_LINK_TTL_MS,
        { presupuesto: offer.token },
      );
    } catch (e) {
      if (!(e instanceof WeddingUserTypeConflictError)) throw e;
      await this.mailer.send({
        to: email,
        subject: 'Usad otro correo para guardar el presupuesto',
        html: renderActionEmail({
          title: 'Este correo ya se usa para trabajar en Unaly',
          intro: `Es el de una cuenta de organización o de finca. Para guardar el presupuesto de ${offer.venue.name} hace falta otro correo.`,
          cta: 'Volver al presupuesto',
          url: offerUrl(this.config, offer.token),
        }),
        text: `Este correo ya se usa para trabajar en Unaly. Para guardar el presupuesto usad otro: ${offerUrl(this.config, offer.token)}`,
      });
    }
  }

  // ── Firma ──────────────────────────────────────────────────────────────

  /** Comprueba quién firma y le manda un código a su correo. */
  async sendCode(
    token: string,
    input: SignerInput,
    now = new Date(),
  ): Promise<void> {
    const offer = await this.signable(token, input.revision, now);
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (name.split(' ').length < 2)
      throw new WeddingInvalidError('Escribe el nombre y los apellidos.');
    const idNumber = parseIdNumber(input.idNumber);
    if (!idNumber)
      throw new WeddingInvalidError(
        'Revisa el DNI o NIE: el número o la letra no encajan.',
      );
    const last = await this.offers.code(offer.id);
    const sameDay =
      last && now.getTime() - last.firstAt.getTime() < 24 * 60 * MINUTE;
    if (last) {
      const wait = Math.ceil(
        CODE_WAIT_SECONDS - (now.getTime() - last.sentAt.getTime()) / 1000,
      );
      if (wait > 0)
        throw new WeddingInvalidError(
          `Espera ${wait} segundos para pedir otro código.`,
        );
      if (sameDay && last.sends >= CODE_SENDS_PER_DAY)
        throw new WeddingInvalidError(
          'Habéis pedido demasiados códigos hoy. Probad mañana.',
        );
    }
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const email = input.email.trim().toLowerCase();
    await this.offers.saveCode(offer.id, {
      revision: offer.revision,
      name,
      idNumber,
      email,
      codeHash: this.hash(offer.id, code),
      attempts: 0,
      sends: sameDay ? last.sends + 1 : 1,
      firstAt: sameDay ? last.firstAt : now,
      sentAt: now,
      expiresAt: new Date(now.getTime() + CODE_MINUTES * MINUTE),
    });
    const intro = `Escríbelo en la página del presupuesto de ${offer.venue.name} para firmarlo. Vale durante ${CODE_MINUTES} minutos. Si no lo has pedido tú, no hagas nada.`;
    await this.mailer.send({
      to: email,
      subject: `${code} es tu código para firmar`,
      html: codeEmail(code, intro),
      text: `Tu código para firmar: ${code}\n${intro}`,
    });
  }

  async sign(
    token: string,
    input: { revision: number; code: string },
    meta: { ip: string | null; userAgent: string | null },
    now = new Date(),
  ): Promise<CoupleOfferView> {
    const offer = await this.signable(token, input.revision, now);
    const pending = await this.offers.code(offer.id);
    if (!pending || pending.revision !== offer.revision)
      throw new WeddingInvalidError('Pide un código para firmar.');
    if (pending.expiresAt <= now)
      throw new WeddingInvalidError('El código ha caducado. Pide otro.');
    // Se gasta antes de mirarlo: probar muchos a la vez no da más intentos.
    if (!(await this.offers.useAttempt(offer.id, CODE_ATTEMPTS)))
      throw new WeddingInvalidError('Demasiados intentos. Pide otro código.');
    if (!same(pending.codeHash, this.hash(offer.id, input.code)))
      throw new WeddingInvalidError('Ese código no es. Míralo otra vez.');

    const signature: OfferSignature = {
      at: now,
      name: pending.name,
      idNumber: pending.idNumber,
      email: pending.email,
      ip: meta.ip?.slice(0, 45) ?? null,
      userAgent: meta.userAgent?.slice(0, 500) ?? null,
    };
    const buffer = await renderOfferPdf(offer, signature);
    const hash = createHash('sha256').update(buffer).digest('hex');
    const file = await this.files.execute({
      originalName: `presupuesto-${offer.id}.pdf`,
      mimeType: 'application/pdf',
      buffer,
    });
    const discard = () => this.legal.queueFile(file.id);
    let result;
    try {
      result = await this.offers.sign(offer, {
        ...signature,
        fileId: file.id,
        hash,
      });
    } catch (e) {
      await discard();
      throw e;
    }
    if (result !== 'OK') {
      await discard();
      throw new WeddingOfferChangedError(
        result === 'DATE_TAKEN'
          ? 'Lo sentimos, esa fecha acaba de ocuparse. No se ha firmado nada. Hablad con la finca.'
          : undefined,
      );
    }
    const signed = (await this.offers.find(offer.id))!;
    await this.sendCopy(signed, buffer);
    await this.tell(offer, 'SIGNED', now);
    return {
      offer: signed,
      state: 'SIGNED',
      preview: false,
      canDownloadSigned: true,
    };
  }

  /** Otra vez la copia, siempre al correo con el que se firmó. */
  async resendCopy(token: string): Promise<void> {
    const offer = await this.byToken(token);
    if (!offer.signature)
      throw new WeddingInvalidError('Este presupuesto no está firmado.');
    const { body } = await this.finca.pdfOf(offer);
    if (!(await this.sendCopy(offer, body)))
      throw new WeddingInvalidError(
        'No hemos podido mandar el correo. Prueba en un rato.',
      );
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async byToken(token: string, preview = false): Promise<Offer> {
    const offer = token ? await this.offers.findByToken(token) : null;
    // El enlace de un borrador solo lo tiene la finca, para verlo antes.
    if (!offer || (offer.status === 'DRAFT' && !preview))
      throw new WeddingOfferLinkError();
    return offer;
  }

  private async signable(
    token: string,
    revision: number,
    now: Date,
  ): Promise<Offer> {
    const offer = await this.byToken(token);
    if (offer.status !== 'SENT' || !offer.asksSignature)
      throw new WeddingOfferChangedError(NOT_NOW);
    if (isExpired(offer, localDate(now)))
      throw new WeddingOfferChangedError('Este presupuesto ha caducado.');
    if (offer.revision !== revision)
      throw new WeddingOfferChangedError(
        'La finca ha cambiado el presupuesto. Miradlo otra vez antes de firmar.',
      );
    const { venueId, date, id } = offer;
    if (
      !date ||
      (await this.offers.dateStatus(venueId, date, id, now)) !== 'FREE'
    )
      throw new WeddingOfferChangedError(
        'Esa fecha ya no está libre. Hablad con la finca.',
      );
    return offer;
  }

  /** Que falle el correo no deshace la firma: se puede volver a pedir. */
  private async sendCopy(offer: Offer, pdf: Buffer): Promise<boolean> {
    const s = offer.signature!;
    const title = `Vuestra copia firmada de ${offer.venue.name}`;
    const deposit = offer.depositCents
      ? ` El siguiente paso es la señal de ${euros(offer.depositCents)}.`
      : '';
    const intro = `Habéis firmado el presupuesto de ${euros(offer.totalCents)} y el ${longDay(offer.date!)} queda reservado.${deposit} La copia va en este correo: guardadla.`;
    const url = offerUrl(this.config, offer.token);
    try {
      await this.mailer.send({
        to: s.email,
        subject: title,
        html: renderActionEmail({
          title,
          intro,
          cta: 'Ver el presupuesto',
          url,
        }),
        text: `${intro}\n${url}\nHuella SHA-256 del PDF: ${offer.signedHash}`,
        attachments: [{ filename: offerFileName(offer, true), content: pdf }],
      });
      return true;
    } catch (e) {
      this.logger.error(`Copia de ${offer.id} sin enviar: ${String(e)}`);
      return false;
    }
  }

  private async tell(
    offer: Offer,
    what: 'INTERESTED' | 'MESSAGE' | 'SIGNED',
    now: Date,
  ): Promise<void> {
    await this.notices.offer(
      {
        id: offer.id,
        coupleNames: offer.coupleNames,
        venueName: offer.venue.name,
      },
      what,
      await this.offers.managers(offer.venueId),
      now,
    );
  }

  private hash(offerId: string, code: string): string {
    return createHmac(
      'sha256',
      `${this.config.getOrThrow<string>('JWT_SECRET')}:bodas-presupuesto`,
    )
      .update(`${offerId}:${code}`)
      .digest('hex');
  }
}

const same = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));

const justSigned = (o: Offer, now: Date) =>
  o.signature !== null &&
  now.getTime() - o.signature.at.getTime() < COPY_MINUTES * MINUTE;

function codeEmail(code: string, intro: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>Tu código para firmar</title></head>
<body style="margin:0;padding:0;background:#F7F5F2;font-family:Nunito,Arial,sans-serif;color:#1F1B1A">
  <div style="max-width:560px;margin:40px auto;background:#FFFFFF;border:1px solid #E7E2DC;border-radius:18px;padding:36px">
    <h1 style="margin:0 0 12px;font-size:24px;font-weight:800">Tu código para firmar</h1>
    <p style="margin:18px 0;font-size:38px;font-weight:800;letter-spacing:0.18em">${code}</p>
    <p style="margin:0;font-size:15px;line-height:1.6;color:#3D3734">${escapeHtml(intro)}</p>
  </div>
</body>
</html>`;
}
