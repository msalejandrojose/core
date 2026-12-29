// La lista de regalos: cómo se paga, cuánto falta y qué se puede regalar.
// Reglas puras, sin Nest ni Prisma. El dinero nunca pasa por Unaly: va del
// banco del invitado al de los novios y aquí solo se apunta.

import type { WeddingActor } from './wedding-actor';

export const GIFT_KINDS = ['MONEY', 'THING'] as const;
export type GiftKind = (typeof GIFT_KINDS)[number];
export const GIFT_METHODS = ['TRANSFER', 'BIZUM'] as const;
export type GiftMethod = (typeof GIFT_METHODS)[number];
/** Además, lo que solo apuntan los novios: en mano o en un sobre. */
export const RECEIVED_METHODS = ['CASH', 'BIZUM', 'TRANSFER'] as const;
export type ReceivedMethod = (typeof RECEIVED_METHODS)[number];

export const MAX_GIFTS = 60;
export const MIN_GIFT_CENTS = 100;
export const MAX_GIFT_CENTS = 2_000_000;
export const MAX_PRICE_CENTS = 10_000_000;
/** Los que apuntan ellos, que no son de la lista. */
export const MAX_NOTED = 1000;

/** Solo los novios: ni la organización ni la finca ven quién regala ni cuánto. */
export const canManageGifts = (actor: WeddingActor, weddingId: string) =>
  actor.coupleWeddingIds.includes(weddingId);

// ── La cuenta ────────────────────────────────────────────────────────────

/** El IBAN sin espacios, o `null` si está mal copiado. */
export function cleanIban(value: string): string | null {
  const iban = value.replace(/[\s.-]/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return null;
  if (iban.startsWith('ES') && iban.length !== 24) return null;
  let rest = 0;
  for (const c of iban.slice(4) + iban.slice(0, 4))
    for (const digit of String(parseInt(c, 36)))
      rest = (rest * 10 + Number(digit)) % 97;
  return rest === 1 ? iban : null;
}

export const showIban = (iban: string) => iban.replace(/(.{4})(?=.)/g, '$1 ');

/** Un móvil español, que es lo que admite Bizum: «600 111 222». */
export function cleanBizum(value: string): string | null {
  const digits = value.replace(/\D/g, '').replace(/^(00)?34(?=\d{9}$)/, '');
  return /^[67]\d{8}$/.test(digits)
    ? digits.replace(/(\d{3})(?=\d)/g, '$1 ')
    : null;
}

export interface GiftAccount {
  accountHolder: string | null;
  iban: string | null;
  acceptsBizum: boolean;
  bizumPhone: string | null;
}

/** Por dónde se puede enviar; vacío si aún no han puesto la cuenta. */
export function methodsOf(a: GiftAccount): GiftMethod[] {
  if (!a.accountHolder) return [];
  return GIFT_METHODS.filter((m) =>
    m === 'TRANSFER' ? !!a.iban : a.acceptsBizum && !!a.bizumPhone,
  );
}

export type GiftListMissing = 'GIFTS' | 'ACCOUNT';

/** Lo que falta para poder enseñar la lista; `null` si está lista. */
export function missingFor(
  account: GiftAccount,
  gifts: { kind: GiftKind }[],
): GiftListMissing | null {
  if (!gifts.length) return 'GIFTS';
  if (gifts.some((g) => g.kind === 'MONEY') && !methodsOf(account).length)
    return 'ACCOUNT';
  return null;
}

// ── Cada regalo ──────────────────────────────────────────────────────────

/** El enlace a la tienda, con su `https://`; `null` si no es una dirección. */
export function cleanShopUrl(value: string): string | null {
  const text = value.trim();
  try {
    const url = new URL(
      /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`,
    );
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.')
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export interface GiftGiven {
  amountCents: number | null;
}

export interface GiftProgress {
  /** Con lo que está por comprobar: así no se pasa de lo que cuesta. */
  raisedCents: number;
  /** `null` si no tiene límite o es un objeto. */
  remainingCents: number | null;
  /** Ya no se puede regalar. */
  taken: boolean;
}

export function progressOf(
  gift: { kind: GiftKind; priceCents: number | null },
  given: GiftGiven[],
): GiftProgress {
  const raisedCents = given.reduce((a, g) => a + (g.amountCents ?? 0), 0);
  if (gift.kind === 'THING')
    return { raisedCents: 0, remainingCents: null, taken: given.length > 0 };
  const remainingCents =
    gift.priceCents === null
      ? null
      : Math.max(0, gift.priceCents - raisedCents);
  return { raisedCents, remainingCents, taken: remainingCents === 0 };
}

/** «1.500 €», «12,50 €». */
export function euros(cents: number): string {
  const [int, dec] = (cents / 100).toFixed(2).split('.');
  const whole = int.replace(/\B(?=(\d{3})+$)/g, '.');
  return `${whole}${dec === '00' ? '' : `,${dec}`}\u00a0€`;
}

/**
 * Por qué no se puede poner esa cantidad; `null` si se puede. `open` es el
 * nombre de un regalo sin límite, para lo que pase.
 */
export function amountProblem(
  amountCents: number | undefined,
  remainingCents: number | null,
  opts: { showProgress: boolean; open?: string },
): string | null {
  if (!amountCents || amountCents < MIN_GIFT_CENTS)
    return 'Elige una cantidad.';
  if (amountCents > MAX_GIFT_CENTS)
    return `Como mucho, ${euros(MAX_GIFT_CENTS)} de una vez.`;
  if (remainingCents === null || amountCents <= remainingCents) return null;
  const rest = opts.open
    ? ` Lo que pase de ahí podéis ponerlo en «${opts.open}».`
    : '';
  return opts.showProgress
    ? `Para este regalo solo faltan ${euros(remainingCents)}.${rest}`
    : `Es más de lo que falta para este regalo.${rest || ' Prueba con menos.'}`;
}

/** Asunto del aviso a los novios. */
export const giftKey = (contributionId: string) => `gift:${contributionId}`;

/** Al borrar los datos de alguien, su regalo se queda sin nombre. */
export const FORGOTTEN_GIVER = 'Un invitado';
