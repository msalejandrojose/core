import { beforeEach, describe, expect, it } from 'vitest';
import {
  defaultKind,
  kindsNow,
  markSeen,
  openKind,
  readSeen,
  storyDay,
  storyHost,
  storyOffer,
} from './story';

const offer = (days: number | null, over = {}) =>
  storyOffer({ days, published: true, photos: 5, seen: [], ...over });

describe('historia de Instagram', () => {
  beforeEach(() => localStorage.clear());

  it('antes de la boda se anuncia y después se cuenta', () => {
    expect(kindsNow(null)).toEqual(['ANNOUNCE']);
    expect(kindsNow(0)).toEqual(['ANNOUNCE', 'COUNTDOWN']);
    expect(kindsNow(-1)).toEqual(['MARRIED', 'THANKS']);
  });

  it('la que se abre siempre es de las que tocan', () => {
    for (const days of [null, 300, 100, 1, 0, -1, -8, -200])
      for (const photos of [0, 5])
        expect(kindsNow(days)).toContain(defaultKind(days, photos));
    expect(defaultKind(-20, 5)).toBe('THANKS');
    expect(defaultKind(-20, 0)).toBe('MARRIED');
  });

  it('no abre una que hoy no toca', () => {
    expect(openKind(50, 0, 'ANNOUNCE')).toBe('ANNOUNCE');
    expect(openKind(50, 0, 'THANKS')).toBe('COUNTDOWN');
    expect(openKind(-2, 0, 'nada')).toBe('MARRIED');
  });

  it('se ofrece solo cuando toca', () => {
    expect(offer(null)).toBeNull();
    expect(offer(200)?.kind).toBe('ANNOUNCE');
    // Si la web no está publicada, igual todavía no lo han contado.
    expect(offer(200, { published: false })).toBeNull();
    expect(offer(100)?.text).toContain('100 días');
    expect(offer(98)?.key).toBe('d100');
    expect(offer(60)).toBeNull();
    expect(offer(1)?.text).toContain('víspera');
    expect(offer(0)).toBeNull();
    expect(offer(-1)?.kind).toBe('MARRIED');
    expect(offer(-10)?.kind).toBe('THANKS');
    expect(offer(-10, { photos: 0 })).toBeNull();
    expect(offer(-90)).toBeNull();
  });

  it('si dicen que no, esa no vuelve, pero la siguiente sí', () => {
    markSeen('w1', 'd100');
    expect(offer(99, { seen: readSeen('w1') })).toBeNull();
    expect(offer(30, { seen: readSeen('w1') })?.key).toBe('d30');
    expect(readSeen('w2')).toEqual([]);
  });

  it('pone el año solo si no es este', () => {
    const now = new Date(2026, 11, 25);
    expect(storyDay('2026-12-12', now)).toBe('12 de diciembre');
    expect(storyDay('2027-05-22', now)).toBe('22 de mayo de 2027');
  });

  it('firma con el dominio de la web', () => {
    expect(storyHost('https://unaly.example/boda/lucia')).toBe('unaly.example');
    expect(storyHost(undefined)).toBe('unaly.ajly.online');
  });
});
