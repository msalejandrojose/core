import type {
  GiftAccount,
  GiftKind,
  GiftMethod,
  ReceivedMethod,
} from '../../domain/services/gifts';

export const WEDDING_GIFT_REPOSITORY = Symbol('WEDDING_GIFT_REPOSITORY');

export interface GiftSettings extends GiftAccount {
  intro: string | null;
  showProgress: boolean;
}

export interface GiftData {
  kind: GiftKind;
  name: string;
  note: string | null;
  priceCents: number | null;
  shopUrl: string | null;
}

export interface Gift extends GiftData {
  id: string;
  photoKey: string | null;
  thumbKey: string | null;
}

export interface NewContribution {
  groupId: string;
  guestId: string;
  fromName: string;
  message: string | null;
  amountCents: number | null;
  method: GiftMethod | null;
}

/** Lo que apuntan los novios: en un sobre, un Bizum directo, una vajilla… */
export interface NotedGift {
  groupId: string | null;
  fromName: string;
  message: string | null;
  amountCents: number | null;
  method: ReceivedMethod | null;
  thing: string | null;
}

export interface Contribution extends Omit<
  NewContribution,
  'groupId' | 'guestId' | 'method'
> {
  id: string;
  /** `null` si lo han apuntado ellos. */
  giftId: string | null;
  thing: string | null;
  method: ReceivedMethod | null;
  groupId: string | null;
  /** Para escribirle: el del grupo o el de alguien que venga en él. */
  phone: string | null;
  receivedAt: Date | null;
  askedAt: Date | null;
  thankedAt: Date | null;
  createdAt: Date;
}

export interface WeddingGiftRepositoryPort {
  /** Sin nada guardado, las opciones por defecto. */
  settings(weddingId: string): Promise<GiftSettings>;
  saveSettings(weddingId: string, data: Partial<GiftSettings>): Promise<void>;

  /** En el orden en que se enseñan. */
  gifts(weddingId: string): Promise<Gift[]>;
  /** Al final de la lista. */
  createGift(weddingId: string, data: GiftData): Promise<string>;
  updateGift(
    id: string,
    data: Partial<GiftData & Pick<Gift, 'photoKey' | 'thumbKey'>>,
  ): Promise<void>;
  moveGiftFirst(weddingId: string, id: string): Promise<void>;
  /** `false` si alguien ya lo ha regalado. */
  deleteGift(id: string): Promise<boolean>;

  /** Los últimos, primero. */
  contributions(weddingId: string): Promise<Contribution[]>;
  /**
   * Apunta un regalo. `check` ve el regalo y lo que ya hay, sin que nadie más
   * pueda apuntarse a la vez; si lanza, no se guarda. `null` si no existe.
   */
  give(
    weddingId: string,
    giftId: string,
    data: NewContribution,
    check: (gift: Gift, given: { amountCents: number | null }[]) => void,
  ): Promise<string | null>;
  /** Uno que no es de la lista: ya lo tienen. */
  note(weddingId: string, data: NotedGift, at: Date): Promise<string>;
  /** `false` si no es de los que apuntan ellos. */
  updateNoted(weddingId: string, id: string, data: NotedGift): Promise<boolean>;
  /** Los grupos de invitados, sin los que han dicho que no vienen. */
  givers(weddingId: string): Promise<{ id: string; name: string }[]>;
  updateContribution(
    id: string,
    data: Partial<Pick<Contribution, 'receivedAt' | 'askedAt' | 'thankedAt'>>,
  ): Promise<void>;
  /**
   * Lo quita, con su aviso a los novios. Con `pendingOnly`, `false` si ya
   * habían confirmado el dinero.
   */
  deleteContribution(id: string, pendingOnly: boolean): Promise<boolean>;
}
