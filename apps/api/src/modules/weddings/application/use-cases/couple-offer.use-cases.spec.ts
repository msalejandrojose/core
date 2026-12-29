import type { ConfigService } from '@nestjs/config';
import type { SendMailOptions } from '../../../mailer/application/ports/mailer.port';
import type {
  Offer,
  OfferCode,
  OfferSaveResult,
} from '../ports/wedding-offer-repository.port';
import { WeddingUserTypeConflictError } from '../../domain/errors/wedding.errors';
import { CoupleOfferUseCases } from './couple-offer.use-cases';

// pdfkit trae módulos ESM que jest no carga; el PDF se mira en la app.
jest.mock('../../infrastructure/pdf/offer-pdf', () => ({
  renderOfferPdf: () => Promise.resolve(Buffer.from('%PDF')),
}));

const NOW = new Date('2027-01-05T10:00:00Z');
const later = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
const META = { ip: '10.0.0.1', userAgent: 'prueba' };
const SIGNER = {
  revision: 2,
  name: 'Berta Soler Vidal',
  idNumber: '12345678z',
  email: 'Berta@ejemplo.com',
};

const offerOf = (over: Partial<Offer> = {}): Offer => ({
  id: 'o1',
  venueId: 'v1',
  venue: {
    id: 'v1',
    name: 'Finca El Olivar',
    legalName: 'El Olivar SL',
    taxId: 'B12345678',
    address: null,
    city: null,
    phone: null,
    email: null,
  },
  status: 'SENT',
  token: 't',
  contactEmail: null,
  revision: 2,
  coupleNames: 'Berta y Gael',
  date: '2027-06-26',
  guests: 100,
  lines: [
    {
      kind: 'SPACE',
      refId: 's1',
      name: 'Jardín',
      unitCents: 250000,
      perGuest: false,
      quantity: 1,
      totalCents: 250000,
      detail: null,
    },
  ],
  discountCents: 0,
  totalCents: 250000,
  validUntil: '2027-01-20',
  asksSignature: true,
  holdsDate: false,
  depositCents: 100000,
  cancellationText: 'Hasta tres meses antes.',
  paymentText: 'Por transferencia.',
  sentAt: NOW,
  viewedAt: null,
  interestedAt: null,
  acceptedAt: null,
  declinedAt: null,
  signature: null,
  signedFile: null,
  signedHash: null,
  depositPaidAt: null,
  toldAt: null,
  cancelledAt: null,
  weddingId: null,
  createdAt: NOW,
  updatedAt: NOW,
  events: [],
  ...over,
});

function setup(over: Partial<Offer> = {}, result: OfferSaveResult = 'OK') {
  let offer = offerOf(over);
  let code: OfferCode | null = null;
  const mails: SendMailOptions[] = [];
  const offers = {
    findByToken: jest.fn(() => Promise.resolve(offer)),
    find: jest.fn(() => Promise.resolve(offer)),
    dateStatus: jest.fn(() => Promise.resolve('FREE')),
    markFirst: jest.fn(() => Promise.resolve(true)),
    managers: jest.fn(() => Promise.resolve(['m1'])),
    code: jest.fn(() => Promise.resolve(code)),
    saveCode: jest.fn((_: string, c: OfferCode) => {
      code = c;
      return Promise.resolve();
    }),
    useAttempt: jest.fn((_: string, max: number) => {
      if (!code || code.attempts >= max) return Promise.resolve(false);
      code.attempts++;
      return Promise.resolve(true);
    }),
    sign: jest.fn((_: unknown, s: Offer['signature'] & object) => {
      if (result === 'OK') offer = { ...offer, status: 'SIGNED', signature: s };
      return Promise.resolve(result);
    }),
  };
  const notices = { offer: jest.fn(() => Promise.resolve()) };
  const files = { execute: jest.fn(() => Promise.resolve({ id: 'f1' })) };
  const legal = { queueFile: jest.fn(() => Promise.resolve()) };
  const actors = {
    findOrCreateUser: jest.fn(() =>
      Promise.resolve({ id: 'u1', isDeactivated: () => false }),
    ),
  };
  const magicLink = { send: jest.fn(() => Promise.resolve('url')) };
  const uc = new CoupleOfferUseCases(
    offers as never,
    { pdfOf: jest.fn() } as never,
    notices as never,
    {
      send: (m: SendMailOptions) => {
        mails.push(m);
        return Promise.resolve();
      },
    },
    files as never,
    legal as never,
    {
      get: () => 'https://unaly.test',
      getOrThrow: () => 'secreto',
    } as unknown as ConfigService,
    actors as never,
    magicLink as never,
  );
  const lastCode = () => /\d{6}/.exec(mails.at(-1)!.subject)![0];
  return {
    uc,
    offers,
    notices,
    files,
    legal,
    mails,
    lastCode,
    actors,
    magicLink,
  };
}

describe('guardarlo en su cuenta', () => {
  it('manda un enlace que lleva al presupuesto, sin guardar nada aún', async () => {
    const t = setup();
    await t.uc.account('t', { email: ' Berta@Ejemplo.com ' });
    expect(t.actors.findOrCreateUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'berta@ejemplo.com', userType: 'APP' }),
    );
    expect(t.magicLink.send).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'u1' }),
      expect.anything(),
      expect.any(Number),
      { presupuesto: 't' },
    );
  });

  it('con un correo de trabajo pide otro y no dice nada en pantalla', async () => {
    const t = setup();
    t.actors.findOrCreateUser.mockRejectedValue(
      new WeddingUserTypeConflictError('jefa@finca.es'),
    );
    await t.uc.account('t', { email: 'jefa@finca.es' });
    expect(t.magicLink.send).not.toHaveBeenCalled();
    expect(t.mails).toHaveLength(1);
  });

  it('si ya han contestado, «Nos interesa» no lo cambia', () =>
    expect(setup({ acceptedAt: NOW }).uc.interested('t', NOW)).rejects.toThrow(
      /Ya le habéis contestado/,
    ));
});

describe('la pareja y su presupuesto', () => {
  it('firma con el código, guarda la prueba y manda la copia', async () => {
    const t = setup();
    await t.uc.sendCode('t', SIGNER, NOW);
    const view = await t.uc.sign(
      't',
      { revision: 2, code: t.lastCode() },
      META,
      later(60),
    );
    expect(view.state).toBe('SIGNED');
    expect(t.offers.sign.mock.calls[0][1]).toMatchObject({
      idNumber: '12345678Z',
      email: 'berta@ejemplo.com',
      ip: '10.0.0.1',
      fileId: 'f1',
      hash: expect.stringMatching(/^[0-9a-f]{64}$/) as string,
    });
    expect(t.mails.at(-1)!.attachments).toHaveLength(1);
    expect(t.notices.offer).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'o1' }),
      'SIGNED',
      ['m1'],
      later(60),
    );
  });

  it('no firma si la fecha se ocupa a la vez, y tira el PDF', async () => {
    const t = setup({}, 'DATE_TAKEN');
    await t.uc.sendCode('t', SIGNER, NOW);
    await expect(
      t.uc.sign('t', { revision: 2, code: t.lastCode() }, META, later(60)),
    ).rejects.toThrow(/acaba de ocuparse/);
    expect(t.legal.queueFile).toHaveBeenCalledWith('f1');
    expect(t.mails).toHaveLength(1);
  });

  it('a los cinco intentos ya no vale ni el código bueno', async () => {
    const t = setup();
    await t.uc.sendCode('t', SIGNER, NOW);
    const good = t.lastCode();
    const bad = good === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++)
      await expect(
        t.uc.sign('t', { revision: 2, code: bad }, META, later(60)),
      ).rejects.toThrow(/no es/);
    await expect(
      t.uc.sign('t', { revision: 2, code: good }, META, later(60)),
    ).rejects.toThrow(/Demasiados/);
    expect(t.offers.sign).not.toHaveBeenCalled();
  });

  it('el código caduca y no se puede pedir otro enseguida', async () => {
    const t = setup();
    await t.uc.sendCode('t', SIGNER, NOW);
    await expect(t.uc.sendCode('t', SIGNER, later(10))).rejects.toThrow(
      /Espera 35 segundos/,
    );
    await expect(
      t.uc.sign('t', { revision: 2, code: t.lastCode() }, META, later(901)),
    ).rejects.toThrow(/caducado/);
  });

  it('no se firma lo que no pide firma, ha cambiado o ha caducado', async () => {
    const ask = (over: Partial<Offer>) =>
      setup(over).uc.sendCode('t', SIGNER, NOW);
    await expect(ask({ asksSignature: false })).rejects.toThrow(/firmar/);
    await expect(ask({ revision: 3 })).rejects.toThrow(/ha cambiado/);
    await expect(ask({ validUntil: '2027-01-04' })).rejects.toThrow(/caducado/);
  });

  it('un borrador solo se abre para ver cómo queda', async () => {
    const t = setup({ status: 'DRAFT' });
    await expect(t.uc.view('t', false, NOW)).rejects.toThrow();
    expect((await t.uc.view('t', true, NOW)).preview).toBe(true);
    expect(t.offers.markFirst).not.toHaveBeenCalled();
  });

  it('la copia firmada se baja solo un rato después de firmar', async () => {
    const signature = {
      at: NOW,
      name: 'B',
      idNumber: '12345678Z',
      email: 'b@e.com',
      ip: null,
      userAgent: null,
    };
    const t = setup({ status: 'SIGNED', signature });
    await expect(t.uc.pdf('t', false, later(3601))).rejects.toThrow(/correo/);
    await expect(t.uc.pdf('t', false, later(60))).resolves.toBeUndefined();
  });
});
