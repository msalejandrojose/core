// La lista de regalos de una boda (`/wedding-sites/:slug/gifts`). El dinero
// va del banco del invitado al de los novios: aquí solo se apunta.
import type { SiteStyle } from './wedding-site';

export type GiftKind = 'MONEY' | 'THING';
export type GiftMethod = 'TRANSFER' | 'BIZUM';

export interface GuestGift {
  id: string;
  kind: GiftKind;
  name: string;
  note: string | null;
  priceCents: number | null;
  /** `null` si no tiene límite o los novios no enseñan cuánto falta. */
  remainingCents: number | null;
  shopUrl: string | null;
  photoUrl: string | null;
  taken: boolean;
  mine: boolean;
}

export interface GuestContribution {
  id: string;
  giftId: string;
  giftName: string;
  amountCents: number | null;
  received: boolean;
  asked: boolean;
}

export interface GuestGifts {
  intro: string | null;
  account: {
    holder: string;
    iban: string | null;
    bizumPhone: string | null;
  } | null;
  fromName: string;
  gifts: GuestGift[];
  mine: GuestContribution[];
}

export interface GuestGiftList {
  isPreview: boolean;
  style: SiteStyle;
  partners: string[];
  list: GuestGifts | null;
}

export interface GiveBody {
  fromName: string;
  message: string;
  amountCents?: number;
  method?: GiftMethod;
}

/** «1.500 €», siempre con punto: el navegador no lo pone con cuatro cifras. */
export function euros(cents: number): string {
  const [int, dec] = (cents / 100).toFixed(2).split('.');
  const whole = int.replace(/\B(?=(\d{3})+$)/g, '.');
  return `${whole}${dec === '00' ? '' : `,${dec}`}\u00a0€`;
}

/** Las tres cantidades que se ofrecen, en céntimos, sin pasarse. */
export function amountsFor(remainingCents: number | null): number[] {
  if (remainingCents === null || remainingCents >= 20_000)
    return [5_000, 10_000, 15_000];
  return [...new Set([2_500, 5_000, remainingCents])]
    .filter((n) => n <= remainingCents)
    .sort((a, b) => a - b);
}

/** «Regalo Carmen y Antonio»: los bancos cortan los conceptos largos. */
export const conceptFor = (from: string) =>
  `Regalo ${from.trim() || 'de boda'}`.slice(0, 140);

export type Drawing =
  'trip' | 'stay' | 'dinner' | 'coffee' | 'dishes' | 'envelope' | 'box';

const WORDS: [Drawing, RegExp][] = [
  ['dinner', /\b(cenas?|comidas?|restaurantes?|degustacion|almuerzos?)\b/],
  [
    'stay',
    /\b(noches?|hotel|hoteles|ryokan|cabana|spa|balneario|alojamiento)\b/,
  ],
  [
    'trip',
    /\b(luna de miel|viajes?|excursion(es)?|vuelos?|aviones?|avion|escapadas?|crucero|ruta)\b/,
  ],
  ['coffee', /\b(cafeteras?|cafe|te|tetera|tazas?|hervidor)\b/],
  [
    'dishes',
    /\b(vajillas?|platos?|cuencos?|copas?|cubiertos?|cuberteria|sartenes?|ollas?)\b/,
  ],
];

/** El dibujo que va con lo que han escrito, si no hay foto. */
export function drawingFor(gift: Pick<GuestGift, 'name' | 'kind'>): Drawing {
  const name = gift.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return (
    WORDS.find(([, re]) => re.test(name))?.[0] ??
    (gift.kind === 'THING' ? 'box' : 'envelope')
  );
}
