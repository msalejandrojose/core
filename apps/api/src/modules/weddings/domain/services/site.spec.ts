import { cleanSlug, defaultSlug, menuPicking, menusFor, siteUrl } from './site';

const WEDDING = new Date('2027-06-12T00:00:00Z');
const NOW = new Date('2027-05-01T10:00:00Z');

describe('dirección de la web', () => {
  it('sale de los nombres, sin acentos', () => {
    expect(defaultSlug('Lucía', 'Marcos')).toBe('lucia-y-marcos');
    expect(defaultSlug('李', '王')).toBe('nuestra-boda');
    expect(defaultSlug('A'.repeat(80), 'B').length).toBeLessThanOrEqual(55);
  });

  it('limpia lo que se escribe y rechaza lo que se queda en nada', () => {
    expect(cleanSlug(' Lucía & Marcos 2027! ')).toBe('lucia-marcos-2027');
    expect(cleanSlug('¡!')).toBeNull();
    expect(cleanSlug('ab')).toBeNull();
    expect(cleanSlug(`${'a'.repeat(59)}-b`)).toBe('a'.repeat(59));
  });

  it('va en el mismo dominio que la invitación', () => {
    const config = (vars: Record<string, string>) => ({
      get: <T>(k: string) => vars[k] as T | undefined,
    });
    expect(
      siteUrl(config({ RSVP_PUBLIC_URL: 'https://bodas.test/rsvp' }), 'a-y-b'),
    ).toBe('https://bodas.test/boda/a-y-b');
    expect(siteUrl(config({ APP_URL: 'https://x.test' }), 'a-y-b')).toBe(
      'https://x.test/boda/a-y-b',
    );
  });
});

describe('hasta cuándo se elige menú', () => {
  const on = { guestsPickMenu: true, menuDeadline: null };

  it('sin fecha propia, hasta que hay que entregarlos a la finca', () => {
    const due = new Date('2027-05-20T00:00:00Z');
    expect(
      menuPicking(on, { dueDate: due, deliveredAt: null }, WEDDING, NOW),
    ).toEqual({ until: '2027-05-20', open: true });
    const byDefault = menuPicking(on, undefined, WEDDING, NOW);
    expect(byDefault.open).toBe(true);
    expect(byDefault.until! < '2027-06-12').toBe(true);
  });

  it('el último día cuenta entero, en hora de España', () => {
    const site = { ...on, menuDeadline: new Date('2027-05-01T00:00:00Z') };
    const at = (t: string) =>
      menuPicking(site, undefined, WEDDING, new Date(t)).open;
    expect(at('2027-05-01T21:59:00Z')).toBe(true);
    expect(at('2027-05-01T22:01:00Z')).toBe(false);
  });

  it('se cierra al entregarlos, o si los novios no lo activan', () => {
    const delivered = { dueDate: null, deliveredAt: NOW };
    expect(menuPicking(on, delivered, WEDDING, NOW).open).toBe(false);
    const off = { ...on, guestsPickMenu: false };
    expect(menuPicking(off, undefined, WEDDING, NOW).open).toBe(false);
  });
});

describe('entre qué menús elige cada uno', () => {
  const menus = [
    { id: 'a', kind: 'ADULT', isActive: true },
    { id: 'c', kind: 'CHILD', isActive: true },
    { id: 'x', kind: 'VEGAN', isActive: false },
  ] as const;
  const ids = (
    ageGroup: 'ADULT' | 'CHILD' | 'BABY',
    rsvpStatus = 'ATTENDING',
  ) =>
    menusFor({ ageGroup, rsvpStatus: rsvpStatus as 'ATTENDING' }, [
      ...menus,
    ]).map((m) => m.id);

  it('el infantil, solo los niños; quien no viene, ninguno', () => {
    expect(ids('ADULT')).toEqual(['a']);
    expect(ids('CHILD')).toEqual(['a', 'c']);
    expect(ids('BABY')).toEqual([]);
    expect(ids('ADULT', 'PENDING')).toEqual([]);
  });
});
