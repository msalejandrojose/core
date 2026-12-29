import { Inject, Injectable } from '@nestjs/common';
import {
  WeddingForbiddenError,
  WeddingInvalidError,
  WeddingNotFoundError,
} from '../../domain/errors/wedding.errors';
import {
  canManageGifts,
  cleanBizum,
  cleanIban,
  cleanShopUrl,
  euros,
  MAX_GIFTS,
  missingFor,
  progressOf,
  showIban,
  type GiftKind,
  type GiftListMissing,
  MAX_NOTED,
  type GiftProgress,
  type ReceivedMethod,
} from '../../domain/services/gifts';
import { whatsappNumber, whatsappUrl } from '../../domain/services/guests';
import {
  canSeeWedding,
  type WeddingActor,
} from '../../domain/services/wedding-actor';
import {
  WEDDING_GIFT_REPOSITORY,
  type Contribution,
  type Gift,
  type GiftData,
  type GiftSettings,
  type NotedGift,
  type WeddingGiftRepositoryPort,
} from '../ports/wedding-gift-repository.port';
import {
  WEDDING_REPOSITORY,
  type WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { HistoryUseCases } from './history.use-cases';
import { SiteFiles } from './site-files';
import { SiteUseCases } from './site.use-cases';

export interface GiftView extends GiftProgress {
  id: string;
  kind: GiftKind;
  name: string;
  note: string | null;
  priceCents: number | null;
  shopUrl: string | null;
  photoUrl: string | null;
  /** Quién regala el objeto. */
  takenBy: string | null;
  /** Ya lo ha elegido alguien: no se puede quitar ni cambiar de tipo. */
  given: boolean;
}

export interface ContributionView {
  id: string;
  /** `null` si lo apuntaron ellos: no es de la lista. */
  giftId: string | null;
  groupId: string | null;
  giftName: string;
  fromName: string;
  message: string | null;
  amountCents: number | null;
  method: ReceivedMethod | null;
  /** Falta ver el dinero en el banco. */
  pending: boolean;
  asked: boolean;
  thanked: boolean;
  createdAt: Date;
  /** WhatsApp ya escrito; `null` si no hay un móvil suyo. */
  askUrl: string | null;
  thankUrl: string | null;
}

export interface GiftListView extends GiftSettings {
  /** Los invitados la ven en la web. */
  isVisible: boolean;
  missing: GiftListMissing | null;
  isSitePublished: boolean;
  /** Tal como la ven, sin la cuenta ni lo recaudado. */
  previewUrl: string;
  receivedCents: number;
  pendingCents: number;
  gifts: GiftView[];
  contributions: ContributionView[];
  /** Grupos de invitados de los que no hay nada apuntado. */
  without: { id: string; name: string }[];
}

export type GiftPatch = Partial<GiftData> & { first?: boolean };

/** La lista de regalos para los novios, y solo para ellos. */
@Injectable()
export class GiftsUseCases {
  constructor(
    @Inject(WEDDING_GIFT_REPOSITORY)
    private readonly repo: WeddingGiftRepositoryPort,
    @Inject(WEDDING_REPOSITORY)
    private readonly weddings: WeddingRepositoryPort,
    private readonly site: SiteUseCases,
    private readonly files: SiteFiles,
    private readonly history: HistoryUseCases,
  ) {}

  async view(actor: WeddingActor, weddingId: string): Promise<GiftListView> {
    await this.own(actor, weddingId);
    return this.build(actor, weddingId);
  }

  async update(
    actor: WeddingActor,
    weddingId: string,
    input: Partial<GiftSettings>,
  ): Promise<GiftListView> {
    await this.own(actor, weddingId);
    const patch: Partial<GiftSettings> = {};
    if (input.showProgress !== undefined)
      patch.showProgress = input.showProgress;
    if (input.acceptsBizum !== undefined)
      patch.acceptsBizum = input.acceptsBizum;
    if (input.intro !== undefined) patch.intro = text(input.intro);
    if (input.accountHolder !== undefined)
      patch.accountHolder = text(input.accountHolder);
    if (input.iban !== undefined)
      patch.iban = checked(
        input.iban,
        cleanIban,
        'Ese IBAN no es correcto. Revisad que no falte ni sobre ningún número.',
      );
    if (input.bizumPhone !== undefined)
      patch.bizumPhone = checked(
        input.bizumPhone,
        cleanBizum,
        'Ese teléfono no parece un móvil. Por ejemplo: 600 111 222.',
      );
    const before = await this.repo.settings(weddingId);
    const after = { ...before, ...patch };
    if (after.acceptsBizum && !after.bizumPhone)
      throw new WeddingInvalidError('Falta el teléfono del Bizum.');
    if (Object.keys(patch).length)
      await this.repo.saveSettings(weddingId, patch);
    // Sin el número ni los regalos: el historial lo ve la organización.
    if (
      before.iban !== after.iban ||
      before.bizumPhone !== after.bizumPhone ||
      before.accountHolder !== after.accountHolder
    )
      await this.history.record({ actor }, weddingId, [
        { section: 'WEDDING', action: 'cambió la cuenta para los regalos' },
      ]);
    return this.build(actor, weddingId);
  }

  // ── Los regalos ────────────────────────────────────────────────────────

  async addGift(
    actor: WeddingActor,
    weddingId: string,
    input: GiftData,
  ): Promise<{ id: string; list: GiftListView }> {
    await this.own(actor, weddingId);
    if ((await this.repo.gifts(weddingId)).length >= MAX_GIFTS)
      throw new WeddingInvalidError(
        `Caben ${MAX_GIFTS} regalos. Quitad alguno para poner otro.`,
      );
    const id = await this.repo.createGift(weddingId, giftData(input));
    return { id, list: await this.build(actor, weddingId) };
  }

  async updateGift(
    actor: WeddingActor,
    weddingId: string,
    giftId: string,
    { first, ...input }: GiftPatch,
  ): Promise<GiftListView> {
    await this.own(actor, weddingId);
    const gift = await this.gift(weddingId, giftId);
    if (Object.keys(input).length) {
      const data = giftData({ ...gift, ...input });
      const given = (await this.repo.contributions(weddingId)).filter(
        (c) => c.giftId === giftId,
      );
      if (given.length && data.kind !== gift.kind)
        throw new WeddingInvalidError(
          'Ya lo ha elegido alguien: no se puede cambiar de tipo.',
        );
      const { raisedCents } = progressOf(data, given);
      if (
        data.kind === 'MONEY' &&
        data.priceCents !== null &&
        data.priceCents !== gift.priceCents &&
        data.priceCents < raisedCents
      )
        throw new WeddingInvalidError(
          `Ya han puesto ${euros(raisedCents)}: el total no puede ser menos.`,
        );
      await this.repo.updateGift(giftId, data);
    }
    if (first) await this.repo.moveGiftFirst(weddingId, giftId);
    return this.build(actor, weddingId);
  }

  async deleteGift(
    actor: WeddingActor,
    weddingId: string,
    giftId: string,
  ): Promise<GiftListView> {
    await this.own(actor, weddingId);
    const gift = await this.gift(weddingId, giftId);
    if (!(await this.repo.deleteGift(giftId)))
      throw new WeddingInvalidError(
        'Alguien ya lo ha elegido, así que no se puede quitar.',
      );
    await this.removePhoto(gift);
    return this.build(actor, weddingId);
  }

  /** Su foto; sin `file`, vuelve el dibujo. */
  async setPhoto(
    actor: WeddingActor,
    weddingId: string,
    giftId: string,
    file: { photo: Buffer; thumb: Buffer } | null,
  ): Promise<GiftListView> {
    await this.own(actor, weddingId);
    const gift = await this.gift(weddingId, giftId);
    const saved =
      file && (await this.files.save(weddingId, file.photo, file.thumb));
    const keys = {
      photoKey: saved?.storageKey ?? null,
      thumbKey: saved?.thumbKey ?? null,
    };
    try {
      await this.repo.updateGift(giftId, keys);
    } catch (e) {
      await this.removePhoto(keys);
      throw e;
    }
    await this.removePhoto(gift);
    return this.build(actor, weddingId);
  }

  // ── Lo que apuntan ellos ───────────────────────────────────────────────

  async note(
    actor: WeddingActor,
    weddingId: string,
    input: NotedGift,
    now = new Date(),
  ): Promise<GiftListView> {
    await this.own(actor, weddingId);
    const noted = (await this.repo.contributions(weddingId)).filter(
      (c) => c.giftId === null,
    );
    if (noted.length >= MAX_NOTED)
      throw new WeddingInvalidError('Ya tenéis demasiados regalos apuntados.');
    await this.repo.note(weddingId, await this.noted(weddingId, input), now);
    return this.build(actor, weddingId);
  }

  async updateNoted(
    actor: WeddingActor,
    weddingId: string,
    id: string,
    input: NotedGift,
  ): Promise<GiftListView> {
    await this.own(actor, weddingId);
    const data = await this.noted(weddingId, input);
    if (!(await this.repo.updateNoted(weddingId, id, data)))
      throw new WeddingInvalidError(
        'Solo podéis cambiar los que habéis apuntado vosotros.',
      );
    return this.build(actor, weddingId);
  }

  private async noted(weddingId: string, g: NotedGift): Promise<NotedGift> {
    const fromName = text(g.fromName);
    if (!fromName) throw new WeddingInvalidError('Poned de quién es.');
    const thing = text(g.thing);
    if (!g.amountCents && !thing)
      throw new WeddingInvalidError('Poned cuánto dinero o qué regalo es.');
    // El grupo solo sirve si es de esta boda.
    const group =
      g.groupId &&
      (await this.repo.givers(weddingId)).find((x) => x.id === g.groupId);
    return {
      fromName,
      thing,
      groupId: group ? group.id : null,
      message: text(g.message),
      amountCents: g.amountCents || null,
      method: g.amountCents ? (g.method ?? 'CASH') : null,
    };
  }

  // ── Lo que llega ───────────────────────────────────────────────────────

  async mark(
    actor: WeddingActor,
    weddingId: string,
    contributionId: string,
    input: { received?: boolean; asked?: boolean; thanked?: boolean },
    now = new Date(),
  ): Promise<GiftListView> {
    await this.own(actor, weddingId);
    const c = await this.contribution(weddingId, contributionId);
    const at = (on: boolean | undefined) => (on ? now : null);
    await this.repo.updateContribution(c.id, {
      // Un objeto no pasa por el banco.
      ...(input.received !== undefined &&
        c.amountCents !== null && { receivedAt: at(input.received) }),
      ...(input.asked !== undefined && { askedAt: at(input.asked) }),
      ...(input.thanked !== undefined && { thankedAt: at(input.thanked) }),
    });
    return this.build(actor, weddingId);
  }

  /** No ha llegado nunca, o se apuntó por error: vuelve a estar libre. */
  async removeContribution(
    actor: WeddingActor,
    weddingId: string,
    contributionId: string,
  ): Promise<GiftListView> {
    await this.own(actor, weddingId);
    const c = await this.contribution(weddingId, contributionId);
    await this.repo.deleteContribution(c.id, false);
    return this.build(actor, weddingId);
  }

  // ── Ayudas ─────────────────────────────────────────────────────────────

  private async build(
    actor: WeddingActor,
    weddingId: string,
  ): Promise<GiftListView> {
    const [settings, gifts, given, site, givers] = await Promise.all([
      this.repo.settings(weddingId),
      this.repo.gifts(weddingId),
      this.repo.contributions(weddingId),
      this.site.view(actor, weddingId),
      this.repo.givers(weddingId),
    ]);
    const missing = missingFor(settings, gifts);
    const names = new Map(gifts.map((g) => [g.id, g.name]));
    const sum = (pending: boolean) =>
      given
        .filter((c) => isPending(c) === pending)
        .reduce((a, c) => a + (c.amountCents ?? 0), 0);
    const [url, preview] = site.previewUrl.split('#');
    return {
      ...settings,
      iban: settings.iban && showIban(settings.iban),
      missing,
      isVisible: !missing && site.isPublished,
      isSitePublished: site.isPublished,
      previewUrl: `${url}/regalos#${preview}`,
      receivedCents: sum(false),
      pendingCents: sum(true),
      gifts: await Promise.all(
        gifts.map(async (g): Promise<GiftView> => {
          const own = given.filter((c) => c.giftId === g.id);
          return {
            id: g.id,
            kind: g.kind,
            name: g.name,
            note: g.note,
            priceCents: g.priceCents,
            shopUrl: g.shopUrl,
            photoUrl: g.thumbKey && (await this.files.url(g.thumbKey)),
            ...progressOf(g, own),
            takenBy: g.kind === 'THING' ? (own[0]?.fromName ?? null) : null,
            given: own.length > 0,
          };
        }),
      ),
      contributions: given.map((c) =>
        toView(c, c.giftId ? (names.get(c.giftId) ?? '') : (c.thing ?? '')),
      ),
      without: givers.filter((g) => !given.some((c) => c.groupId === g.id)),
    };
  }

  private async gift(weddingId: string, id: string): Promise<Gift> {
    const gift = (await this.repo.gifts(weddingId)).find((g) => g.id === id);
    if (!gift) throw new WeddingInvalidError('Ese regalo ya no está.');
    return gift;
  }

  private async contribution(weddingId: string, id: string) {
    const c = (await this.repo.contributions(weddingId)).find(
      (x) => x.id === id,
    );
    if (!c) throw new WeddingInvalidError('Lo han anulado: ya no está.');
    return c;
  }

  private removePhoto(g: Pick<Gift, 'photoKey' | 'thumbKey'>): Promise<void> {
    return this.files.remove(
      [g.photoKey, g.thumbKey].filter((k): k is string => k !== null),
    );
  }

  private async own(actor: WeddingActor, weddingId: string): Promise<void> {
    const wedding = await this.weddings.findById(weddingId);
    if (
      !wedding ||
      !canSeeWedding(actor, {
        id: weddingId,
        venueId: wedding.venue?.id ?? null,
      })
    )
      throw new WeddingNotFoundError(weddingId);
    if (!canManageGifts(actor, weddingId))
      throw new WeddingForbiddenError('gifts');
  }
}

const text = (v: string | null) => v?.trim() || null;

/** Vacío se borra; si no, tiene que valer. */
function checked(
  value: string | null,
  clean: (v: string) => string | null,
  problem: string,
): string | null {
  const v = text(value);
  if (!v) return null;
  const ok = clean(v);
  if (!ok) throw new WeddingInvalidError(problem);
  return ok;
}

function giftData(g: GiftData): GiftData {
  const name = text(g.name);
  if (!name) throw new WeddingInvalidError('Poned qué es.');
  return {
    kind: g.kind,
    name,
    note: text(g.note),
    priceCents: g.priceCents,
    shopUrl:
      g.kind === 'THING'
        ? checked(
            g.shopUrl,
            cleanShopUrl,
            'Ese enlace no parece correcto. Copiadlo desde la tienda.',
          )
        : null,
  };
}

const isPending = (c: Contribution) => c.amountCents !== null && !c.receivedAt;

function toView(c: Contribution, giftName: string): ContributionView {
  const phone = whatsappNumber(c.phone);
  const pending = isPending(c);
  return {
    id: c.id,
    giftId: c.giftId,
    groupId: c.groupId,
    giftName,
    fromName: c.fromName,
    message: c.message,
    amountCents: c.amountCents,
    method: c.method,
    pending,
    asked: pending && !!c.askedAt,
    thanked: !!c.thankedAt,
    createdAt: c.createdAt,
    askUrl:
      phone &&
      whatsappUrl(
        phone,
        `Hola, ${c.fromName}. ¡Mil gracias por el regalo! Todavía no vemos los ${euros(c.amountCents ?? 0)} en nuestra cuenta. ¿Podéis mirar en vuestro banco si salió bien?`,
      ),
    thankUrl:
      phone &&
      whatsappUrl(
        phone,
        `Hola, ${c.fromName}. ¡Muchísimas gracias por el regalo! Nos ha hecho mucha ilusión.`,
      ),
  };
}
