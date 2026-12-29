import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { renderActionEmail } from '../../../iam/domain/services/action-email';
import {
  MAILER_PORT,
  type MailerPort,
} from '../../../mailer/application/ports/mailer.port';
import {
  STORAGE_PORT,
  type StoragePort,
} from '../../../storage/application/ports/storage.port';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingOfferChangedError,
  WeddingOfferNotFoundError,
  WeddingVenueNotFoundError,
} from '../../domain/errors/wedding.errors';
import { eraseDayOf } from '../../domain/services/legal';
import { joinNames } from '../../domain/services/notices';
import {
  buildLines,
  canManageOffers,
  canSeeOffer,
  FORGET_UNSIGNED_DAYS,
  isExpired,
  leadsToWedding,
  NEED_TEXT,
  offerState,
  offerTotal,
  signatureNeeds,
  type OfferEventKind,
  type OfferSelection,
  type OfferState,
  type SignatureNeed,
} from '../../domain/services/offers';
import {
  addDays,
  localDate,
  zonedToUtc,
} from '../../domain/services/reminders';
import {
  canSeeVenue,
  plannerCan,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import { renderOfferPdf } from '../../infrastructure/pdf/offer-pdf';
import {
  WEDDING_LEGAL_REPOSITORY,
  type WeddingLegalRepositoryPort,
} from '../ports/wedding-legal-repository.port';
import {
  WEDDING_OFFER_REPOSITORY,
  type Offer,
  type OfferContent,
  type OfferDateStatus,
  type OfferListItem,
  type OfferPricing,
  type OfferPricingData,
  type OfferSaveResult,
  type WeddingOfferRepositoryPort,
} from '../ports/wedding-offer-repository.port';
import { NoticesUseCases } from './notices.use-cases';
import { offerFileName, offerUrl } from './offer.links';

export interface OfferInput extends OfferSelection {
  coupleNames: string;
  date: string | null;
  discountCents: number;
  validUntil: string;
  asksSignature: boolean;
  holdsDate: boolean;
  depositCents: number | null;
}

export interface PricingView extends OfferPricing {
  /** Qué falta para poder pedir firma. */
  needs: SignatureNeed[];
}

export type OfferListView = OfferListItem & { state: OfferState };

export interface OfferView extends Offer {
  state: OfferState;
  url: string;
  canManage: boolean;
  /** Puede dar de alta la boda de uno firmado. */
  canCreateWedding: boolean;
}

export interface PdfFile {
  name: string;
  body: Buffer;
}

const DATE_TEXT: Record<Exclude<OfferDateStatus, 'FREE'>, string> = {
  BOOKED: 'Ese día ya hay una boda.',
  HELD: 'Esa fecha ya está guardada para otra pareja.',
  BLOCKED: 'Ese día está cerrado en vuestro calendario.',
};

/**
 * Presupuestos que la finca hace a parejas que aún no tienen boda aquí. Sin
 * firma son un presupuesto rápido que no compromete a nadie; con firma, al
 * firmarse queda reservada la fecha y la boda la da de alta la organización.
 */
const HAS_WEDDING = 'La boda de este presupuesto ya está dada de alta.';

@Injectable()
export class OffersUseCases {
  private readonly logger = new Logger(OffersUseCases.name);

  constructor(
    @Inject(WEDDING_OFFER_REPOSITORY)
    private readonly offers: WeddingOfferRepositoryPort,
    private readonly notices: NoticesUseCases,
    @Inject(MAILER_PORT) private readonly mailer: MailerPort,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    @Inject(WEDDING_LEGAL_REPOSITORY)
    private readonly legal: WeddingLegalRepositoryPort,
    private readonly config: ConfigService,
  ) {}

  // ── Precios y condiciones ──────────────────────────────────────────────

  async pricing(actor: WeddingActor, venueId: string): Promise<PricingView> {
    const venue = await this.managed(actor, venueId);
    const pricing = await this.offers.pricing(venueId);
    return { ...pricing, needs: signatureNeeds(pricing.terms, venue) };
  }

  async savePricing(
    actor: WeddingActor,
    venueId: string,
    data: OfferPricingData,
  ): Promise<PricingView> {
    const venue = await this.managed(actor, venueId);
    const text = (s: string | null) => s?.trim() || null;
    const extras = data.extras.map((e) => ({ ...e, name: e.name.trim() }));
    if (extras.some((e) => !e.name))
      throw new WeddingInvalidError('Escribe el nombre de cada extra.');
    const terms = {
      ...data.terms,
      cancellationText: text(data.terms.cancellationText),
      paymentText: text(data.terms.paymentText),
    };
    if (terms.asksSignature) this.assertSignable(signatureNeeds(terms, venue));
    await this.offers.savePricing(venueId, { ...data, extras, terms });
    return this.pricing(actor, venueId);
  }

  async dateStatus(
    actor: WeddingActor,
    venueId: string,
    date: string,
    exceptOfferId: string | null,
  ): Promise<OfferDateStatus> {
    await this.managed(actor, venueId);
    return this.offers.dateStatus(venueId, date, exceptOfferId, new Date());
  }

  // ── Hacerlo ────────────────────────────────────────────────────────────

  /** La gerencia ve todos; la organización, los que la finca le ha pasado. */
  async list(
    actor: WeddingActor,
    venueId: string,
    now = new Date(),
  ): Promise<OfferListView[]> {
    const manages = canManageOffers(actor, venueId);
    if (!manages && !plannerCan(actor, 'weddings', 'WRITE'))
      throw canSeeVenue(actor, venueId)
        ? new WeddingForbiddenError('offers.read')
        : new WeddingVenueNotFoundError(venueId);
    const today = localDate(now);
    return (await this.offers.list(venueId, !manages)).map((o) => ({
      ...o,
      state: offerState(o, today),
    }));
  }

  async get(actor: WeddingActor, id: string): Promise<OfferView> {
    return this.view(actor, await this.visible(actor, id));
  }

  async create(
    actor: WeddingActor,
    venueId: string,
    input: OfferInput,
    now = new Date(),
  ): Promise<OfferView> {
    await this.managed(actor, venueId);
    const content = await this.content(venueId, input, null, now);
    const id = await this.offers.create(
      venueId,
      randomBytes(18).toString('base64url'),
      content,
    );
    return this.get(actor, id);
  }

  /** Lo ya enviado cambia al momento en el enlace de la pareja. */
  async update(
    actor: WeddingActor,
    id: string,
    revision: number,
    input: OfferInput,
    now = new Date(),
  ): Promise<OfferView> {
    const offer = await this.open(actor, id, revision);
    const content = await this.content(offer.venueId, input, offer, now);
    if (offer.status === 'SENT') {
      this.assertSendable(content, offer, now);
      await this.save(offer, content, 'SENT', 'CHANGED', now);
    } else await this.save(offer, content, 'DRAFT', null, now);
    return this.get(actor, id);
  }

  /** Abre el enlace. A partir de aquí la pareja puede verlo y contestar. */
  async send(
    actor: WeddingActor,
    id: string,
    revision: number,
    now = new Date(),
  ): Promise<OfferView> {
    const offer = await this.open(actor, id, revision);
    if (offer.status === 'DRAFT') {
      this.assertSendable(offer, offer, now);
      await this.save(offer, contentOf(offer), 'SENT', 'SENT', now);
    }
    return this.get(actor, id);
  }

  async email(
    actor: WeddingActor,
    id: string,
    to: string,
    now = new Date(),
  ): Promise<OfferView> {
    const offer = await this.manageable(actor, id);
    if (offer.status !== 'SENT' || isExpired(offer, localDate(now)))
      throw new WeddingInvalidError('Este presupuesto ya no se puede enviar.');
    const url = offerUrl(this.config, offer.token);
    const title = `Vuestro presupuesto de ${offer.venue.name}`;
    const intro = offer.asksSignature
      ? `${offer.coupleNames}, ${offer.venue.name} os ha preparado un presupuesto. Podéis verlo y, si os encaja, firmarlo para reservar la fecha.`
      : `${offer.coupleNames}, ${offer.venue.name} os ha preparado un presupuesto. Verlo y contestar no os compromete a nada.`;
    await this.mailer.send({
      to,
      subject: title,
      html: renderActionEmail({ title, intro, cta: 'Ver el presupuesto', url }),
      text: `${intro}\n${url}`,
    });
    await this.offers.emailed(id, to, now);
    return this.get(actor, id);
  }

  /** Sobre uno ya enviado: el mismo enlace pasa a poder firmarse. */
  async askSignature(
    actor: WeddingActor,
    id: string,
    revision: number,
    depositCents: number | null,
    now = new Date(),
  ): Promise<OfferView> {
    const offer = await this.open(actor, id, revision);
    if (offer.status !== 'SENT')
      throw new WeddingInvalidError('Primero hay que enviarlo.');
    if (depositCents !== null && depositCents > offer.totalCents)
      throw new WeddingInvalidError('La señal es mayor que el total.');
    const { terms } = await this.offers.pricing(offer.venueId);
    const content: OfferContent = {
      ...contentOf(offer),
      asksSignature: true,
      depositCents,
      cancellationText: terms.cancellationText,
      paymentText: terms.paymentText,
    };
    this.assertSendable(content, offer, now);
    await this.save(offer, content, 'SENT', 'SIGNATURE_ASKED', now, true);
    return this.get(actor, id);
  }

  async remove(actor: WeddingActor, id: string): Promise<void> {
    const offer = await this.manageable(actor, id);
    if (offer.weddingId) throw new WeddingOfferChangedError(HAS_WEDDING);
    if (!(await this.offers.remove(id)))
      throw new WeddingOfferChangedError(
        'Ya está firmado: no se puede borrar.',
      );
  }

  // ── Ya firmado ─────────────────────────────────────────────────────────

  async setDeposit(
    actor: WeddingActor,
    id: string,
    paid: boolean,
    now = new Date(),
  ): Promise<OfferView> {
    await this.signed(actor, id);
    await this.offers.setDepositPaid(id, paid ? now : null);
    return this.get(actor, id);
  }

  /**
   * La finca no da de alta bodas: avisa a la organización, que sí puede. Vale
   * lo firmado y, si no se pidió firma, lo que a la pareja le interesa.
   */
  async tell(
    actor: WeddingActor,
    id: string,
    now = new Date(),
  ): Promise<OfferView> {
    const offer = await this.manageable(actor, id);
    if (offer.weddingId)
      throw new WeddingInvalidError('La boda ya está dada de alta.');
    if (!leadsToWedding(offer) || isExpired(offer, localDate(now)))
      throw new WeddingInvalidError(
        offer.asksSignature
          ? 'Este presupuesto no está firmado.'
          : 'La pareja aún no ha dicho que le interesa.',
      );
    if (!offer.date)
      throw new WeddingInvalidError('Falta la fecha de la boda.');
    if (await this.offers.markFirst(id, 'toldAt', now))
      await this.notices.offer(
        { id, coupleNames: offer.coupleNames, venueName: offer.venue.name },
        'TOLD',
        [],
        now,
      );
    return this.get(actor, id);
  }

  async cancel(
    actor: WeddingActor,
    id: string,
    now = new Date(),
  ): Promise<OfferView> {
    await this.signed(actor, id);
    if (!(await this.offers.cancel(id, now)))
      throw new WeddingInvalidError(
        'Ya tiene una boda dada de alta. Se cancela desde la boda.',
      );
    return this.get(actor, id);
  }

  async pdf(actor: WeddingActor, id: string): Promise<PdfFile> {
    return this.pdfOf(await this.visible(actor, id));
  }

  /** El firmado es siempre el fichero que se firmó, no uno hecho de nuevo. */
  async pdfOf(offer: Offer): Promise<PdfFile> {
    const signed = offer.signedFile !== null;
    return {
      name: offerFileName(offer, signed),
      body: offer.signedFile
        ? await this.storage.get(offer.signedFile.storageKey)
        : await renderOfferPdf(offer, null),
    };
  }

  // ── Borrado ────────────────────────────────────────────────────────────

  /**
   * Repaso diario. Lo que no se firmó se olvida a los tres meses de caducar;
   * lo firmado que no llegó a ser una boda, con el plazo de las bodas.
   */
  async forgetOld(now = new Date()): Promise<void> {
    const today = localDate(now);
    const n = await this.offers.forgetUnsigned(
      new Date(addDays(today, -FORGET_UNSIGNED_DAYS)),
    );
    if (n) this.logger.log(`Borrados ${n} presupuestos caducados.`);
    const settings = await this.legal.settings();
    for (const o of await this.offers.signedWithoutWedding()) {
      const day = eraseDayOf(
        {
          date: o.date ? new Date(o.date) : null,
          deletedAt: o.cancelledAt,
          dataErasedAt: null,
        },
        settings,
      );
      if (day !== null && day <= today) await this.offers.erase(o.id);
    }
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async content(
    venueId: string,
    input: OfferInput,
    previous: Offer | null,
    now: Date,
  ): Promise<OfferContent> {
    const coupleNames = input.coupleNames.trim();
    if (!coupleNames)
      throw new WeddingInvalidError('Escribe los nombres de la pareja.');
    if (input.date && input.date < localDate(now))
      throw new WeddingInvalidError('Esa fecha ya ha pasado.');
    const { terms, ...catalog } = await this.offers.pricing(venueId);
    const lines = buildLines(input, catalog, previous?.lines);
    if (typeof lines === 'string') throw new WeddingInvalidError(lines);
    const totalCents = offerTotal(lines, input.discountCents);
    if (typeof totalCents === 'string')
      throw new WeddingInvalidError(totalCents);
    const depositCents = input.asksSignature ? input.depositCents : null;
    if (depositCents !== null && depositCents > totalCents)
      throw new WeddingInvalidError('La señal es mayor que el total.');
    return {
      coupleNames,
      date: input.date,
      guests: input.guests,
      lines,
      discountCents: input.discountCents,
      totalCents,
      validUntil: input.validUntil,
      asksSignature: input.asksSignature,
      holdsDate: input.holdsDate,
      depositCents,
      cancellationText: terms.cancellationText,
      paymentText: terms.paymentText,
    };
  }

  private assertSendable(c: OfferContent, offer: Offer, now: Date): void {
    if (!c.lines.length)
      throw new WeddingInvalidError('Añade al menos un concepto.');
    if (c.validUntil < localDate(now))
      throw new WeddingInvalidError(
        'Está caducado. Cambia hasta cuándo es válido.',
      );
    if (c.date && c.validUntil > c.date)
      throw new WeddingInvalidError(
        'No puede ser válido hasta después de la boda.',
      );
    if ((c.asksSignature || c.holdsDate) && !c.date)
      throw new WeddingInvalidError(
        c.asksSignature
          ? 'Para pedir firma hace falta la fecha de la boda.'
          : 'Para guardar la fecha, elige una.',
      );
    if (c.asksSignature) this.assertSignable(signatureNeeds(c, offer.venue));
  }

  private assertSignable(needs: SignatureNeed[]): void {
    if (needs.length)
      throw new WeddingInvalidError(
        `Para pedir firma falta poner ${joinNames(needs.map((n) => NEED_TEXT[n]))}.`,
      );
  }

  private async save(
    offer: Offer,
    content: OfferContent,
    status: 'DRAFT' | 'SENT',
    event: OfferEventKind | null,
    now: Date,
    keepsAnswer = false,
  ): Promise<void> {
    if (status === 'SENT' && content.asksSignature && content.date) {
      // Pedir la firma de un día que no se puede dar sería engañarles.
      const day = await this.offers.dateStatus(
        offer.venueId,
        content.date,
        offer.id,
        now,
      );
      if (day !== 'FREE') throw new WeddingInvalidError(DATE_TEXT[day]);
    }
    const result: OfferSaveResult = await this.offers.save(offer, content, {
      status,
      event,
      holdUntil:
        status === 'SENT' && content.holdsDate && content.date
          ? zonedToUtc(addDays(content.validUntil, 1), 0, 0)
          : null,
      keepsAnswer,
      now,
    });
    if (result === 'DATE_TAKEN')
      throw new WeddingInvalidError(
        'No se puede guardar esa fecha: ya no está libre.',
      );
    if (result === 'STALE') throw new WeddingOfferChangedError();
    if (status !== 'SENT' || keepsAnswer) return;
    const saved = await this.offers.savedIn(offer.id);
    if (saved) await this.notices.offerChanged(saved, offer.venue.name, now);
  }

  private async managed(actor: WeddingActor, venueId: string) {
    const venue = canSeeVenue(actor, venueId)
      ? await this.offers.venue(venueId)
      : null;
    if (!venue) throw new WeddingVenueNotFoundError(venueId);
    if (!canManageOffers(actor, venueId))
      throw new WeddingForbiddenError('offers.write');
    return venue;
  }

  private async visible(actor: WeddingActor, id: string): Promise<Offer> {
    const offer = await this.offers.find(id);
    if (!offer || !canSeeOffer(actor, offer))
      throw new WeddingOfferNotFoundError(id);
    return offer;
  }

  private async manageable(actor: WeddingActor, id: string): Promise<Offer> {
    const offer = await this.visible(actor, id);
    if (!canManageOffers(actor, offer.venueId))
      throw new WeddingForbiddenError('offers.write');
    return offer;
  }

  /** Sin firmar, y tal como lo tiene delante quien lo cambia. */
  private async open(
    actor: WeddingActor,
    id: string,
    revision: number,
  ): Promise<Offer> {
    const offer = await this.manageable(actor, id);
    if (offer.weddingId) throw new WeddingOfferChangedError(HAS_WEDDING);
    if (offer.status !== 'DRAFT' && offer.status !== 'SENT')
      throw new WeddingOfferChangedError(
        'Ya está firmado: no se puede cambiar.',
      );
    if (offer.revision !== revision) throw new WeddingOfferChangedError();
    return offer;
  }

  private async signed(actor: WeddingActor, id: string): Promise<Offer> {
    const offer = await this.manageable(actor, id);
    if (offer.status !== 'SIGNED')
      throw new WeddingInvalidError('Este presupuesto no está firmado.');
    return offer;
  }

  private view(actor: WeddingActor, offer: Offer): OfferView {
    return {
      ...offer,
      state: offerState(offer, localDate(new Date())),
      url: offerUrl(this.config, offer.token),
      canManage: canManageOffers(actor, offer.venueId),
      canCreateWedding:
        leadsToWedding(offer) &&
        offer.date !== null &&
        !offer.weddingId &&
        plannerCan(actor, 'weddings', 'WRITE'),
    };
  }
}

function contentOf(o: Offer): OfferContent {
  return {
    coupleNames: o.coupleNames,
    date: o.date,
    guests: o.guests,
    lines: o.lines,
    discountCents: o.discountCents,
    totalCents: o.totalCents,
    validUntil: o.validUntil,
    asksSignature: o.asksSignature,
    holdsDate: o.holdsDate,
    depositCents: o.depositCents,
    cancellationText: o.cancellationText,
    paymentText: o.paymentText,
  };
}
