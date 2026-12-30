import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
  WeddingOfferChangedError,
  WeddingOfferLinkError,
} from '../../domain/errors/wedding.errors';
import {
  defaultPicks,
  isCouple,
  linesTotal,
  MAX_VERSIONS,
  moneySummary,
  NO_TWEAKS,
  versionLines,
  type MoneySummary,
  type VersionLine,
  type VersionTweaks,
} from '../../domain/services/couple-budget';
import {
  answerProblem,
  offerState,
  type OfferAnswer,
  type OfferState,
} from '../../domain/services/offers';
import { localDate } from '../../domain/services/reminders';
import {
  weddingTitle,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_BUDGET_VERSION_REPOSITORY,
  type BudgetVersion,
  type WeddingBudgetVersionRepositoryPort,
} from '../ports/wedding-budget-version-repository.port';
import type { BudgetItem } from '../ports/wedding-finance-repository.port';
import {
  WEDDING_GIFT_REPOSITORY,
  type WeddingGiftRepositoryPort,
} from '../ports/wedding-gift-repository.port';
import {
  WEDDING_OFFER_REPOSITORY,
  type Offer,
  type WeddingOfferRepositoryPort,
} from '../ports/wedding-offer-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { BudgetUseCases, type BudgetView } from './budget.use-cases';
import { CoupleOfferUseCases } from './couple-offer.use-cases';
import { NoticesUseCases } from './notices.use-cases';
import { offerUrl } from './offer.links';
import { QuoteReadingUseCases } from './quote-reading.use-cases';
import { WeddingActorResolver } from './wedding-actor.resolver';

export interface VersionView extends VersionTweaks {
  id: string;
  name: string;
  chosen: boolean;
  totalCents: number;
  lines: VersionLine[];
}

/** Un presupuesto de finca que la pareja tiene guardado. */
export interface SavedOffer {
  quoteId: string;
  offer: Offer;
  state: OfferState;
  /** Su página, para firmar o ver el PDF. */
  url: string;
}

export interface CoupleBudgetView {
  budget: BudgetView;
  versions: VersionView[];
  /** La elegida o, si aún no hay ninguna, lo que ya está claro. */
  current: { versionId: string | null; lines: VersionLine[] } & VersionTweaks;
  summary: MoneySummary & { giftsCents: number; giftsCount: number };
  offers: SavedOffer[];
  /** Se pueden subir PDF para que los lea la IA. */
  canRead: boolean;
}

interface Pick {
  budgetItemId: string;
  /** `null`: van sin esto. */
  quoteId: string | null;
}

/** Lo que no venga se queda como está. */
export interface VersionInput extends Partial<VersionTweaks> {
  name: string;
  picks: Pick[];
}

export interface SaveOfferInput {
  token: string;
  partnerAName: string;
  partnerBName: string;
}

/**
 * El dinero de la pareja, y solo para ella: sus versiones del presupuesto, los
 * que le mandan las fincas y qué les contesta. La finca no ve nada de aquí más
 * que la respuesta al suyo.
 */
@Injectable()
export class CoupleBudgetUseCases {
  constructor(
    private readonly budgets: BudgetUseCases,
    @Inject(WEDDING_BUDGET_VERSION_REPOSITORY)
    private readonly versions: WeddingBudgetVersionRepositoryPort,
    @Inject(WEDDING_OFFER_REPOSITORY)
    private readonly offers: WeddingOfferRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    @Inject(WEDDING_GIFT_REPOSITORY)
    private readonly gifts: WeddingGiftRepositoryPort,
    private readonly coupleOffers: CoupleOfferUseCases,
    private readonly notices: NoticesUseCases,
    private readonly actors: WeddingActorResolver,
    private readonly config: ConfigService,
    private readonly reader: QuoteReadingUseCases,
  ) {}

  async view(
    actor: WeddingActor,
    weddingId: string,
    now = new Date(),
  ): Promise<CoupleBudgetView> {
    this.own(actor, weddingId);
    const [budget, versions, given] = await Promise.all([
      this.budgets.budget(actor, weddingId),
      this.versions.list(weddingId),
      this.gifts.contributions(weddingId),
    ]);
    const today = localDate(now);
    const offers = await Promise.all(
      budget.items
        .flatMap((i) => i.quotes)
        .filter((q) => q.offerId !== null)
        .map(async (q): Promise<SavedOffer | null> => {
          const offer = await this.offers.find(q.offerId!);
          return (
            offer && {
              quoteId: q.id,
              offer,
              state: offerState(offer, today),
              url: offerUrl(this.config, offer.token),
            }
          );
        }),
    );
    const views = versions.map((v): VersionView => {
      const lines = versionLines(budget.items, v.picks, v);
      return {
        id: v.id,
        name: v.name,
        chosen: v.chosenAt !== null,
        guests: v.guests,
        leftOut: v.leftOut,
        totalCents: linesTotal(lines),
        lines,
      };
    });
    const chosen = views.find((v) => v.chosen);
    const lines =
      chosen?.lines ?? versionLines(budget.items, defaultPicks(budget.items));
    const received = given.filter(
      (c) => c.amountCents === null || c.receivedAt !== null,
    );
    return {
      budget,
      versions: views,
      current: {
        versionId: chosen?.id ?? null,
        lines,
        guests: chosen?.guests ?? null,
        leftOut: chosen?.leftOut ?? [],
      },
      summary: {
        ...moneySummary(linesTotal(lines), budget.payments),
        giftsCents: received.reduce((n, c) => n + (c.amountCents ?? 0), 0),
        giftsCount: received.length,
      },
      offers: offers.filter((o): o is SavedOffer => o !== null),
      canRead: await this.reader.ready(),
    };
  }

  // ── Versiones ──────────────────────────────────────────────────────────

  /** Si no dicen qué lleva, empieza como la elegida. */
  async create(
    actor: WeddingActor,
    weddingId: string,
    input: { name: string; picks?: Pick[] } & Partial<VersionTweaks>,
    now = new Date(),
  ): Promise<{ id: string; view: CoupleBudgetView }> {
    this.own(actor, weddingId);
    const name = this.name(input.name);
    const [{ items }, all] = await Promise.all([
      this.budgets.budget(actor, weddingId),
      this.versions.list(weddingId),
    ]);
    if (all.length >= MAX_VERSIONS)
      throw new WeddingInvalidError(
        `Podéis tener hasta ${MAX_VERSIONS} versiones. Borrad alguna.`,
      );
    const chosen = all.find((v) => v.chosenAt);
    const id = await this.versions.create(weddingId, {
      name,
      picks: input.picks
        ? this.picks(items, input.picks)
        : (chosen?.picks ?? defaultPicks(items)),
      ...tweaks(input, input.picks ? NO_TWEAKS : (chosen ?? NO_TWEAKS)),
      // La primera es la suya mientras no elijan otra.
      chosenAt: all.length ? null : now,
    });
    return { id, view: await this.view(actor, weddingId, now) };
  }

  /** El nombre y qué lleva de cada partida; lo que no venga, por decidir. */
  async change(actor: WeddingActor, id: string, input: VersionInput) {
    const v = await this.version(actor, id);
    const { items } = await this.budgets.budget(actor, v.weddingId);
    await this.versions.save(id, {
      name: this.name(input.name),
      picks: this.picks(items, input.picks),
      ...tweaks(input, v),
    });
    return this.view(actor, v.weddingId);
  }

  /** «Elegir esta». No avisa a nadie. */
  async choose(actor: WeddingActor, id: string, now = new Date()) {
    const v = await this.version(actor, id);
    await this.versions.choose(v.weddingId, id, now);
    return this.view(actor, v.weddingId, now);
  }

  async remove(actor: WeddingActor, id: string) {
    const v = await this.version(actor, id);
    if (v.chosenAt && (await this.versions.list(v.weddingId)).length > 1)
      throw new WeddingInvalidError(
        'Esta es la vuestra: elegid otra antes de borrarla.',
      );
    await this.versions.remove(id);
    return this.view(actor, v.weddingId);
  }

  async setTarget(
    actor: WeddingActor,
    weddingId: string,
    cents: number | null,
  ) {
    this.own(actor, weddingId);
    await this.versions.setTarget(weddingId, cents);
    return this.view(actor, weddingId);
  }

  // ── Fincas ─────────────────────────────────────────────────────────────

  /**
   * Guarda el presupuesto de una finca en su cuenta. Quien aún compara fincas
   * no tiene boda: se crea con los datos del presupuesto y sin finca, que es
   * lo que falta por decidir.
   */
  async save(
    actor: WeddingActor,
    input: SaveOfferInput,
    now = new Date(),
  ): Promise<{ weddingId: string; quoteId: string }> {
    const offer = input.token
      ? await this.offers.findByToken(input.token)
      : null;
    if (!offer || offer.status === 'DRAFT') throw new WeddingOfferLinkError();
    const user = await this.actors.findUser(actor.userId);
    if (!user || user.userType !== 'APP')
      throw new WeddingForbiddenError('offers.save');

    const mine = actor.coupleWeddingIds[0];
    const saved = await this.offers.savedIn(offer.id);
    if (saved) {
      if (actor.coupleWeddingIds.includes(saved.weddingId)) return saved;
      throw taken();
    }
    const weddingId = mine ?? (await this.newWedding(user, offer, input));
    const quoteId = await this.versions.saveOffer(weddingId, {
      ...offer,
      title: offer.venue.name,
    });
    if (!quoteId) throw taken();
    if (!offer.viewedAt) await this.offers.markFirst(offer.id, 'viewedAt', now);
    return { weddingId, quoteId };
  }

  /** «Aceptar» o «No nos encaja». Se puede cambiar de idea. */
  async answer(
    actor: WeddingActor,
    quoteId: string,
    input: { answer: OfferAnswer; revision: number },
    now = new Date(),
  ): Promise<CoupleBudgetView> {
    const { offer, weddingId } = await this.saved(actor, quoteId);
    const problem = answerProblem(offer, input.answer, localDate(now));
    if (problem) throw new WeddingOfferChangedError(problem);
    const same =
      input.answer === 'ACCEPTED' ? offer.acceptedAt : offer.declinedAt;
    if (!same) {
      if (
        !(await this.offers.answer(
          { id: offer.id, revision: input.revision },
          input.answer,
          now,
        ))
      )
        throw new WeddingOfferChangedError(
          'La finca ha cambiado el presupuesto. Miradlo otra vez antes de contestar.',
        );
      await this.notices.offer(
        {
          id: offer.id,
          coupleNames: offer.coupleNames,
          venueName: offer.venue.name,
        },
        input.answer,
        await this.offers.managers(offer.venueId),
        now,
      );
    }
    return this.view(actor, weddingId, now);
  }

  async message(
    actor: WeddingActor,
    quoteId: string,
    text: string,
  ): Promise<void> {
    const { offer } = await this.saved(actor, quoteId);
    await this.coupleOffers.message(offer.token, text);
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async newWedding(
    user: { id: string; email: string },
    offer: Offer,
    input: SaveOfferInput,
  ): Promise<string> {
    const a = input.partnerAName.trim();
    const b = input.partnerBName.trim();
    if (!a || !b)
      throw new WeddingInvalidError('Escribid los nombres de los dos.');
    return this.weddings.create(
      {
        title: weddingTitle(a, b),
        partnerAName: a,
        partnerBName: b,
        contactEmail: user.email,
        contactPhone: null,
        partnerALastName: null,
        partnerBLastName: null,
        partnerBEmail: null,
        partnerBPhone: null,
        leadSource: 'Presupuesto de una finca',
        date: offer.date ? new Date(offer.date) : null,
        status: 'INQUIRY',
        venueId: null,
        coordinatorId: null,
        packId: null,
        estimatedGuests: offer.guests,
        budgetTargetCents: null,
        notes: null,
      },
      { hold: null, coupleUserIds: [user.id] },
    );
  }

  private own(actor: WeddingActor, weddingId: string) {
    if (!isCouple(actor, weddingId)) throw new WeddingNotFoundError(weddingId);
  }

  private async version(
    actor: WeddingActor,
    id: string,
  ): Promise<BudgetVersion> {
    const v = await this.versions.find(id);
    if (!v || !isCouple(actor, v.weddingId))
      throw new WeddingInvalidError('Esa versión ya no existe.');
    return v;
  }

  private async saved(actor: WeddingActor, quoteId: string) {
    const quote = await this.budgets.coupleQuote(actor, quoteId);
    const offer = quote.offerId ? await this.offers.find(quote.offerId) : null;
    if (!offer)
      throw new WeddingInvalidError(
        'La finca ha borrado este presupuesto: escribidle a ella.',
      );
    return { offer, weddingId: quote.weddingId };
  }

  private picks(items: BudgetItem[], picks: Pick[]) {
    for (const p of picks) {
      const item = items.find((i) => i.id === p.budgetItemId);
      if (!item) throw new WeddingInvalidError('Ese gasto ya no existe.');
      if (p.quoteId && !item.quotes.some((q) => q.id === p.quoteId))
        throw new WeddingInvalidError('Esa opción ya no existe.');
    }
    return new Map(picks.map((p) => [p.budgetItemId, p.quoteId]));
  }

  private name(value: string): string {
    const name = value.trim();
    if (!name) throw new WeddingInvalidError('Ponedle un nombre.');
    return name;
  }
}

const tweaks = (
  input: Partial<VersionTweaks>,
  before: VersionTweaks,
): VersionTweaks => ({
  guests: input.guests === undefined ? before.guests : input.guests,
  leftOut: input.leftOut ?? before.leftOut,
});

const taken = () =>
  new WeddingInvalidError(
    'Este presupuesto ya está guardado en otra cuenta. Si es la de tu pareja, pídele que te invite desde la app: así lo veis los dos.',
  );
