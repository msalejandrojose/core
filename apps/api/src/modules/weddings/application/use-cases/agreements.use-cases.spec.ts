/* eslint-disable @typescript-eslint/require-await */
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type { Agreement } from '../ports/wedding-agreement-repository.port';
import { AgreementsUseCases } from './agreements.use-cases';

const couple = { userId: 'lucia', coupleWeddingIds: ['w1'] } as WeddingActor;
const planner = { userId: 'org', coupleWeddingIds: [] as string[] };

const base = {
  id: 'a1',
  weddingId: 'w1',
  quoteId: null,
  name: 'DJ Nacho',
  phone: null,
  totalCents: 90000,
  token: 'tok',
  revision: 1,
  sentRevision: null,
  openedAt: null,
  confirmedRevision: null,
  confirmedAt: null,
  confirmedBy: null,
  supplierNote: null,
  items: [
    {
      id: 'i1',
      section: 'INCLUDED',
      text: 'Cinco horas',
      amountCents: null,
      dueDate: null,
      source: null,
      unclear: true,
      answer: null,
      answerNote: null,
    },
  ],
  events: [],
} as Agreement;

const sent = (over: Partial<Agreement> = {}): Agreement => ({
  ...base,
  sentRevision: 1,
  events: [
    {
      id: 'e',
      kind: 'SENT',
      revision: 1,
      who: 'Lucía',
      detail: null,
      createdAt: new Date(),
      snapshot: {
        totalCents: 90000,
        items: [
          {
            id: 'i1',
            section: 'INCLUDED',
            text: 'Cinco horas',
            amountCents: null,
            dueDate: null,
            source: null,
            unclear: true,
          },
        ],
      },
    },
  ],
  ...over,
});

function setup(
  a: Agreement,
  quotes: object[] = [],
  offer: object | null = null,
) {
  const repo = {
    find: jest.fn(async () => a),
    findByToken: jest.fn(async (t: string) => (t === 'tok' ? a : null)),
    list: jest.fn(async () => [a]),
    saveItem: jest.fn(async () => undefined),
    send: jest.fn(async () => true),
    answer: jest.fn(async () => true),
    findByQuote: jest.fn(async () => null),
    create: jest.fn(async () => 'a1'),
    markOpened: jest.fn(async () => undefined),
  };
  const notices = { agreementAnswered: jest.fn(async () => undefined) };
  const uc = new AgreementsUseCases(
    repo as never,
    {
      findById: async () => ({
        partnerAName: 'Lucía',
        partnerBName: 'Marcos',
        date: null,
      }),
    } as never,
    { find: async () => offer } as never,
    { budget: async () => ({ items: [{ quotes }] }) } as never,
    notices as never,
    {
      findUser: async () => ({ firstName: 'Lucía', lastName: null, email: '' }),
    } as never,
    { get: () => 'https://unaly.test/rsvp' } as never,
  );
  return { uc, repo, notices };
}
const answer = (over = {}) => ({
  revision: 1,
  name: 'Nacho',
  answers: [{ itemId: 'i1', answer: 'OK' as const }],
  ...over,
});
const item = {
  section: 'INCLUDED' as const,
  text: 'Seis horas',
  amountCents: null,
  dueDate: null,
  source: null,
  unclear: false,
};

describe('acuerdos con los proveedores', () => {
  it('solo los ve la pareja', async () => {
    const { uc } = setup(base);
    await expect(uc.list(planner as WeddingActor, 'w1')).rejects.toThrow();
    await expect(uc.get(planner as WeddingActor, 'a1')).rejects.toThrow(
      'ya no existe',
    );
    expect((await uc.get(couple, 'a1')).url).toBe(
      'https://unaly.test/acuerdo#tok',
    );
  });

  it('el enlace no enseña nada hasta que se manda', async () => {
    await expect(setup(base).uc.supplierView('tok')).rejects.toThrow('enlace');
    await expect(setup(sent()).uc.supplierView('otro')).rejects.toThrow();
    expect((await setup(sent()).uc.supplierView('tok')).items).toHaveLength(1);
  });

  it('con un sí a todo queda confirmado, con su nombre', async () => {
    const { uc, repo, notices } = setup(sent());
    await uc.supplierAnswer('tok', answer());
    expect(repo.answer).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({
        confirmed: expect.objectContaining({ by: 'Nacho' }) as unknown,
        event: expect.objectContaining({ kind: 'CONFIRMED' }) as unknown,
      }),
    );
    expect(notices.agreementAnswered).toHaveBeenCalledWith(
      expect.anything(),
      true,
      expect.anything(),
    );
  });

  it('si pide un cambio o comenta algo, no', async () => {
    const { uc, repo } = setup(sent());
    await uc.supplierAnswer('tok', answer({ note: 'Falta el viaje' }));
    expect(repo.answer).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({ confirmed: null }),
    );
  });

  it('no vale un sí a algo que ya ha cambiado, ni dos veces', async () => {
    const changed = setup(sent({ revision: 2 }));
    await expect(changed.uc.supplierAnswer('tok', answer())).rejects.toThrow(
      'ha cambiado',
    );
    const agreed = setup(sent({ confirmedRevision: 1 }));
    await expect(agreed.uc.supplierAnswer('tok', answer())).rejects.toThrow(
      'ya está confirmado',
    );
    expect(changed.repo.answer).not.toHaveBeenCalled();
  });

  it('mientras lo cambian, el proveedor ve lo último que le mandaron', async () => {
    const a = sent({
      revision: 2,
      confirmedRevision: 1,
      confirmedBy: 'Nacho',
      items: [{ ...base.items[0], text: 'Seis horas' }],
    });
    const v = await setup(a).uc.supplierView('tok');
    expect(v.state).toBe('CHANGED');
    expect(v.items[0].text).toBe('Cinco horas');
    expect(v.confirmedBy).toBeNull();
  });

  it('cambiar algo deja rastro solo si ya se había mandado', async () => {
    const draft = setup(base);
    await draft.uc.changeItem(couple, 'a1', 'i1', item);
    expect(draft.repo.saveItem).toHaveBeenCalledWith(
      'a1',
      'i1',
      expect.anything(),
      null,
    );
    const out = setup(sent());
    await out.uc.changeItem(couple, 'a1', 'i1', item);
    expect(out.repo.saveItem).toHaveBeenCalledWith('a1', 'i1', item, {
      who: 'Lucía',
      detail: 'De «Cinco horas» a «Seis horas»',
    });
  });

  it('de la finca trae sus líneas, sus plazos y sus condiciones', async () => {
    const q = {
      id: 'q1',
      offerId: 'o1',
      title: 'Presupuesto',
      supplier: null,
      amountCents: 1200000,
      includesVat: true,
      vatBps: null,
      highlights: [],
    };
    const { uc, repo } = setup(base, [q], {
      venue: { name: 'Finca El Olivar' },
      lines: [{ name: 'Jardín' }],
      paymentText: '30 % al reservar',
      cancellationText: null,
    });
    await uc.create(couple, 'w1', { quoteId: 'q1' });
    const [, data] = repo.create.mock.calls[0] as unknown as [
      string,
      { name: string; totalCents: number; items: { section: string }[] },
    ];
    expect(data).toMatchObject({
      name: 'Finca El Olivar',
      totalCents: 1200000,
    });
    expect(data.items.map((i) => i.section)).toEqual(['INCLUDED', 'DEADLINE']);
    await expect(uc.create(couple, 'w1', { quoteId: 'otra' })).rejects.toThrow(
      'ya no existe',
    );
  });

  it('mandarlo dos veces no cambia nada, y no manda lo que no tenían delante', async () => {
    const again = setup(sent());
    await again.uc.send(couple, 'a1', 1);
    expect(again.repo.send).not.toHaveBeenCalled();
    const old = setup(sent({ revision: 3 }));
    await expect(old.uc.send(couple, 'a1', 2)).rejects.toThrow('otro móvil');
  });
});
