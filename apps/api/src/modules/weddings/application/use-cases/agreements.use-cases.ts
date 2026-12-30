import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WeddingAgreementChangedError,
  WeddingAgreementLinkError,
  WeddingAgreementNotFoundError,
  WeddingForbiddenError,
  WeddingInvalidError,
} from '../../domain/errors/wedding.errors';
import {
  agreementState,
  answersProblem,
  isOut,
  itemLine,
  MAX_AGREEMENT_ITEMS,
  MAX_AGREEMENTS,
  MAX_ITEM_TEXT,
  snapshotOf,
  totalLine,
  type AgreementItemContent,
  type AgreementSnapshot,
  type AgreementState,
  type AnswerInput,
} from '../../domain/services/agreements';
import { isCouple, totalWithVat } from '../../domain/services/couple-budget';
import { personName } from '../../domain/services/team';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import {
  WEDDING_AGREEMENT_REPOSITORY,
  type Agreement,
  type AgreementItem,
  type OutChange,
  type WeddingAgreementRepositoryPort,
} from '../ports/wedding-agreement-repository.port';
import {
  WEDDING_OFFER_REPOSITORY,
  type WeddingOfferRepositoryPort,
} from '../ports/wedding-offer-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { BudgetUseCases } from './budget.use-cases';
import { NoticesUseCases } from './notices.use-cases';
import { offerPage } from './offer.links';
import { WeddingActorResolver } from './wedding-actor.resolver';

export interface AgreementView extends Agreement {
  state: AgreementState;
  /** La página del proveedor. */
  url: string;
}

export interface AgreementInput {
  /** La opción del presupuesto: de ella salen el nombre, el total y lo demás. */
  quoteId?: string | null;
  name?: string | null;
  phone?: string | null;
  totalCents?: number | null;
}

/** Lo que ve el proveedor. */
export interface SupplierAgreement {
  revision: number;
  state: AgreementState;
  coupleNames: string;
  date: Date | null;
  name: string;
  totalCents: number | null;
  items: (AgreementSnapshot['items'][number] &
    Pick<AgreementItem, 'answer' | 'answerNote'>)[];
  sentBy: string;
  sentAt: Date;
  confirmedBy: string | null;
  confirmedAt: Date | null;
  supplierNote: string | null;
}

const clean = (v: string | null | undefined) => v?.trim() || null;

/**
 * Lo acordado con la finca y cada proveedor. Es de la pareja: ni la finca ni la
 * organización lo ven aquí. El proveedor ve solo lo suyo, con su enlace, y
 * solo lo último que le han mandado.
 */
@Injectable()
export class AgreementsUseCases {
  constructor(
    @Inject(WEDDING_AGREEMENT_REPOSITORY)
    private readonly agreements: WeddingAgreementRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_OFFER_REPOSITORY)
    private readonly offers: WeddingOfferRepositoryPort,
    private readonly budgets: BudgetUseCases,
    private readonly notices: NoticesUseCases,
    private readonly actors: WeddingActorResolver,
    private readonly config: ConfigService,
  ) {}

  // ── La pareja ──────────────────────────────────────────────────────────

  async list(actor: WeddingActor, weddingId: string): Promise<AgreementView[]> {
    this.own(actor, weddingId);
    return (await this.agreements.list(weddingId)).map((a) => this.view(a));
  }

  async get(actor: WeddingActor, id: string): Promise<AgreementView> {
    return this.view(await this.mine(actor, id));
  }

  /** De una opción solo hay uno: si ya está, es ese. */
  async create(
    actor: WeddingActor,
    weddingId: string,
    input: AgreementInput,
  ): Promise<AgreementView> {
    this.own(actor, weddingId);
    if (input.quoteId) {
      const before = await this.agreements.findByQuote(input.quoteId);
      if (before?.weddingId === weddingId) return this.view(before);
    }
    if ((await this.agreements.list(weddingId)).length >= MAX_AGREEMENTS)
      throw new WeddingInvalidError(
        `Caben ${MAX_AGREEMENTS} acuerdos. Borrad alguno.`,
      );
    const from = input.quoteId
      ? await this.fromQuote(actor, weddingId, input.quoteId)
      : null;
    const name = clean(input.name) ?? from?.name;
    if (!name) throw new WeddingInvalidError('Poned con quién es el acuerdo.');
    const id = await this.agreements.create(weddingId, {
      quoteId: input.quoteId ?? null,
      name: name.slice(0, 160),
      phone: clean(input.phone) ?? from?.phone ?? null,
      totalCents: input.totalCents ?? from?.totalCents ?? null,
      items: from?.items ?? [],
      token: randomBytes(24).toString('base64url'),
    });
    return this.get(actor, id);
  }

  async change(
    actor: WeddingActor,
    id: string,
    input: Omit<AgreementInput, 'quoteId'>,
  ): Promise<AgreementView> {
    const a = await this.mine(actor, id);
    const name = input.name === undefined ? a.name : clean(input.name);
    if (!name) throw new WeddingInvalidError('Poned con quién es el acuerdo.');
    const totalCents =
      input.totalCents === undefined ? a.totalCents : input.totalCents;
    await this.agreements.save(
      id,
      {
        name,
        phone: input.phone === undefined ? a.phone : clean(input.phone),
        totalCents,
      },
      // El nombre y el teléfono son para ellos; el total es parte del acuerdo.
      totalCents === a.totalCents
        ? null
        : await this.out(
            actor,
            a,
            `El total: de ${totalLine(a.totalCents)} a ${totalLine(totalCents)}`,
          ),
    );
    return this.get(actor, id);
  }

  async remove(actor: WeddingActor, id: string): Promise<void> {
    await this.mine(actor, id);
    await this.agreements.remove(id);
  }

  async addItem(
    actor: WeddingActor,
    id: string,
    input: AgreementItemContent,
  ): Promise<AgreementView> {
    const a = await this.mine(actor, id);
    if (a.items.length >= MAX_AGREEMENT_ITEMS)
      throw new WeddingInvalidError(
        `En un acuerdo caben ${MAX_AGREEMENT_ITEMS} cosas.`,
      );
    const item = this.item(input);
    await this.agreements.addItem(
      id,
      item,
      await this.out(actor, a, `Añadido: ${itemLine(item)}`),
    );
    return this.get(actor, id);
  }

  async changeItem(
    actor: WeddingActor,
    id: string,
    itemId: string,
    input: AgreementItemContent,
  ): Promise<AgreementView> {
    const a = await this.mine(actor, id);
    const before = this.itemOf(a, itemId);
    const item = this.item(input);
    const [was, now] = [itemLine(before), itemLine(item)];
    await this.agreements.saveItem(
      id,
      itemId,
      item,
      await this.out(
        actor,
        a,
        was === now ? `Cambiado: ${now}` : `De «${was}» a «${now}»`,
      ),
    );
    return this.get(actor, id);
  }

  async removeItem(
    actor: WeddingActor,
    id: string,
    itemId: string,
  ): Promise<AgreementView> {
    const a = await this.mine(actor, id);
    const item = this.itemOf(a, itemId);
    await this.agreements.removeItem(
      id,
      itemId,
      await this.out(actor, a, `Quitado: ${itemLine(item)}`),
    );
    return this.get(actor, id);
  }

  /** Mandarlo es decir que sí por su parte: queda quién y a qué. */
  async send(
    actor: WeddingActor,
    id: string,
    revision: number,
  ): Promise<AgreementView> {
    const a = await this.mine(actor, id);
    if (!a.items.length)
      throw new WeddingInvalidError('Apuntad algo antes de mandarlo.');
    // Volver a copiar el enlace no cambia nada.
    if (
      ['SENT', 'AGREED'].includes(agreementState(a)) &&
      a.revision === revision
    )
      return this.view(a);
    const done =
      a.revision === revision &&
      (await this.agreements.send(id, revision, {
        kind: 'SENT',
        who: await this.nameOf(actor),
        snapshot: snapshotOf(a),
      }));
    if (!done)
      throw new WeddingAgreementChangedError(
        'Lo habéis cambiado desde otro móvil. Miradlo otra vez.',
      );
    return this.get(actor, id);
  }

  // ── El proveedor, con su enlace ────────────────────────────────────────

  async supplierView(
    token: string,
    now = new Date(),
  ): Promise<SupplierAgreement> {
    const a = await this.linked(token);
    if (!a.openedAt) await this.agreements.markOpened(a.id, now);
    return this.forSupplier(a);
  }

  /** Sí a todo, o qué cambiaría. */
  async supplierAnswer(
    token: string,
    input: {
      revision: number;
      name: string;
      answers: AnswerInput[];
      note?: string | null;
    },
    now = new Date(),
  ): Promise<SupplierAgreement> {
    const a = await this.linked(token);
    const who = clean(input.name);
    if (!who) throw new WeddingInvalidError('Escribe tu nombre.');
    if (a.revision !== input.revision || !isOut(a))
      throw new WeddingAgreementChangedError();
    if (agreementState(a) === 'AGREED')
      throw new WeddingAgreementChangedError(
        'Este acuerdo ya está confirmado.',
      );
    const problem = answersProblem(
      a.items.map((i) => i.id),
      input.answers,
    );
    if (problem) throw new WeddingInvalidError(problem);
    const note = clean(input.note);
    const asked = input.answers.filter((x) => x.answer === 'CHANGE');
    const confirmed = !note && !asked.length;
    const textOf = (id: string) => a.items.find((i) => i.id === id)!.text;
    const saved = await this.agreements.answer(a.id, {
      revision: a.revision,
      answers: input.answers.map((x) => ({
        itemId: x.itemId,
        answer: x.answer,
        note: x.answer === 'CHANGE' ? clean(x.note) : null,
      })),
      supplierNote: note,
      confirmed: confirmed ? { by: who, at: now } : null,
      event: confirmed
        ? { kind: 'CONFIRMED', who, snapshot: snapshotOf(a) }
        : {
            kind: 'ASKED',
            who,
            detail: [
              ...asked.map((x) => `«${textOf(x.itemId)}»: ${clean(x.note)}`),
              ...(note ? [note] : []),
            ].join('\n'),
          },
    });
    if (!saved) throw new WeddingAgreementChangedError();
    await this.notices.agreementAnswered(a, confirmed, now);
    return this.forSupplier(await this.linked(token));
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  /** Lo que ya se sabe de una opción: precio, qué incluye y sus condiciones. */
  private async fromQuote(
    actor: WeddingActor,
    weddingId: string,
    quoteId: string,
  ) {
    const { items } = await this.budgets.budget(actor, weddingId);
    const q = items.flatMap((i) => i.quotes).find((x) => x.id === quoteId);
    if (!q) throw new WeddingInvalidError('Esa opción ya no existe.');
    const offer = q.offerId ? await this.offers.find(q.offerId) : null;
    const source = 'Del presupuesto';
    const line = (
      text: string,
      over: Partial<AgreementItemContent> = {},
    ): AgreementItemContent => ({
      section: 'INCLUDED',
      text: text.slice(0, MAX_ITEM_TEXT),
      amountCents: null,
      dueDate: null,
      source,
      unclear: false,
      ...over,
    });
    const lines = offer
      ? [
          ...offer.lines.map((l) => line(l.name)),
          ...(offer.paymentText
            ? [line(offer.paymentText, { section: 'DEADLINE' as const })]
            : []),
          ...(offer.cancellationText
            ? [line(offer.cancellationText, { section: 'OTHER' as const })]
            : []),
        ]
      : q.highlights.map((h) =>
          // Así se guarda lo que apuntan sin dos puntos.
          line(h.label === 'Incluye' ? h.value : `${h.label}: ${h.value}`),
        );
    return {
      name: offer?.venue.name ?? q.supplier?.name ?? q.title,
      phone: null,
      totalCents: totalWithVat(q),
      items: lines.filter((l) => l.text.trim()).slice(0, MAX_AGREEMENT_ITEMS),
    };
  }

  private item(input: AgreementItemContent): AgreementItemContent {
    const text = clean(input.text);
    if (!text) throw new WeddingInvalidError('Escribid qué habéis acordado.');
    return { ...input, text, source: clean(input.source) };
  }

  private itemOf(a: Agreement, itemId: string): AgreementItem {
    const item = a.items.find((i) => i.id === itemId);
    if (!item) throw new WeddingInvalidError('Eso ya no está en el acuerdo.');
    return item;
  }

  /** Solo deja rastro lo que cambia después de mandarlo. */
  private async out(
    actor: WeddingActor,
    a: Agreement,
    detail: string,
  ): Promise<OutChange> {
    return a.sentRevision === null
      ? null
      : { who: await this.nameOf(actor), detail };
  }

  private async nameOf(actor: WeddingActor): Promise<string> {
    const user = await this.actors.findUser(actor.userId);
    return user ? personName(user) : 'La pareja';
  }

  private view(a: Agreement): AgreementView {
    return {
      ...a,
      state: agreementState(a),
      url: `${offerPage(this.config, 'acuerdo')}#${a.token}`,
    };
  }

  private own(actor: WeddingActor, weddingId: string): void {
    if (!isCouple(actor, weddingId))
      throw new WeddingForbiddenError('agreements');
  }

  private async mine(actor: WeddingActor, id: string): Promise<Agreement> {
    const a = await this.agreements.find(id);
    if (!a || !isCouple(actor, a.weddingId))
      throw new WeddingAgreementNotFoundError();
    return a;
  }

  private async linked(token: string): Promise<Agreement> {
    const a = token ? await this.agreements.findByToken(token) : null;
    if (!a || a.sentRevision === null) throw new WeddingAgreementLinkError();
    return a;
  }

  /** Si lo están cambiando, sigue viendo lo último que le mandaron. */
  private async forSupplier(a: Agreement): Promise<SupplierAgreement> {
    const w = await this.weddings.findById(a.weddingId);
    const sent = a.events.find((e) => e.kind === 'SENT' && e.snapshot);
    if (!w || !sent) throw new WeddingAgreementLinkError();
    const state = agreementState(a);
    const answers = new Map(a.items.map((i) => [i.id, i]));
    const live = state !== 'CHANGED';
    return {
      revision: sent.revision,
      state,
      coupleNames: `${w.partnerAName} y ${w.partnerBName}`,
      date: w.date,
      name: a.name,
      totalCents: sent.snapshot!.totalCents,
      items: sent.snapshot!.items.map((i) => ({
        ...i,
        unclear: state === 'AGREED' ? false : i.unclear,
        answer: live ? (answers.get(i.id)?.answer ?? null) : null,
        answerNote: live ? (answers.get(i.id)?.answerNote ?? null) : null,
      })),
      sentBy: sent.who,
      sentAt: sent.createdAt,
      confirmedBy: state === 'AGREED' ? a.confirmedBy : null,
      confirmedAt: state === 'AGREED' ? a.confirmedAt : null,
      supplierNote: live ? a.supplierNote : null,
    };
  }
}
