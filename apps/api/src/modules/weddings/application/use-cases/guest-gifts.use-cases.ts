import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingGuestSessionError,
  WeddingInvalidError,
} from '../../domain/errors/wedding.errors';
import {
  amountProblem,
  methodsOf,
  missingFor,
  progressOf,
  showIban,
  type GiftKind,
  type GiftMethod,
} from '../../domain/services/gifts';
import { joinNames } from '../../domain/services/notices';
import type { SiteStyle } from '../../domain/services/site';
import {
  WEDDING_GIFT_REPOSITORY,
  type Contribution,
  type Gift,
  type GiftSettings,
  type WeddingGiftRepositoryPort,
} from '../ports/wedding-gift-repository.port';
import type { GuestGroup } from '../ports/wedding-guest-repository.port';
import { GuestSiteUseCases, type SiteVisitor } from './guest-site.use-cases';
import { NoticesUseCases } from './notices.use-cases';
import { SiteFiles } from './site-files';

export interface GuestGift {
  id: string;
  kind: GiftKind;
  name: string;
  note: string | null;
  /** En un objeto, lo que cuesta más o menos. */
  priceCents: number | null;
  /** `null` si no tiene límite o los novios no enseñan cuánto falta. */
  remainingCents: number | null;
  shopUrl: string | null;
  photoUrl: string | null;
  taken: boolean;
  /** Lo regala su grupo. */
  mine: boolean;
}

export interface GuestContribution {
  id: string;
  giftId: string;
  giftName: string;
  amountCents: number | null;
  received: boolean;
  /** Los novios no lo encuentran en su banco. */
  asked: boolean;
}

export interface GuestGiftList {
  isPreview: boolean;
  style: SiteStyle;
  partners: [string, string];
  /** `null` si los novios no tienen lista. */
  list: {
    intro: string | null;
    account: {
      holder: string;
      iban: string | null;
      bizumPhone: string | null;
    } | null;
    /** «De parte de», para empezar. */
    fromName: string;
    gifts: GuestGift[];
    mine: GuestContribution[];
  } | null;
}

export interface GiveInput {
  fromName: string;
  message?: string | null;
  amountCents?: number;
  method?: GiftMethod;
}

const GONE = 'Ese regalo ya no está en la lista.';

/** La lista de regalos para quien entra en la web con su cuenta. */
@Injectable()
export class GuestGiftsUseCases {
  constructor(
    @Inject(WEDDING_GIFT_REPOSITORY)
    private readonly repo: WeddingGiftRepositoryPort,
    private readonly site: GuestSiteUseCases,
    private readonly files: SiteFiles,
    private readonly notices: NoticesUseCases,
  ) {}

  async view(slug: string, visitor: SiteVisitor): Promise<GuestGiftList> {
    const { site, wedding, isPreview, group } = await this.site.visit(
      slug,
      visitor,
    );
    if (!group && !isPreview) throw new WeddingGuestSessionError();
    const { settings, gifts } = await this.load(wedding.id);
    // La prueba la abre también la organización: ni la cuenta ni lo recaudado.
    const given = group ? await this.repo.contributions(wedding.id) : [];
    const methods = methodsOf(settings);
    const ready = !missingFor(settings, gifts);
    return {
      isPreview: !group,
      style: site.style,
      partners: [wedding.partnerAName, wedding.partnerBName],
      list: ready
        ? {
            intro: settings.intro,
            account: methods.length
              ? {
                  holder: settings.accountHolder!,
                  iban: methods.includes('TRANSFER')
                    ? group
                      ? showIban(settings.iban!)
                      : 'ES00 0000 0000 0000 0000 0000'
                    : null,
                  bizumPhone: methods.includes('BIZUM')
                    ? group
                      ? settings.bizumPhone
                      : '600 000 000'
                    : null,
                }
              : null,
            fromName: group ? namesOf(group) : 'Persona de ejemplo',
            gifts: await Promise.all(
              gifts.map((g) => this.gift(g, settings, given, group)),
            ),
            mine: given
              // Lo que apuntan los novios por su cuenta no se le enseña.
              .filter((c) => c.groupId === group?.id && c.giftId !== null)
              .map((c) => ({
                id: c.id,
                giftId: c.giftId!,
                giftName: gifts.find((g) => g.id === c.giftId)?.name ?? '',
                amountCents: c.amountCents,
                received: !!c.receivedAt,
                asked: !c.receivedAt && !!c.askedAt,
              })),
          }
        : null,
    };
  }

  /**
   * Por qué no puede poner esa cantidad, antes de que vaya al banco; `null` si
   * puede.
   */
  async problem(
    slug: string,
    session: string | undefined,
    giftId: string,
    amountCents: number,
  ): Promise<string | null> {
    const { wedding, group } = await this.site.visit(slug, { session });
    if (!group) throw new WeddingGuestSessionError();
    const { settings, gifts } = await this.load(wedding.id);
    const gift = gifts.find((g) => g.id === giftId);
    if (gift?.kind !== 'MONEY' || missingFor(settings, gifts)) return GONE;
    const given = await this.repo.contributions(wedding.id);
    const { taken, remainingCents } = progressOf(
      gift,
      given.filter((c) => c.giftId === giftId),
    );
    if (taken) return 'Este regalo ya está conseguido. Elige otro.';
    return amountProblem(amountCents, remainingCents, {
      showProgress: settings.showProgress,
      open: gifts.find((g) => g.kind === 'MONEY' && g.priceCents === null)
        ?.name,
    });
  }

  /**
   * Avisa de que ha enviado el dinero, o se queda un objeto. El dinero se
   * apunta aunque otro se haya adelantado: ya ha salido de su banco.
   */
  async give(
    slug: string,
    session: string | undefined,
    giftId: string,
    input: GiveInput,
  ): Promise<GuestGiftList> {
    const { wedding, account, group } = await this.site.visit(slug, {
      session,
    });
    if (!account || !group) throw new WeddingGuestSessionError();
    const fromName = input.fromName.trim();
    if (!fromName) throw new WeddingInvalidError('Pon de parte de quién.');
    const { settings, gifts } = await this.load(wedding.id);
    const gift = gifts.find((g) => g.id === giftId);
    if (!gift || (gift.kind === 'THING' && missingFor(settings, gifts)))
      throw new WeddingInvalidError(GONE);
    const money = gift.kind === 'MONEY';
    if (money) {
      if (!input.method)
        throw new WeddingInvalidError('Di cómo lo has enviado.');
      const problem = amountProblem(input.amountCents, null, {
        showProgress: true,
      });
      if (problem) throw new WeddingInvalidError(problem);
    }
    const id = await this.repo.give(
      wedding.id,
      giftId,
      {
        groupId: group.id,
        guestId: account.guestId,
        fromName,
        message: input.message?.trim() || null,
        amountCents: money ? input.amountCents! : null,
        method: money ? input.method! : null,
      },
      (now, given) => {
        if (now.kind !== gift.kind) throw new WeddingInvalidError(GONE);
        if (!money && given.length)
          throw new WeddingInvalidError(
            'Alguien se ha adelantado y ya lo regala. Elige otro.',
          );
      },
    );
    if (!id) throw new WeddingInvalidError(GONE);
    await this.notices.gift(wedding.id, {
      id,
      fromName,
      name: gift.name,
      money,
    });
    return this.view(slug, { session });
  }

  /** Lo anula, si los novios aún no han confirmado el dinero. */
  async cancel(
    slug: string,
    session: string | undefined,
    contributionId: string,
  ): Promise<GuestGiftList> {
    const { wedding, group } = await this.site.visit(slug, { session });
    if (!group) throw new WeddingGuestSessionError();
    const own = (await this.repo.contributions(wedding.id)).find(
      (c) =>
        c.id === contributionId && c.groupId === group.id && c.giftId !== null,
    );
    if (own && !(await this.repo.deleteContribution(own.id, true)))
      throw new WeddingInvalidError(
        'Los novios ya lo han recibido. Si hay un error, escríbeles.',
      );
    return this.view(slug, { session });
  }

  private async load(weddingId: string) {
    const [settings, gifts] = await Promise.all([
      this.repo.settings(weddingId),
      this.repo.gifts(weddingId),
    ]);
    return { settings, gifts };
  }

  private async gift(
    g: Gift,
    settings: GiftSettings,
    all: Contribution[],
    group: GuestGroup | null,
  ): Promise<GuestGift> {
    const given = all.filter((c) => c.giftId === g.id);
    const { taken, remainingCents } = progressOf(g, given);
    const shows = g.kind === 'THING' || settings.showProgress;
    return {
      id: g.id,
      kind: g.kind,
      name: g.name,
      note: g.note,
      priceCents: shows ? g.priceCents : null,
      remainingCents: shows ? remainingCents : null,
      shopUrl: g.shopUrl,
      photoUrl: g.photoKey && (await this.files.url(g.photoKey)),
      taken,
      mine: !!group && given.some((c) => c.groupId === group.id),
    };
  }
}

/** «Carmen y Antonio»: los adultos que vienen o, si no viene nadie, todos. */
function namesOf(group: GuestGroup): string {
  const adults = group.guests.filter((g) => g.ageGroup === 'ADULT');
  const going = adults.filter((g) => g.rsvpStatus === 'ATTENDING');
  return (
    joinNames((going.length ? going : adults).map((g) => g.firstName)) ||
    group.name
  ).slice(0, 120);
}
