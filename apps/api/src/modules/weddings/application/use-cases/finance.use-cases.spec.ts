/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/unbound-method -- dobles de prueba con jest.fn */
import type { FileViewTokenService } from '../../../storage/infrastructure/http/file-view-token.service';
import {
  budgetTotals,
  canSeeInvoice,
  commissionAmounts,
  effectivePaymentStatus,
  invoiceAmounts,
  nextInvoiceNumber,
} from '../../domain/services/finance';
import type { WeddingActor } from '../../domain/services/wedding-actor';
import type {
  BudgetItem,
  Payment,
  Quote,
  WeddingFinanceRepositoryPort,
} from '../ports/wedding-finance-repository.port';
import type { WeddingPlanningRepositoryPort } from '../ports/wedding-planning-repository.port';
import type {
  WeddingDetail,
  WeddingRepositoryPort,
} from '../ports/wedding-repository.port';
import { BudgetUseCases } from './budget.use-cases';

const planner: WeddingActor = {
  userId: 'admin',
  planner: { read: true, write: true },
  venues: [],
  coupleWeddingIds: [],
};
const couple: WeddingActor = {
  userId: 'novia',
  planner: { read: false, write: false },
  venues: [],
  coupleWeddingIds: ['w1'],
};
const manager: WeddingActor = {
  userId: 'gerente',
  planner: { read: false, write: false },
  venues: [{ venueId: 'v1', role: 'MANAGER' }],
  coupleWeddingIds: [],
};

describe('cálculos de dinero', () => {
  it('IVA y comisión redondeados al céntimo', () => {
    expect(invoiceAmounts(150_000)).toEqual({
      subtotalCents: 150_000,
      vatCents: 31_500,
      totalCents: 181_500,
    });
    // 8 % de 12.345,67 € = 987,65 €; IVA 207,41 €.
    expect(commissionAmounts(1_234_567, 800)).toEqual({
      subtotalCents: 98_765,
      vatCents: 20_741,
      totalCents: 119_506,
    });
  });

  it('numera las facturas por año', () => {
    expect(nextInvoiceNumber(2026, null)).toBe('2026-0001');
    expect(nextInvoiceNumber(2026, '2026-0041')).toBe('2026-0042');
    expect(nextInvoiceNumber(2027, '2026-0041')).toBe('2027-0001');
  });

  it('un pago pendiente con fecha pasada está vencido', () => {
    const today = new Date('2026-12-05T00:00:00Z');
    const past = new Date('2026-12-01T00:00:00Z');
    expect(
      effectivePaymentStatus({ status: 'PENDING', dueDate: past }, today),
    ).toBe('OVERDUE');
    expect(
      effectivePaymentStatus({ status: 'PAID', dueDate: past }, today),
    ).toBe('PAID');
    expect(
      effectivePaymentStatus({ status: 'PENDING', dueDate: null }, today),
    ).toBe('PENDING');
  });

  it('comprometido = aceptado o, si no hay, previsto', () => {
    const t = budgetTotals([
      { estimatedCents: 1000, acceptedAmountCents: 1200, paidCents: 600 },
      { estimatedCents: 500, acceptedAmountCents: null, paidCents: 0 },
    ]);
    expect(t).toEqual({
      estimatedCents: 1500,
      committedCents: 1700,
      acceptedCents: 1200,
      paidCents: 600,
    });
  });

  it('cada uno ve sus facturas', () => {
    const commission = {
      kind: 'VENUE_COMMISSION' as const,
      status: 'ISSUED' as const,
      weddingId: 'w1',
      venueId: 'v1',
    };
    const pack = {
      kind: 'COUPLE_PACK' as const,
      status: 'ISSUED' as const,
      weddingId: 'w1',
      venueId: null,
    };
    expect(canSeeInvoice(manager, commission)).toBe(true);
    expect(canSeeInvoice(manager, pack)).toBe(false);
    expect(canSeeInvoice(couple, pack)).toBe(true);
    expect(canSeeInvoice(couple, commission)).toBe(false);
    expect(canSeeInvoice(couple, { ...pack, status: 'DRAFT' })).toBe(false);
    expect(canSeeInvoice(planner, { ...pack, status: 'DRAFT' })).toBe(true);
  });
});

describe('BudgetUseCases', () => {
  const quote = (id: string, amountCents: number): Quote => ({
    id,
    budgetItemId: 'i1',
    supplier: { id: 's1', name: 'Estudio Luz Clara' },
    title: id,
    amountCents,
    includesVat: true,
    status: 'RECEIVED',
    highlights: [],
    validUntil: null,
    file: null,
    votes: [],
    vatBps: null,
    covers: [],
    byCouple: false,
    offerId: null,
    coupleChoice: false,
    pricing: null,
    details: null,
  });
  const item: BudgetItem = {
    id: 'i1',
    weddingId: 'w1',
    category: null,
    name: 'Fotografía',
    estimatedCents: 200_000,
    acceptedQuoteId: 'q2',
    votingOpen: true,
    sortOrder: 0,
    notes: null,
    isVenue: false,
    byCouple: false,
    quotes: [
      quote('q1', 180_000),
      {
        ...quote('q2', 220_000),
        votes: [{ userId: 'novia', name: 'Lucía', comment: null }],
      },
    ],
  };
  const payments: Payment[] = [
    {
      id: 'p1',
      weddingId: 'w1',
      budgetItemId: 'i1',
      quoteId: 'q2',
      concept: 'Señal',
      amountCents: 50_000,
      dueDate: null,
      paidAt: new Date(),
      status: 'PAID',
      payer: null,
      byCouple: false,
    },
    {
      id: 'p2',
      weddingId: 'w1',
      budgetItemId: 'i1',
      quoteId: 'q2',
      concept: 'Resto',
      amountCents: 170_000,
      dueDate: new Date('2020-01-01T00:00:00Z'),
      paidAt: null,
      status: 'PENDING',
      payer: null,
      byCouple: false,
    },
  ];

  function setup() {
    const finance = {
      listBudget: jest.fn(async () => [item]),
      listPayments: jest.fn(async () => payments),
      findQuote: jest.fn(async () => ({
        ...quote('q1', 180_000),
        weddingId: 'w1',
      })),
      findBudgetItem: jest.fn(async () => item),
      vote: jest.fn(async () => undefined),
      createQuote: jest.fn(async () => quote('nueva', 1)),
      deleteQuote: jest.fn(),
      deleteBudgetItem: jest.fn(),
      findPayment: jest.fn(async () => payments[1]),
      updatePayment: jest.fn(async (_id: string, d: Partial<Payment>) => ({
        ...payments[1],
        ...d,
      })),
    } as unknown as WeddingFinanceRepositoryPort;
    const weddings = {
      findById: jest.fn(
        async () =>
          ({
            id: 'w1',
            budgetTargetCents: 3_000_000,
          }) as unknown as WeddingDetail,
      ),
    } as unknown as WeddingRepositoryPort;
    return {
      uc: new BudgetUseCases(
        finance,
        weddings,
        {} as WeddingPlanningRepositoryPort,
        { issue: () => 'tok' } as unknown as FileViewTokenService,
      ),
      finance,
    };
  }

  it('calcula pagado, pendiente y vencido y marca el voto propio', async () => {
    const { uc } = setup();
    const b = await uc.budget(couple, 'w1');
    expect(b.canEdit).toBe(false);
    expect(b.totals).toMatchObject({
      committedCents: 220_000,
      paidCents: 50_000,
      pendingCents: 170_000,
      overdueCents: 170_000,
    });
    expect(b.items[0]).toMatchObject({
      paidCents: 50_000,
      canVote: true,
      myVoteQuoteId: 'q2',
    });
    expect(b.payments[1].status).toBe('OVERDUE');
  });

  it('la finca no ve el presupuesto', async () => {
    const { uc } = setup();
    await expect(uc.budget(manager, 'w1')).rejects.toThrow();
  });

  it('los novios votan si la votación está abierta', async () => {
    const { uc, finance } = setup();
    await uc.vote(couple, 'q1', ' Nos encanta ');
    expect(finance.vote).toHaveBeenCalledWith(
      'i1',
      'q1',
      'novia',
      'Nos encanta',
    );
    await expect(uc.vote(planner, 'q1', null)).rejects.toThrow('permiso');
  });

  it('los novios marcan un pago como hecho pero no cambian el importe', async () => {
    const { uc, finance } = setup();
    await uc.updatePayment(couple, 'p2', {
      status: 'PAID',
      payer: 'Padres de Lucía',
    });
    expect(finance.updatePayment).toHaveBeenCalledWith(
      'p2',
      expect.objectContaining({ status: 'PAID', payer: 'Padres de Lucía' }),
    );
    await expect(
      uc.updatePayment(couple, 'p2', { amountCents: 1 }),
    ).rejects.toThrow('permiso');
  });

  it('la pareja añade opciones, siempre con el IVA claro', async () => {
    const { uc, finance } = setup();
    await uc.createQuote(couple, 'i1', {
      title: 'DJ Nacho',
      amountCents: 50_000,
      includesVat: false,
    });
    expect(finance.createQuote).toHaveBeenCalledWith(
      'i1',
      expect.objectContaining({ vatBps: 2100, byCouple: true }),
    );
    await expect(
      uc.createQuote(couple, 'i1', {
        title: 'x',
        amountCents: 1,
        status: 'ACCEPTED',
      }),
    ).rejects.toThrow('permiso');
  });

  it('la pareja no cambia ni borra lo de la organización', async () => {
    const { uc } = setup();
    await expect(
      uc.updateQuote(couple, 'q1', { amountCents: 1 }),
    ).rejects.toThrow('permiso');
    await expect(uc.deleteQuote(couple, 'q1')).rejects.toThrow('permiso');
    await expect(uc.deleteItem(couple, 'i1')).rejects.toThrow('permiso');
    await expect(uc.deletePayment(couple, 'p1')).rejects.toThrow('permiso');
  });

  it('ni la pareja cambia el precio que mandó la finca', async () => {
    const { uc, finance } = setup();
    jest.mocked(finance.findQuote).mockResolvedValue({
      ...quote('q1', 180_000),
      weddingId: 'w1',
      byCouple: true,
      offerId: 'o1',
    });
    await expect(
      uc.updateQuote(couple, 'q1', { amountCents: 1 }),
    ).rejects.toThrow(/es de la finca/);
  });
});
