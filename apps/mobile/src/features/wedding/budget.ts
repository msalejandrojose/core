import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { useLoad } from './use-load';

export type Budget = components['schemas']['BudgetDto'];
export type BudgetItem = components['schemas']['BudgetItemDto'];
export type Quote = components['schemas']['QuoteDto'];
export type Payment = components['schemas']['PaymentDto'];

export function useBudget(weddingId: string | undefined) {
  return useLoad<Budget>(weddingId, () =>
    apiClient.GET('/weddings/{id}/budget', {
      params: { path: { id: weddingId! } },
    }),
  );
}

/** Partidas en las que se os pide votar y aún no habéis votado. */
export function pendingVotes(b: Budget | null): BudgetItem[] {
  return (
    b?.items.filter((i) => i.votingOpen && i.canVote && !i.myVoteQuoteId) ?? []
  );
}

export const PAYMENT_LABEL: Record<
  Payment['status'],
  { label: string; tone: 'green' | 'amber' | 'plum' | 'neutral' }
> = {
  PAID: { label: 'Pagado', tone: 'green' },
  PENDING: { label: 'Pendiente', tone: 'amber' },
  OVERDUE: { label: 'Vencido', tone: 'plum' },
  CANCELLED: { label: 'Anulado', tone: 'neutral' },
};
