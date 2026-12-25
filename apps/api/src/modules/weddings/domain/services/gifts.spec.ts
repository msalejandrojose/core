import {
  amountProblem,
  cleanBizum,
  cleanIban,
  cleanShopUrl,
  euros,
  methodsOf,
  missingFor,
  progressOf,
  showIban,
} from './gifts';

const ACCOUNT = {
  accountHolder: 'Lucía y Marcos',
  iban: 'ES9121000418450200051332',
  acceptsBizum: false,
  bizumPhone: null,
};

describe('la cuenta para los regalos', () => {
  it('el IBAN se guarda limpio y se rechaza si está mal copiado', () => {
    const iban = cleanIban(' es91 2100 0418 4502 0005 1332 ');
    expect(iban).toBe(ACCOUNT.iban);
    expect(showIban(iban!)).toBe('ES91 2100 0418 4502 0005 1332');
    expect(cleanIban('ES91 2100 0418 4502 0005 1333')).toBeNull();
    expect(cleanIban('ES91 2100 0418 4502 0005 133')).toBeNull();
    expect(cleanIban('hola')).toBeNull();
    expect(cleanIban('GB82 WEST 1234 5698 7654 32')).toBe(
      'GB82WEST12345698765432',
    );
  });

  it('Bizum solo vale con un móvil', () => {
    expect(cleanBizum('+34 600111222')).toBe('600 111 222');
    expect(cleanBizum('0034600111222')).toBe('600 111 222');
    expect(cleanBizum('912345678')).toBeNull();
  });

  it('solo se ofrece lo que está completo', () => {
    expect(methodsOf(ACCOUNT)).toEqual(['TRANSFER']);
    const both = { ...ACCOUNT, acceptsBizum: true, bizumPhone: '600 111 222' };
    expect(methodsOf(both)).toEqual(['TRANSFER', 'BIZUM']);
    expect(methodsOf({ ...both, acceptsBizum: false, iban: null })).toEqual([]);
    expect(methodsOf({ ...both, accountHolder: null })).toEqual([]);
  });

  it('sin cuenta no se enseña una lista que pide dinero', () => {
    const none = { ...ACCOUNT, iban: null };
    expect(missingFor(none, [])).toBe('GIFTS');
    expect(missingFor(none, [{ kind: 'THING' }])).toBeNull();
    expect(missingFor(none, [{ kind: 'THING' }, { kind: 'MONEY' }])).toBe(
      'ACCOUNT',
    );
    expect(missingFor(ACCOUNT, [{ kind: 'MONEY' }])).toBeNull();
  });
});

describe('cada regalo', () => {
  it('cuenta lo que falta y cuándo está conseguido', () => {
    const trip = { kind: 'MONEY' as const, priceCents: 32000 };
    expect(progressOf(trip, [{ amountCents: 20000 }])).toEqual({
      raisedCents: 20000,
      remainingCents: 12000,
      taken: false,
    });
    expect(progressOf(trip, [{ amountCents: 32000 }]).taken).toBe(true);
    const open = { ...trip, priceCents: null };
    expect(progressOf(open, [{ amountCents: 5 }])).toMatchObject({
      remainingCents: null,
      taken: false,
    });
    const thing = { kind: 'THING' as const, priceCents: 4500 };
    expect(progressOf(thing, []).taken).toBe(false);
    expect(progressOf(thing, [{ amountCents: null }]).taken).toBe(true);
  });

  it('explica por qué no vale una cantidad', () => {
    const shows = { showProgress: true };
    expect(amountProblem(undefined, null, shows)).toBe('Elige una cantidad.');
    expect(amountProblem(50, null, shows)).toBe('Elige una cantidad.');
    expect(amountProblem(12000, 12000, shows)).toBeNull();
    expect(
      amountProblem(12001, 12000, { ...shows, open: 'Lo que queráis' }),
    ).toBe(
      'Para este regalo solo faltan 120\u00a0€. Lo que pase de ahí podéis ponerlo en «Lo que queráis».',
    );
    // Si los novios no lo enseñan, tampoco se cuenta aquí.
    expect(amountProblem(12001, 12000, { showProgress: false })).not.toContain(
      '120',
    );
    expect(amountProblem(2_000_001, null, shows)).toContain('20.000');
  });

  it('el enlace a la tienda tiene que ser una web', () => {
    expect(cleanShopUrl('tienda.es/taza')).toBe('https://tienda.es/taza');
    expect(cleanShopUrl('javascript:alert(1)')).toBeNull();
    expect(cleanShopUrl('una taza')).toBeNull();
  });

  it('escribe los euros como en España', () => {
    expect(euros(400000)).toBe('4.000\u00a0€');
    expect(euros(1250)).toBe('12,50\u00a0€');
  });
});
