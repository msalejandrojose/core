import { describe, expect, it } from 'vitest';
import {
  itemDetails,
  messageFor,
  whatsappUrl,
  type Agreement,
} from './agreements';

const base = {
  name: 'DJ Nacho',
  url: 'https://unaly.test/acuerdo#tok',
  events: [],
} as unknown as Agreement;

describe('acuerdos', () => {
  it('abre el chat del proveedor si el móvil vale', () => {
    expect(whatsappUrl('600 11 22 33', 'a b')).toBe(
      'https://wa.me/34600112233?text=a%20b',
    );
    expect(whatsappUrl('+351 912 345 678', 'x')).toBe(
      'https://wa.me/351912345678?text=x',
    );
    expect(whatsappUrl('91 555', 'x')).toBe('https://wa.me/?text=x');
    expect(whatsappUrl(null, 'x')).toBe('https://wa.me/?text=x');
  });

  it('el mensaje lleva el enlace y dice si ha cambiado algo', () => {
    expect(messageFor(base)).toMatch(/por escrito[\s\S]*acuerdo#tok$/);
    const again = {
      ...base,
      events: [{ kind: 'CHANGED' }],
    } as unknown as Agreement;
    expect(messageFor(again)).toMatch(/cambiado algo/);
  });

  it('precio y fecha de cada cosa', () => {
    expect(itemDetails({ amountCents: 15000, dueDate: '2027-03-01' })).toMatch(
      /^150\s€ · 1 de marzo de 2027$/,
    );
    expect(itemDetails({ amountCents: null, dueDate: null })).toBe('');
  });
});
