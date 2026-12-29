import type { components } from '@core/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import { getAuthToken } from '@/store/auth.store';
import { formatEuros } from '../format';

type S = components['schemas'];
export type SupplierCategory = S['SupplierCategoryDto'];
export type Supplier = S['SupplierDto'];
export type SupplierInput = S['SupplierInputDto'];
export type SupplierDetail = S['SupplierDetailDto'];
export type Budget = S['BudgetDto'];
export type BudgetItem = S['BudgetItemDto'];
export type BudgetItemInput = S['UpdateBudgetItemDto'];
export type Quote = S['QuoteDto'];
export type QuoteInput = S['QuoteInputDto'];
export type QuoteStatus = Quote['status'];
export type Payment = S['PaymentDto'];
export type PaymentInput = S['PaymentInputDto'];
export type PaymentStatus = Payment['status'];
export type Pack = S['PackDto'];
export type PackInput = S['PackInputDto'];
export type Invoice = S['InvoiceDto'];
export type InvoiceKind = Invoice['kind'];
export type InvoiceStatus = Invoice['status'];

const fail = (fallback: string) => (error: unknown) =>
  toast.error(getApiErrorMessage(error, fallback));

/** Lanza el error de openapi-fetch o devuelve los datos. */
function unwrap<T>(res: { data?: T; error?: unknown }): T {
  if (res.error) throw res.error;
  return res.data as T;
}

// ── Proveedores ──────────────────────────────────────────────────────────

export function useSupplierCategories() {
  return useQuery({
    queryKey: ['wedding-suppliers', 'categories'],
    staleTime: 10 * 60_000,
    queryFn: async () =>
      unwrap(await apiClient.GET('/wedding-supplier-categories')),
  });
}

export function useSuppliers(query: { q?: string; categoryId?: string }) {
  return useQuery({
    queryKey: ['wedding-suppliers', 'list', query],
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/wedding-suppliers', {
          params: {
            query: {
              q: query.q || undefined,
              categoryId: query.categoryId || undefined,
            },
          },
        }),
      ),
  });
}

export function useSupplier(id: string | null) {
  return useQuery({
    queryKey: ['wedding-suppliers', 'detail', id],
    enabled: !!id,
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/wedding-suppliers/{supplierId}', {
          params: { path: { supplierId: id! } },
        }),
      ),
  });
}

export function useSaveSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: SupplierInput }) =>
      id
        ? unwrap(
            await apiClient.PATCH('/wedding-suppliers/{supplierId}', {
              params: { path: { supplierId: id } },
              body,
            }),
          )
        : unwrap(await apiClient.POST('/wedding-suppliers', { body })),
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['wedding-suppliers'] });
      toast.success('Proveedor guardado');
    },
    onError: fail('No se pudo guardar el proveedor'),
  });
}

// ── Presupuesto ──────────────────────────────────────────────────────────

const budgetKey = (weddingId: string) =>
  ['weddings', 'budget', weddingId] as const;

function useRefreshBudget(weddingId: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: budgetKey(weddingId) });
    void qc.invalidateQueries({ queryKey: ['wedding-suppliers'] });
  };
}

export function useBudget(weddingId: string) {
  return useQuery({
    queryKey: budgetKey(weddingId),
    queryFn: async () =>
      unwrap(
        await apiClient.GET('/weddings/{id}/budget', {
          params: { path: { id: weddingId } },
        }),
      ),
  });
}

export function useSaveBudgetItem(weddingId: string) {
  const refresh = useRefreshBudget(weddingId);
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: BudgetItemInput }) =>
      id
        ? unwrap(
            await apiClient.PATCH('/wedding-budget-items/{itemId}', {
              params: { path: { itemId: id } },
              body,
            }),
          )
        : unwrap(
            await apiClient.POST('/weddings/{id}/budget-items', {
              params: { path: { id: weddingId } },
              body: body as S['BudgetItemInputDto'],
            }),
          ),
    onSuccess: refresh,
    onError: fail('No se pudo guardar la partida'),
  });
}

export function useDeleteBudgetItem(weddingId: string) {
  const refresh = useRefreshBudget(weddingId);
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(
        await apiClient.DELETE('/wedding-budget-items/{itemId}', {
          params: { path: { itemId: id } },
        }),
      ),
    onSuccess() {
      refresh();
      toast.success('Partida borrada');
    },
    onError: fail('No se pudo borrar la partida'),
  });
}

export function useSaveQuote(weddingId: string) {
  const refresh = useRefreshBudget(weddingId);
  return useMutation({
    mutationFn: async ({
      id,
      itemId,
      body,
    }: {
      id?: string;
      itemId?: string;
      body: Partial<QuoteInput>;
    }) =>
      id
        ? unwrap(
            await apiClient.PATCH('/wedding-quotes/{quoteId}', {
              params: { path: { quoteId: id } },
              body,
            }),
          )
        : unwrap(
            await apiClient.POST('/wedding-budget-items/{itemId}/quotes', {
              params: { path: { itemId: itemId! } },
              body: body as QuoteInput,
            }),
          ),
    onSuccess: refresh,
    onError: fail('No se pudo guardar el presupuesto'),
  });
}

export function useDeleteQuote(weddingId: string) {
  const refresh = useRefreshBudget(weddingId);
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(
        await apiClient.DELETE('/wedding-quotes/{quoteId}', {
          params: { path: { quoteId: id } },
        }),
      ),
    onSuccess: refresh,
    onError: fail('No se pudo borrar el presupuesto'),
  });
}

export function useVote(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ quoteId, on }: { quoteId: string; on: boolean }) =>
      on
        ? unwrap(
            await apiClient.PUT('/wedding-quotes/{quoteId}/vote', {
              params: { path: { quoteId } },
              body: {},
            }),
          )
        : unwrap(
            await apiClient.DELETE('/wedding-quotes/{quoteId}/vote', {
              params: { path: { quoteId } },
            }),
          ),
    onSuccess(data) {
      qc.setQueryData(budgetKey(weddingId), data);
    },
    onError: fail('No se pudo votar'),
  });
}

export function useSavePayment(weddingId: string) {
  const refresh = useRefreshBudget(weddingId);
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id?: string;
      body: Partial<PaymentInput>;
    }) =>
      id
        ? unwrap(
            await apiClient.PATCH('/wedding-payments/{paymentId}', {
              params: { path: { paymentId: id } },
              body,
            }),
          )
        : unwrap(
            await apiClient.POST('/weddings/{id}/payments', {
              params: { path: { id: weddingId } },
              body: body as PaymentInput,
            }),
          ),
    onSuccess: refresh,
    onError: fail('No se pudo guardar el pago'),
  });
}

export function useDeletePayment(weddingId: string) {
  const refresh = useRefreshBudget(weddingId);
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(
        await apiClient.DELETE('/wedding-payments/{paymentId}', {
          params: { path: { paymentId: id } },
        }),
      ),
    onSuccess: refresh,
    onError: fail('No se pudo borrar el pago'),
  });
}

/** Sube un fichero con POST /files y devuelve su id. */
export async function uploadFile(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const token = getAuthToken();
  const res = await fetch(`${import.meta.env.VITE_API_URL}/v1/files`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  if (!res.ok) throw new Error('No se pudo subir el fichero');
  return ((await res.json()) as { id: string }).id;
}

/** Abre en otra pestaña la URL temporal que devuelve la API. */
export async function openViewUrl(fetchUrl: () => Promise<{ data?: unknown }>) {
  const win = window.open('', '_blank');
  const res = await fetchUrl();
  const url = (res.data as { url?: string } | undefined)?.url;
  if (!url) {
    win?.close();
    toast.error('No se pudo abrir el fichero');
    return;
  }
  if (win) win.location.href = `${import.meta.env.VITE_API_URL}/v1${url}`;
}

/** Abre el PDF de un presupuesto. */
export function openQuoteFile(quoteId: string) {
  return openViewUrl(() =>
    apiClient.GET('/wedding-quotes/{quoteId}/file-url', {
      params: { path: { quoteId } },
    }),
  );
}

/** Abre el adjunto de un mensaje. */
export function openMessageFile(threadId: string, messageId: string) {
  return openViewUrl(() =>
    apiClient.GET('/wedding-threads/{threadId}/messages/{messageId}/file-url', {
      params: { path: { threadId, messageId } },
    }),
  );
}

// ── Packs y facturas ─────────────────────────────────────────────────────

export function usePacks() {
  return useQuery({
    queryKey: ['wedding-packs'],
    queryFn: async () => unwrap(await apiClient.GET('/wedding-packs')),
  });
}

export function useSavePack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: PackInput }) =>
      id
        ? unwrap(
            await apiClient.PATCH('/wedding-packs/{packId}', {
              params: { path: { packId: id } },
              body,
            }),
          )
        : unwrap(await apiClient.POST('/wedding-packs', { body })),
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['wedding-packs'] });
      void qc.invalidateQueries({ queryKey: ['weddings', 'packs'] });
      toast.success('Pack guardado');
    },
    onError: fail('No se pudo guardar el pack'),
  });
}

export function useInvoices(query: {
  kind?: InvoiceKind;
  status?: InvoiceStatus;
  weddingId?: string;
}) {
  return useQuery({
    queryKey: ['wedding-invoices', query],
    queryFn: async () =>
      unwrap(await apiClient.GET('/wedding-invoices', { params: { query } })),
  });
}

function useInvoiceMutation<V>(
  fn: (v: V) => Promise<Invoice | null>,
  ok: string,
  ko: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['wedding-invoices'] });
      toast.success(ok);
    },
    onError: fail(ko),
  });
}

export function useCreatePackInvoice() {
  return useInvoiceMutation(
    async ({
      weddingId,
      body,
    }: {
      weddingId: string;
      body: S['PackInvoiceDto'];
    }) =>
      unwrap(
        await apiClient.POST('/weddings/{id}/invoices/pack', {
          params: { path: { id: weddingId } },
          body,
        }),
      ),
    'Borrador creado',
    'No se pudo crear la factura',
  );
}

export function useCreateCommissionInvoice() {
  return useInvoiceMutation(
    async ({
      weddingId,
      body,
    }: {
      weddingId: string;
      body: S['CommissionInvoiceDto'];
    }) =>
      unwrap(
        await apiClient.POST('/weddings/{id}/invoices/commission', {
          params: { path: { id: weddingId } },
          body,
        }),
      ),
    'Borrador creado',
    'No se pudo crear la factura',
  );
}

export function useUpdateInvoice() {
  return useInvoiceMutation(
    async ({ id, body }: { id: string; body: S['UpdateInvoiceDto'] }) =>
      unwrap(
        await apiClient.PATCH('/wedding-invoices/{invoiceId}', {
          params: { path: { invoiceId: id } },
          body,
        }),
      ),
    'Factura guardada',
    'No se pudo guardar la factura',
  );
}

export function useIssueInvoice() {
  return useInvoiceMutation(
    async (id: string) =>
      unwrap(
        await apiClient.POST('/wedding-invoices/{invoiceId}/issue', {
          params: { path: { invoiceId: id } },
        }),
      ),
    'Factura emitida',
    'No se pudo emitir',
  );
}

export function useMarkInvoicePaid() {
  return useInvoiceMutation(
    async ({ id, paid }: { id: string; paid: boolean }) =>
      unwrap(
        await apiClient.POST('/wedding-invoices/{invoiceId}/paid', {
          params: { path: { invoiceId: id } },
          body: { paid },
        }),
      ),
    'Factura actualizada',
    'No se pudo actualizar',
  );
}

export function useCancelInvoice() {
  return useInvoiceMutation(
    async (id: string) =>
      unwrap(
        await apiClient.POST('/wedding-invoices/{invoiceId}/cancel', {
          params: { path: { invoiceId: id } },
        }),
      ),
    'Hecho',
    'No se pudo anular',
  );
}

// ── Textos y formato ─────────────────────────────────────────────────────

export const QUOTE_STATUS: Record<
  QuoteStatus,
  { label: string; tone: 'neutral' | 'blue' | 'plum' | 'green' | 'amber' }
> = {
  REQUESTED: { label: 'Pedido', tone: 'neutral' },
  RECEIVED: { label: 'Recibido', tone: 'blue' },
  SHORTLISTED: { label: 'Finalista', tone: 'plum' },
  ACCEPTED: { label: 'Elegido', tone: 'green' },
  REJECTED: { label: 'Descartado', tone: 'neutral' },
};

export const PAYMENT_STATUS: Record<
  PaymentStatus,
  { label: string; tone: 'neutral' | 'green' | 'amber' | 'plum' }
> = {
  PENDING: { label: 'Pendiente', tone: 'amber' },
  PAID: { label: 'Pagado', tone: 'green' },
  OVERDUE: { label: 'Vencido', tone: 'plum' },
  CANCELLED: { label: 'Anulado', tone: 'neutral' },
};

export const INVOICE_STATUS: Record<
  InvoiceStatus,
  { label: string; tone: 'neutral' | 'green' | 'amber' | 'blue' }
> = {
  DRAFT: { label: 'Borrador', tone: 'neutral' },
  ISSUED: { label: 'Emitida', tone: 'amber' },
  PAID: { label: 'Cobrada', tone: 'green' },
  CANCELLED: { label: 'Anulada', tone: 'neutral' },
};

export const INVOICE_KIND: Record<InvoiceKind, string> = {
  COUPLE_PACK: 'Pack novios',
  VENUE_COMMISSION: 'Comisión finca',
};

const EUROS = /^\s*(\d{1,3}(\.\d{3})+(,\d{1,2})?|\d+([.,]\d{1,2})?)\s*€?\s*$/;

/** Para los campos de importe: el navegador avisa si no se entiende. */
export const eurosInput = {
  inputMode: 'decimal',
  pattern: EUROS.source.slice(1, -1),
  title: 'Escribe solo la cantidad. Por ejemplo: 35.000 o 1.250,50',
} as const;

/** "35.000", "1.234,50", "1234.50 €" → céntimos. Vacío o si no se entiende → null. */
export function parseEuros(s: string): number | null {
  const m = EUROS.exec(s);
  if (!m) return null;
  // Con miles, el punto separa miles; sin ellos, el punto o la coma es decimal.
  const t = m[2] ? m[1].replace(/\./g, '') : m[1];
  return Math.round(Number(t.replace(',', '.')) * 100);
}

export const centsToInput = (c: number | null | undefined) =>
  c == null
    ? ''
    : (c / 100).toLocaleString('es-ES', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });

/** El precio como lo dieron, cuando no llevaba el IVA. */
export const vatText = (
  q: Pick<Quote, 'amountCents' | 'includesVat' | 'vatBps'>,
) =>
  q.includesVat
    ? 'IVA incl.'
    : q.vatBps === 0
      ? 'Sin IVA'
      : `${formatEuros(q.amountCents)} + ${String((q.vatBps ?? 2100) / 100).replace('.', ',')} % de IVA`;
