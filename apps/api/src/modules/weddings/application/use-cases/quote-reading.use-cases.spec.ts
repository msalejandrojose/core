import type { WeddingActor } from '../../domain/services/wedding-actor';
import type { QuoteDetails } from '../../domain/services/quote-details';
import { QuoteReadingUseCases } from './quote-reading.use-cases';

const couple: WeddingActor = {
  userId: 'lucia',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: ['w'],
};
const planner: WeddingActor = {
  ...couple,
  planner: { read: true, write: true },
  coupleWeddingIds: [],
};
const answer = {
  provider: 'Foto Ribera',
  price: { euros: 1200, quote: '1.200 €', page: 1 },
};
const file = {
  id: 'f',
  ownerUserId: 'lucia',
  status: 'READY',
  mimeType: 'application/pdf',
  sizeBytes: 1000,
  originalName: 'ribera.pdf',
  deletedAt: null,
};
const details = {
  name: 'Foto Ribera',
  priceCents: 120_000,
  includesVat: true,
  hours: null,
  extras: [],
  terms: [],
  notes: [],
  wants: null,
} as unknown as QuoteDetails;

function setup(
  over: { file?: object; reading?: object; ready?: boolean } = {},
) {
  const reading = {
    id: 'r',
    item: { id: 'i', name: 'Foto', weddingId: 'w' },
    file: { ...file, storageKey: 'k' },
    userId: 'lucia',
    status: 'QUEUED',
    attempts: 1,
    problem: null,
    details: null,
    ...over.reading,
  };
  const readings = {
    list: jest.fn().mockResolvedValue([{ ...reading, status: 'READ' }]),
    find: jest.fn().mockResolvedValue(reading),
    create: jest.fn(),
    countSince: jest.fn().mockResolvedValue(0),
    next: jest.fn().mockResolvedValueOnce('r').mockResolvedValue(null),
    claim: jest.fn().mockResolvedValue(true),
    finish: jest.fn(),
    reset: jest.fn(),
    close: jest.fn().mockResolvedValue(true),
    purge: jest.fn().mockResolvedValue(['viejo']),
  };
  const finance = {
    findBudgetItem: jest
      .fn()
      .mockResolvedValue({ id: 'i', weddingId: 'w', quotes: [] }),
    findQuote: jest
      .fn()
      .mockResolvedValue({ id: 'q', weddingId: 'w', byCouple: true, details }),
    createQuote: jest.fn().mockResolvedValue({ id: 'q' }),
    updateQuote: jest.fn(),
  };
  const legal = { queueFile: jest.fn() };
  const agents = {
    isReady: () => Promise.resolve(over.ready ?? true),
    extract: jest.fn().mockResolvedValue(answer),
  };
  const notices = { quotesRead: jest.fn() };
  const uc = new QuoteReadingUseCases(
    readings,
    finance as never,
    legal as never,
    {
      findById: () => Promise.resolve({ ...file, ...over.file }),
    } as never,
    { get: () => Promise.resolve(Buffer.from('pdf')) } as never,
    agents as never,
    notices as never,
    { issue: () => 't' } as never,
  );
  return { uc, readings, finance, legal, agents, notices };
}

describe('leer presupuestos', () => {
  it('es solo de la pareja', async () => {
    const { uc } = setup();
    await expect(uc.list(planner, 'i')).rejects.toThrow(/ya no existe/);
    await expect(uc.save(planner, 'r', details)).rejects.toThrow();
    await expect(uc.change(planner, 'q', details)).rejects.toThrow();
  });

  it('solo su fichero, PDF o foto y que no pese demasiado', async () => {
    for (const [bad, why] of [
      [{ ownerUserId: 'otra' }, /No encontramos/],
      [{ mimeType: 'text/html' }, /Solo leemos/],
      [{ sizeBytes: 20_000_000 }, /15 MB/],
    ] as const) {
      const { uc, readings } = setup({ file: bad });
      await expect(uc.add(couple, 'i', ['f'])).rejects.toThrow(why);
      expect(readings.create).not.toHaveBeenCalled();
    }
  });

  it('sin clave no se puede, y se dice', async () => {
    const { uc } = setup({ ready: false });
    await expect(uc.add(couple, 'i', ['f'])).rejects.toThrow(/a mano/);
  });

  it('hay un tope al día', async () => {
    const t = setup();
    t.readings.countSince.mockResolvedValue(30);
    await expect(t.uc.add(couple, 'i', ['f'])).rejects.toThrow(/Mañana/);
  });

  it('lee, guarda lo leído y avisa si ya se han ido', async () => {
    const t = setup();
    await t.uc.tick();
    expect(t.readings.finish).toHaveBeenCalledWith(
      'r',
      expect.objectContaining({ status: 'READ' }),
    );
    expect(t.notices.quotesRead).toHaveBeenCalledTimes(1);
    expect(t.legal.queueFile).toHaveBeenCalledWith('viejo');
  });

  it('si lo están mirando, no avisa', async () => {
    const t = setup();
    await t.uc.list(couple, 'i');
    await t.uc.read(couple, 'r');
    expect(t.readings.finish).toHaveBeenCalled();
    expect(t.notices.quotesRead).not.toHaveBeenCalled();
  });

  it('si falla la IA lo intenta otra vez, y luego se rinde', async () => {
    const t = setup();
    t.agents.extract.mockRejectedValue(new Error('503'));
    await t.uc.read(couple, 'r');
    expect(t.readings.finish).toHaveBeenCalledWith('r', { status: 'QUEUED' });
    const last = setup({ reading: { attempts: 2 } });
    last.agents.extract.mockRejectedValue(new Error('503'));
    await last.uc.read(couple, 'r');
    expect(last.readings.finish).toHaveBeenCalledWith('r', {
      status: 'FAILED',
      problem: 'ERROR',
    });
  });

  it('se guarda una sola vez, con su fichero', async () => {
    const t = setup();
    await expect(t.uc.save(couple, 'r', details)).resolves.toEqual({
      quoteId: 'q',
    });
    expect(t.finance.createQuote).toHaveBeenCalledWith(
      'i',
      expect.objectContaining({
        amountCents: 120_000,
        fileId: 'f',
        byCouple: true,
        details,
      }),
    );
    t.readings.close.mockResolvedValue(false);
    await expect(t.uc.save(couple, 'r', details)).rejects.toThrow(/ya está/);
    expect(t.finance.createQuote).toHaveBeenCalledTimes(1);
  });
});
