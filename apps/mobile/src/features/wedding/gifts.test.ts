import { describe, expect, it } from 'vitest';
import {
  centsOf,
  giftNote,
  giftsHint,
  priceText,
  type Gift,
  type GiftList,
} from './gifts';

const gift = (g: Partial<Gift>) =>
  ({
    kind: 'MONEY',
    priceCents: 32000,
    raisedCents: 0,
    taken: false,
    takenBy: null,
    ...g,
  }) as Gift;
const list = (l: Partial<GiftList>) =>
  ({
    missing: null,
    isVisible: true,
    receivedCents: 0,
    contributions: [],
    ...l,
  }) as GiftList;
const plain = (s: string) => s.replace(/\u00a0/g, ' ');

describe('regalos', () => {
  it('entiende los importes como se escriben en España', () => {
    expect(centsOf('1.250')).toBe(125000);
    expect(centsOf(' 1250 € ')).toBe(125000);
    expect(centsOf('12,5')).toBe(1250);
    expect(centsOf('')).toBeNull();
    expect(centsOf('12.5')).toBeUndefined();
    expect(centsOf('mucho')).toBeUndefined();
    expect(centsOf('0')).toBeUndefined();
    expect(priceText(1250)).toBe('12,50');
    expect(centsOf(priceText(400000))).toBe(400000);
  });

  it('cuenta cómo va cada uno', () => {
    expect(plain(giftNote(gift({ raisedCents: 20000 })))).toBe(
      '200 € de 320 €',
    );
    expect(plain(giftNote(gift({ raisedCents: 32000, taken: true })))).toBe(
      'Conseguido, 320 €',
    );
    expect(giftNote(gift({ priceCents: null }))).toBe('Sin límite');
    expect(giftNote(gift({ kind: 'THING' }))).toContain('Libre');
    expect(giftNote(gift({ kind: 'THING', takenBy: 'Gonzalo' }))).toBe(
      'Lo regala: Gonzalo',
    );
  });

  it('la portada dice lo que toca hacer', () => {
    expect(giftsHint(list({ missing: 'ACCOUNT', isVisible: false }))).toEqual({
      text: 'Falta la cuenta',
      hot: true,
    });
    expect(
      giftsHint(
        list({
          contributions: [
            { pending: true },
            { pending: false },
          ] as GiftList['contributions'],
        }),
      ),
    ).toEqual({ text: '1 por comprobar', hot: true });
    expect(giftsHint(list({ isVisible: false })).text).toBe(
      'Falta publicar la web',
    );
  });
});
