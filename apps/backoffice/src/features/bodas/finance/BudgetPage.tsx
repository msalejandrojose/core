import {
  Check,
  ChevronDown,
  FileText,
  Heart,
  Pencil,
  Plus,
  Trash2,
  Vote,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { WeddingDetail } from '../api';
import { selectClass } from '../catering/dialogs';
import { EmptyState, fieldClass, Panel, Pill, Stat } from '../components/kit';
import { formatDay, formatEuros } from '../format';
import { WeddingShell } from '../guests/WeddingShell';
import { Field } from '../pages/NewWeddingPage';
import {
  centsToInput,
  openQuoteFile,
  eurosInput,
  parseEuros,
  PAYMENT_STATUS,
  QUOTE_STATUS,
  uploadFile,
  useBudget,
  useDeleteBudgetItem,
  useDeletePayment,
  useDeleteQuote,
  useSaveBudgetItem,
  useSavePayment,
  useSaveQuote,
  useSupplierCategories,
  useSuppliers,
  useVote,
  vatText,
  type Budget,
  type BudgetItem,
  type Payment,
  type Quote,
  type QuoteStatus,
} from './api';

export function BudgetPage() {
  return (
    <WeddingShell section="Presupuesto">
      {(w) => <BudgetView w={w} />}
    </WeddingShell>
  );
}

function BudgetView({ w }: { w: WeddingDetail }) {
  const { data, isLoading } = useBudget(w.id);
  const [itemDialog, setItemDialog] = useState<BudgetItem | null | undefined>(
    undefined,
  );
  const [quoteDialog, setQuoteDialog] = useState<{
    item: BudgetItem;
    quote: Quote | null;
  } | null>(null);
  const [payDialog, setPayDialog] = useState<Payment | null | undefined>(
    undefined,
  );

  if (isLoading || !data)
    return <Skeleton className="h-96 w-full rounded-[18px]" />;
  const t = data.totals;
  const hidden = !data.canSeePayments;
  const over = data.targetCents != null && t.committedCents > data.targetCents;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Objetivo"
          value={formatEuros(data.targetCents)}
          hint={`Previsto en partidas ${formatEuros(t.estimatedCents)}`}
        />
        <Stat
          label="Comprometido"
          value={
            <span className={cn(over && 'text-destructive')}>
              {formatEuros(t.committedCents)}
            </span>
          }
          hint={`Elegido ${formatEuros(t.acceptedCents)}; el resto, lo previsto`}
        />
        <Stat
          label="Pagado"
          value={hidden ? '—' : formatEuros(t.paidCents)}
          hint={hidden ? 'Tu rol no permite ver los pagos' : undefined}
        />
        <Stat
          label="Pendiente de pago"
          value={hidden ? '—' : formatEuros(t.pendingCents)}
          hint={
            hidden ? undefined : t.overdueCents ? (
              <span className="text-destructive">
                {formatEuros(t.overdueCents)} vencido
              </span>
            ) : (
              'Nada vencido'
            )
          }
        />
      </div>

      <Panel
        padded={false}
        title="Partidas"
        action={
          data.canEdit && (
            <Button size="sm" onClick={() => setItemDialog(null)}>
              <Plus /> Partida
            </Button>
          )
        }
      >
        {data.items.length === 0 ? (
          <EmptyState title="Sin partidas">
            Añade las partidas (finca, catering, fotografía…) con lo previsto y
            luego los presupuestos de proveedores para compararlos.
          </EmptyState>
        ) : (
          <ul className="pb-2">
            {data.items.map((i) => (
              <ItemRow
                key={i.id}
                w={w}
                data={data}
                item={i}
                onEdit={() => setItemDialog(i)}
                onQuote={(quote) => setQuoteDialog({ item: i, quote })}
              />
            ))}
          </ul>
        )}
      </Panel>

      {!hidden && (
        <Payments w={w} data={data} onEdit={(p) => setPayDialog(p)} />
      )}

      {itemDialog !== undefined && (
        <ItemDialog
          w={w}
          item={itemDialog}
          onClose={() => setItemDialog(undefined)}
        />
      )}
      {quoteDialog && (
        <QuoteDialog
          w={w}
          item={quoteDialog.item}
          quote={quoteDialog.quote}
          onClose={() => setQuoteDialog(null)}
        />
      )}
      {payDialog !== undefined && (
        <PaymentDialog
          w={w}
          data={data}
          payment={payDialog}
          onClose={() => setPayDialog(undefined)}
        />
      )}
    </>
  );
}

function ItemRow({
  w,
  data,
  item,
  onEdit,
  onQuote,
}: {
  w: WeddingDetail;
  data: Budget;
  item: BudgetItem;
  onEdit: () => void;
  onQuote: (q: Quote | null) => void;
}) {
  const [open, setOpen] = useState(
    item.votingOpen || (!item.acceptedQuoteId && item.quotes.length > 0),
  );
  const save = useSaveBudgetItem(w.id);
  const remove = useDeleteBudgetItem(w.id);
  const chosen = item.quotes.find((q) => q.id === item.acceptedQuoteId);
  return (
    <li className="dark:border-border border-t border-[#F1EEEA]">
      <div className="flex flex-wrap items-center gap-3 px-6 py-3">
        <button
          type="button"
          className="flex flex-1 items-center gap-2 text-left"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown
            className={cn('size-4 transition-transform', !open && '-rotate-90')}
          />
          <span className="flex flex-col">
            <span className="font-semibold">{item.name}</span>
            <span className="text-muted-foreground text-xs">
              {[
                item.category?.name,
                `${item.quotes.length} presupuestos`,
                chosen?.supplier?.name,
                item.byCouple && 'añadida por los novios',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
        </button>
        {item.votingOpen && <Pill tone="plum">Votación abierta</Pill>}
        <div className="w-28 text-right text-sm">
          <div className="text-muted-foreground text-xs">Previsto</div>
          {formatEuros(item.estimatedCents)}
        </div>
        <div className="w-28 text-right text-sm">
          <div className="text-muted-foreground text-xs">Elegido</div>
          <span className="font-semibold">
            {formatEuros(item.acceptedAmountCents)}
          </span>
        </div>
        <div className="w-28 text-right text-sm">
          <div className="text-muted-foreground text-xs">Pagado</div>
          {data.canSeePayments ? formatEuros(item.paidCents) : '—'}
        </div>
        {data.canEdit && (
          <span className="flex">
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Editar ${item.name}`}
              onClick={onEdit}
            >
              <Pencil />
            </Button>
            <ConfirmDialog
              trigger={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Borrar ${item.name}`}
                >
                  <Trash2 />
                </Button>
              }
              title={`¿Borrar ${item.name}?`}
              description="Se borran también sus presupuestos. Los pagos se quedan sin partida."
              destructiveLabel="Borrar"
              isPending={remove.isPending}
              onConfirm={() => remove.mutate(item.id)}
            />
          </span>
        )}
      </div>
      {open && (
        <div className="bg-secondary/40 flex flex-col gap-3 px-6 py-4">
          {data.canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => onQuote(null)}>
                <Plus /> Presupuesto
              </Button>
              {!item.acceptedQuoteId && item.quotes.length > 1 && (
                <Button
                  size="sm"
                  variant={item.votingOpen ? 'secondary' : 'outline'}
                  disabled={save.isPending}
                  onClick={() =>
                    save.mutate({
                      id: item.id,
                      body: { votingOpen: !item.votingOpen },
                    })
                  }
                >
                  <Vote />{' '}
                  {item.votingOpen ? 'Cerrar votación' : 'Que voten los novios'}
                </Button>
              )}
              {item.acceptedQuoteId && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={save.isPending}
                  onClick={() =>
                    save.mutate({
                      id: item.id,
                      body: { acceptedQuoteId: null },
                    })
                  }
                >
                  Deshacer elección
                </Button>
              )}
            </div>
          )}
          {item.quotes.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Sin presupuestos todavía.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {item.quotes.map((q) => (
                <QuoteCard
                  key={q.id}
                  w={w}
                  item={item}
                  quote={q}
                  canEdit={data.canEdit}
                  cheapest={
                    Math.min(...item.quotes.map((x) => x.totalCents)) ===
                      q.totalCents && item.quotes.length > 1
                  }
                  onEdit={() => onQuote(q)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function QuoteCard({
  w,
  item,
  quote: q,
  canEdit,
  cheapest,
  onEdit,
}: {
  w: WeddingDetail;
  item: BudgetItem;
  quote: Quote;
  canEdit: boolean;
  cheapest: boolean;
  onEdit: () => void;
}) {
  const save = useSaveQuote(w.id);
  const remove = useDeleteQuote(w.id);
  const vote = useVote(w.id);
  const chosen = item.acceptedQuoteId === q.id;
  const mine = item.myVoteQuoteId === q.id;
  return (
    <article
      className={cn(
        'bg-card flex flex-col gap-2 rounded-xl border p-4',
        chosen && 'border-success ring-success/30 ring-2',
        q.status === 'REJECTED' && 'opacity-60',
      )}
    >
      <div className="flex items-start gap-2">
        <div className="flex flex-1 flex-col">
          <span className="font-bold">{q.supplier?.name ?? q.title}</span>
          {q.supplier && (
            <span className="text-muted-foreground text-xs">{q.title}</span>
          )}
        </div>
        <Pill tone={QUOTE_STATUS[q.status].tone}>
          {QUOTE_STATUS[q.status].label}
        </Pill>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-extrabold">
          {formatEuros(q.totalCents)}
        </span>
        <span className="text-muted-foreground text-xs">{vatText(q)}</span>
        {cheapest && <Pill tone="green">Más barato</Pill>}
      </div>
      {(q.coupleChoice || q.byCouple) && (
        <div className="flex flex-wrap gap-1.5">
          {q.coupleChoice && <Pill tone="plum">La que quieren los novios</Pill>}
          {q.byCouple && (
            <Pill tone="neutral">
              {q.fromVenue ? 'Se lo mandó la finca' : 'Añadida por los novios'}
            </Pill>
          )}
        </div>
      )}
      {q.highlights.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
          {q.highlights.map((h, i) => (
            <div key={i} className="contents">
              <dt className="text-muted-foreground">{h.label}</dt>
              <dd className="font-semibold">{h.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {q.validUntil && (
        <span className="text-muted-foreground text-xs">
          Válido hasta {formatDay(q.validUntil)}
        </span>
      )}
      {q.votes.length > 0 && (
        <div className="text-primary flex flex-col gap-0.5 text-xs font-semibold">
          {q.votes.map((v) => (
            <span key={v.userId} className="flex items-center gap-1">
              <Heart className="size-3" fill="currentColor" /> {v.name}
              {v.comment && (
                <span className="text-body font-normal">: “{v.comment}”</span>
              )}
            </span>
          ))}
        </div>
      )}
      <div className="mt-auto flex flex-wrap gap-1 pt-1">
        {q.file && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void openQuoteFile(q.id)}
          >
            <FileText /> PDF
          </Button>
        )}
        {item.canVote && (
          <Button
            size="sm"
            variant={mine ? 'secondary' : 'outline'}
            disabled={vote.isPending}
            onClick={() => vote.mutate({ quoteId: q.id, on: !mine })}
          >
            <Heart /> {mine ? 'Tu voto' : 'Votar'}
          </Button>
        )}
        {canEdit && !chosen && q.status !== 'REJECTED' && (
          <Button
            size="sm"
            disabled={save.isPending}
            onClick={() =>
              save.mutate({ id: q.id, body: { status: 'ACCEPTED' } })
            }
          >
            <Check /> Elegir
          </Button>
        )}
        {canEdit && !q.fromVenue && (
          <>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Editar presupuesto"
              onClick={onEdit}
            >
              <Pencil />
            </Button>
            <ConfirmDialog
              trigger={
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Borrar presupuesto"
                >
                  <Trash2 />
                </Button>
              }
              title="¿Borrar este presupuesto?"
              destructiveLabel="Borrar"
              isPending={remove.isPending}
              onConfirm={() => remove.mutate(q.id)}
            />
          </>
        )}
      </div>
    </article>
  );
}

function Payments({
  w,
  data,
  onEdit,
}: {
  w: WeddingDetail;
  data: Budget;
  onEdit: (p: Payment | null) => void;
}) {
  const save = useSavePayment(w.id);
  const remove = useDeletePayment(w.id);
  const items = new Map(data.items.map((i) => [i.id, i]));
  return (
    <Panel
      padded={false}
      title="Pagos"
      action={
        data.canEdit && (
          <Button size="sm" variant="outline" onClick={() => onEdit(null)}>
            <Plus /> Pago
          </Button>
        )
      }
    >
      {data.payments.length === 0 ? (
        <EmptyState title="Sin pagos">
          Apunta la señal y los plazos de cada proveedor para no perder ninguna
          fecha.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto pb-2">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground text-left text-xs">
              <tr>
                <th className="px-6 py-2 font-semibold">Concepto</th>
                <th className="px-3 py-2 font-semibold">Partida</th>
                <th className="px-3 py-2 font-semibold">Vence</th>
                <th className="px-3 py-2 text-right font-semibold">Importe</th>
                <th className="px-3 py-2 font-semibold">Estado</th>
                <th className="px-6 py-2" />
              </tr>
            </thead>
            <tbody>
              {data.payments.map((p) => {
                const st = PAYMENT_STATUS[p.status];
                const paid = p.status === 'PAID';
                return (
                  <tr
                    key={p.id}
                    className="dark:border-border border-t border-[#F1EEEA]"
                  >
                    <td className="px-6 py-2.5">
                      <div className="font-semibold">{p.concept}</div>
                      {p.payer && (
                        <div className="text-muted-foreground text-xs">
                          Paga: {p.payer}
                        </div>
                      )}
                      {p.byCouple && (
                        <div className="text-muted-foreground text-xs">
                          Apuntado por los novios
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {p.budgetItemId ? items.get(p.budgetItemId)?.name : '—'}
                    </td>
                    <td className="px-3 py-2.5">{formatDay(p.dueDate)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      {formatEuros(p.amountCents)}
                    </td>
                    <td className="px-3 py-2.5">
                      <Pill tone={st.tone}>{st.label}</Pill>
                    </td>
                    <td className="px-6 py-2.5">
                      <span className="flex justify-end">
                        {data.canMarkPayments && p.status !== 'CANCELLED' && (
                          <Button
                            size="sm"
                            variant={paid ? 'ghost' : 'outline'}
                            disabled={save.isPending}
                            onClick={() =>
                              save.mutate({
                                id: p.id,
                                body: { status: paid ? 'PENDING' : 'PAID' },
                              })
                            }
                          >
                            {paid ? <X /> : <Check />}{' '}
                            {paid ? 'Desmarcar' : 'Pagado'}
                          </Button>
                        )}
                        {data.canEdit && (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label="Editar pago"
                              onClick={() => onEdit(p)}
                            >
                              <Pencil />
                            </Button>
                            {data.canDeletePayments && (
                              <ConfirmDialog
                                trigger={
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    aria-label="Borrar pago"
                                  >
                                    <Trash2 />
                                  </Button>
                                }
                                title="¿Borrar este pago?"
                                description={p.concept}
                                destructiveLabel="Borrar"
                                isPending={remove.isPending}
                                onConfirm={() => remove.mutate(p.id)}
                              />
                            )}
                          </>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

// ── Diálogos ─────────────────────────────────────────────────────────────

function Footer({
  pending,
  disabled,
  onClose,
}: {
  pending: boolean;
  disabled?: boolean;
  onClose: () => void;
}) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onClose}>
        Cancelar
      </Button>
      <Button type="submit" disabled={pending || disabled}>
        {pending ? 'Guardando…' : 'Guardar'}
      </Button>
    </DialogFooter>
  );
}

function ItemDialog({
  w,
  item,
  onClose,
}: {
  w: WeddingDetail;
  item: BudgetItem | null;
  onClose: () => void;
}) {
  const save = useSaveBudgetItem(w.id);
  const { data: categories = [] } = useSupplierCategories();
  const [f, setF] = useState({
    name: item?.name ?? '',
    categoryId: item?.category?.id ?? '',
    estimated: centsToInput(item?.estimatedCents),
    notes: item?.notes ?? '',
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(
      {
        id: item?.id,
        body: {
          name: f.name.trim(),
          categoryId: f.categoryId || null,
          estimatedCents: parseEuros(f.estimated) ?? 0,
          notes: f.notes.trim() || null,
        },
      },
      { onSuccess: onClose },
    );
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              {item ? 'Editar partida' : 'Nueva partida'}
            </DialogTitle>
            <DialogDescription>
              La categoría sirve para proponer proveedores al añadir
              presupuestos.
            </DialogDescription>
          </DialogHeader>
          <Field label="Nombre">
            <Input
              required
              autoFocus
              className={fieldClass}
              value={f.name}
              placeholder="Fotografía y vídeo"
              onChange={(e) => setF({ ...f, name: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Categoría">
              <select
                className={selectClass}
                value={f.categoryId}
                onChange={(e) => {
                  const c = categories.find((x) => x.id === e.target.value);
                  setF({
                    ...f,
                    categoryId: e.target.value,
                    name: f.name || c?.name || '',
                  });
                }}
              >
                <option value="">Sin categoría</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Previsto (€)">
              <Input
                className={fieldClass}
                {...eurosInput}
                value={f.estimated}
                onChange={(e) => setF({ ...f, estimated: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Notas">
            <Textarea
              rows={2}
              value={f.notes}
              onChange={(e) => setF({ ...f, notes: e.target.value })}
            />
          </Field>
          <Footer
            pending={save.isPending}
            disabled={!f.name.trim()}
            onClose={onClose}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function QuoteDialog({
  w,
  item,
  quote,
  onClose,
}: {
  w: WeddingDetail;
  item: BudgetItem;
  quote: Quote | null;
  onClose: () => void;
}) {
  const save = useSaveQuote(w.id);
  const { data: suppliers = [] } = useSuppliers({
    categoryId: item.category?.id,
  });
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [f, setF] = useState({
    supplierId: quote?.supplier?.id ?? '',
    title: quote?.title ?? '',
    amount: centsToInput(quote?.amountCents),
    vat:
      quote && !quote.includesVat ? String((quote.vatBps ?? 2100) / 100) : '',
    status: (quote?.status ?? 'RECEIVED') as QuoteStatus,
    validUntil: quote?.validUntil ?? '',
    highlights: quote?.highlights.length
      ? quote.highlights
      : [{ label: '', value: '' }],
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    let fileId: string | undefined;
    if (file) {
      setUploading(true);
      try {
        fileId = await uploadFile(file);
      } finally {
        setUploading(false);
      }
    }
    const supplier = suppliers.find((s) => s.id === f.supplierId);
    save.mutate(
      {
        id: quote?.id,
        itemId: item.id,
        body: {
          supplierId: f.supplierId || null,
          title: f.title.trim() || supplier?.name || item.name,
          amountCents: parseEuros(f.amount) ?? 0,
          includesVat: !f.vat,
          vatBps: f.vat ? Math.round(Number(f.vat) * 100) : null,
          status: f.status,
          validUntil: f.validUntil || null,
          highlights: f.highlights.filter(
            (h) => h.label.trim() && h.value.trim(),
          ),
          ...(fileId ? { fileId } : {}),
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              {quote ? 'Editar presupuesto' : `Presupuesto para ${item.name}`}
            </DialogTitle>
            <DialogDescription>
              Los puntos clave salen en el comparador, para los novios también.
            </DialogDescription>
          </DialogHeader>
          <Field label="Proveedor">
            <select
              className={selectClass}
              value={f.supplierId}
              onChange={(e) => setF({ ...f, supplierId: e.target.value })}
            >
              <option value="">Sin proveedor del catálogo</option>
              {suppliers
                .filter((s) => s.isActive || s.id === f.supplierId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </Field>
          <div className="grid grid-cols-[1fr_140px] gap-4">
            <Field label="Título">
              <Input
                className={fieldClass}
                value={f.title}
                placeholder="Reportaje completo"
                onChange={(e) => setF({ ...f, title: e.target.value })}
              />
            </Field>
            <Field label="Importe (€)">
              <Input
                required
                className={fieldClass}
                {...eurosInput}
                value={f.amount}
                onChange={(e) => setF({ ...f, amount: e.target.value })}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Estado">
              <select
                className={selectClass}
                value={f.status}
                onChange={(e) =>
                  setF({ ...f, status: e.target.value as QuoteStatus })
                }
              >
                {Object.entries(QUOTE_STATUS).map(([v, m]) => (
                  <option key={v} value={v}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Válido hasta">
              <Input
                type="date"
                className={fieldClass}
                value={f.validUntil}
                onChange={(e) => setF({ ...f, validUntil: e.target.value })}
              />
            </Field>
          </div>
          <Field label="IVA">
            <select
              className={selectClass}
              value={f.vat}
              onChange={(e) => setF({ ...f, vat: e.target.value })}
            >
              <option value="">Incluido en el importe</option>
              {[
                ...new Set(['21', '10', '4', ...(f.vat ? [f.vat] : []), '0']),
              ].map((v) => (
                <option key={v} value={v}>
                  {v === '0'
                    ? 'Sin IVA'
                    : `Se suma el ${v.replace('.', ',')} %`}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex flex-col gap-2 text-sm font-semibold">
            Puntos clave
            {f.highlights.map((h, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                <Input
                  className="h-9"
                  placeholder="Horas"
                  value={h.label}
                  onChange={(e) =>
                    setF({
                      ...f,
                      highlights: f.highlights.map((x, j) =>
                        j === i ? { ...x, label: e.target.value } : x,
                      ),
                    })
                  }
                />
                <Input
                  className="h-9"
                  placeholder="10 h"
                  value={h.value}
                  onChange={(e) =>
                    setF({
                      ...f,
                      highlights: f.highlights.map((x, j) =>
                        j === i ? { ...x, value: e.target.value } : x,
                      ),
                    })
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Quitar punto"
                  onClick={() =>
                    setF({
                      ...f,
                      highlights: f.highlights.filter((_, j) => j !== i),
                    })
                  }
                >
                  <X />
                </Button>
              </div>
            ))}
            {f.highlights.length < 12 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="self-start"
                onClick={() =>
                  setF({
                    ...f,
                    highlights: [...f.highlights, { label: '', value: '' }],
                  })
                }
              >
                <Plus /> Punto
              </Button>
            )}
          </div>
          <Field
            label={
              quote?.file
                ? `PDF (ahora: ${quote.file.originalName})`
                : 'PDF del presupuesto (opcional)'
            }
          >
            <Input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              className={fieldClass}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <Footer
            pending={save.isPending || uploading}
            disabled={parseEuros(f.amount) == null}
            onClose={onClose}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PaymentDialog({
  w,
  data,
  payment,
  onClose,
}: {
  w: WeddingDetail;
  data: Budget;
  payment: Payment | null;
  onClose: () => void;
}) {
  const save = useSavePayment(w.id);
  const [f, setF] = useState({
    concept: payment?.concept ?? '',
    amount: centsToInput(payment?.amountCents),
    budgetItemId: payment?.budgetItemId ?? '',
    dueDate: payment?.dueDate ?? '',
    payer: payment?.payer ?? '',
    paid: payment?.status === 'PAID',
  });
  const item = data.items.find((i) => i.id === f.budgetItemId);
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(
      {
        id: payment?.id,
        body: {
          concept: f.concept.trim(),
          amountCents: parseEuros(f.amount) ?? 0,
          budgetItemId: f.budgetItemId || null,
          quoteId: item?.acceptedQuoteId ?? null,
          dueDate: f.dueDate || null,
          payer: f.payer.trim() || null,
          status: f.paid ? 'PAID' : 'PENDING',
        },
      },
      { onSuccess: onClose },
    );
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{payment ? 'Editar pago' : 'Nuevo pago'}</DialogTitle>
            <DialogDescription>
              Se liga al presupuesto elegido de la partida, si lo hay.
            </DialogDescription>
          </DialogHeader>
          <Field label="Concepto">
            <Input
              required
              autoFocus
              className={fieldClass}
              value={f.concept}
              placeholder="Señal fotógrafo (30 %)"
              onChange={(e) => setF({ ...f, concept: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Importe (€)">
              <Input
                required
                className={fieldClass}
                {...eurosInput}
                value={f.amount}
                onChange={(e) => setF({ ...f, amount: e.target.value })}
              />
            </Field>
            <Field label="Vence">
              <Input
                type="date"
                className={fieldClass}
                value={f.dueDate}
                onChange={(e) => setF({ ...f, dueDate: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Partida">
            <select
              className={selectClass}
              value={f.budgetItemId}
              onChange={(e) => setF({ ...f, budgetItemId: e.target.value })}
            >
              <option value="">Sin partida</option>
              {data.items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quién paga (opcional)">
            <Input
              className={fieldClass}
              value={f.payer}
              placeholder="Padres de Lucía"
              onChange={(e) => setF({ ...f, payer: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.paid}
              onChange={(e) => setF({ ...f, paid: e.target.checked })}
            />
            Ya está pagado
          </label>
          <Footer
            pending={save.isPending}
            disabled={!f.concept.trim() || !parseEuros(f.amount)}
            onClose={onClose}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
