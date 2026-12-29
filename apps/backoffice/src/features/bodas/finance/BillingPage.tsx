import nunito from '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url';
import { Check, Pencil, Plus, Printer, Send, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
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
import { useWeddings } from '../api';
import { selectClass } from '../catering/dialogs';
import {
  EmptyState,
  fieldClass,
  PageTitle,
  Panel,
  Pill,
  Segmented,
  Stat,
} from '../components/kit';
import { formatDay, formatEuros } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { Field } from '../pages/NewWeddingPage';
import {
  centsToInput,
  INVOICE_KIND,
  INVOICE_STATUS,
  eurosInput,
  parseEuros,
  useCancelInvoice,
  useCreateCommissionInvoice,
  useCreatePackInvoice,
  useInvoices,
  useIssueInvoice,
  useMarkInvoicePaid,
  usePacks,
  useSavePack,
  useUpdateInvoice,
  type Invoice,
  type InvoiceKind,
  type InvoiceStatus,
  type Pack,
} from './api';

type Tab = 'invoices' | 'packs';

export function BillingPage() {
  const { view } = useOutletContext<BodasOutletContext>();
  const planner = view === 'PLANNER';
  const [tab, setTab] = useState<Tab>('invoices');
  return (
    <>
      <PageTitle
        title={planner ? 'Facturación' : 'Comisiones de Unaly'}
        subtitle={
          planner
            ? 'Packs a los novios y comisiones a las fincas'
            : 'Lo que Unaly factura a tu finca por cada boda'
        }
      />
      {planner && (
        <Segmented<Tab>
          label="Sección"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'invoices', label: 'Facturas' },
            { value: 'packs', label: 'Packs' },
          ]}
        />
      )}
      {tab === 'invoices' || !planner ? (
        <Invoices planner={planner} />
      ) : (
        <Packs />
      )}
    </>
  );
}

// ── Facturas ─────────────────────────────────────────────────────────────

function Invoices({ planner }: { planner: boolean }) {
  const [kind, setKind] = useState<InvoiceKind | ''>('');
  const [status, setStatus] = useState<InvoiceStatus | ''>('');
  const { data = [], isLoading } = useInvoices({
    kind: kind || undefined,
    status: status || undefined,
  });
  const { commission } =
    useOutletContext<BodasOutletContext>().ctx.permissions.specials;
  const [open, setOpen] = useState<Invoice | null>(null);
  const [creating, setCreating] = useState(false);

  const live = data.filter((i) => i.status === 'ISSUED' || i.status === 'PAID');
  const sum = (xs: Invoice[]) => xs.reduce((a, i) => a + i.totalCents, 0);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Facturado"
          value={formatEuros(sum(live))}
          hint={`${live.length} ${live.length === 1 ? 'factura emitida' : 'facturas emitidas'}`}
        />
        <Stat
          label="Cobrado"
          value={formatEuros(sum(live.filter((i) => i.status === 'PAID')))}
        />
        <Stat
          label="Pendiente de cobro"
          value={formatEuros(sum(live.filter((i) => i.status === 'ISSUED')))}
        />
      </div>
      <Panel
        padded={false}
        title="Facturas"
        action={
          <div className="flex flex-wrap gap-2">
            {planner && (
              <select
                className={`${selectClass} h-9 w-40`}
                aria-label="Tipo"
                value={kind}
                onChange={(e) => setKind(e.target.value as InvoiceKind | '')}
              >
                <option value="">Todos los tipos</option>
                {Object.entries(INVOICE_KIND)
                  .filter(([v]) => commission || v !== 'VENUE_COMMISSION')
                  .map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
              </select>
            )}
            <select
              className={`${selectClass} h-9 w-36`}
              aria-label="Estado"
              value={status}
              onChange={(e) => setStatus(e.target.value as InvoiceStatus | '')}
            >
              <option value="">Todos</option>
              {Object.entries(INVOICE_STATUS).map(([v, m]) => (
                <option key={v} value={v}>
                  {m.label}
                </option>
              ))}
            </select>
            {planner && (
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus /> Factura
              </Button>
            )}
          </div>
        }
      >
        {isLoading ? (
          <Skeleton className="m-6 h-40" />
        ) : data.length === 0 ? (
          <EmptyState title="Sin facturas">
            {planner
              ? 'Crea un borrador desde una boda: el pack de los novios o la comisión de la finca.'
              : 'Aquí verás las comisiones que se facturen a tu finca.'}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto pb-2">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground text-left text-xs">
                <tr>
                  <th className="px-6 py-2 font-semibold">Número</th>
                  <th className="px-3 py-2 font-semibold">Cliente</th>
                  <th className="px-3 py-2 font-semibold">Boda</th>
                  <th className="px-3 py-2 font-semibold">Tipo</th>
                  <th className="px-3 py-2 font-semibold">Fecha</th>
                  <th className="px-3 py-2 text-right font-semibold">Total</th>
                  <th className="px-6 py-2 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody>
                {data.map((i) => (
                  <tr
                    key={i.id}
                    className="hover:bg-secondary/50 dark:border-border cursor-pointer border-t border-[#F1EEEA]"
                    onClick={() => setOpen(i)}
                  >
                    <td className="px-6 py-2.5 font-semibold">
                      <button
                        type="button"
                        className="hover:underline"
                        onClick={() => setOpen(i)}
                      >
                        {i.number ?? 'Borrador'}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">{i.billToName}</td>
                    <td className="px-3 py-2.5">{i.wedding?.title ?? '—'}</td>
                    <td className="px-3 py-2.5">{INVOICE_KIND[i.kind]}</td>
                    <td className="px-3 py-2.5">
                      {formatDay(i.issuedAt ?? i.createdAt)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      {formatEuros(i.totalCents)}
                    </td>
                    <td className="px-6 py-2.5">
                      <Pill tone={INVOICE_STATUS[i.status].tone}>
                        {INVOICE_STATUS[i.status].label}
                      </Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {open && (
        <InvoiceDialog
          invoice={data.find((i) => i.id === open.id) ?? open}
          planner={planner}
          onClose={() => setOpen(null)}
        />
      )}
      {creating && (
        <NewInvoiceDialog
          onClose={() => setCreating(false)}
          onCreated={(i) => setOpen(i)}
        />
      )}
    </>
  );
}

function NewInvoiceDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (i: Invoice) => void;
}) {
  const { commission } =
    useOutletContext<BodasOutletContext>().ctx.permissions.specials;
  const [q, setQ] = useState('');
  const { data: weddings } = useWeddings({ page: 1, q, limit: 20 });
  const { data: packs = [] } = usePacks();
  const createPack = useCreatePackInvoice();
  const createCommission = useCreateCommissionInvoice();
  const [f, setF] = useState({
    weddingId: '',
    kind: 'COUPLE_PACK' as InvoiceKind,
    packId: '',
    base: '',
    pct: '8',
    dueDate: '',
  });
  const wedding = weddings?.data.find((w) => w.id === f.weddingId);
  const pending = createPack.isPending || createCommission.isPending;

  function submit(e: FormEvent) {
    e.preventDefault();
    const done = (i: Invoice | null) => {
      onClose();
      if (i) onCreated(i);
    };
    const dueDate = f.dueDate || null;
    if (f.kind === 'COUPLE_PACK') {
      createPack.mutate(
        {
          weddingId: f.weddingId,
          body: { packId: f.packId || undefined, dueDate },
        },
        { onSuccess: done },
      );
    } else {
      createCommission.mutate(
        {
          weddingId: f.weddingId,
          body: {
            baseCents: parseEuros(f.base) ?? 0,
            commissionBps: Math.round(Number(f.pct.replace(',', '.')) * 100),
            dueDate,
          },
        },
        { onSuccess: done },
      );
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Nueva factura</DialogTitle>
            <DialogDescription>
              Se crea como borrador; el número se asigna al emitirla.
            </DialogDescription>
          </DialogHeader>
          {commission && (
            <Segmented<InvoiceKind>
              label="Tipo"
              value={f.kind}
              onChange={(kind) => setF({ ...f, kind })}
              options={[
                { value: 'COUPLE_PACK', label: 'Pack a los novios' },
                { value: 'VENUE_COMMISSION', label: 'Comisión a la finca' },
              ]}
            />
          )}
          <Field label="Boda">
            <Input
              className={fieldClass}
              placeholder="Buscar boda"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select
              required
              className={selectClass}
              value={f.weddingId}
              onChange={(e) => setF({ ...f, weddingId: e.target.value })}
            >
              <option value="">Elige una boda</option>
              {weddings?.data.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title}
                  {w.date ? ` · ${formatDay(w.date)}` : ''}
                </option>
              ))}
            </select>
          </Field>
          {f.kind === 'COUPLE_PACK' ? (
            <Field label="Pack">
              <select
                className={selectClass}
                value={f.packId}
                onChange={(e) => setF({ ...f, packId: e.target.value })}
              >
                <option value="">El de la boda</option>
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {formatEuros(p.priceCents)}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <>
              {wedding && !wedding.venue && (
                <p className="text-destructive text-sm">
                  Esta boda no tiene finca asignada.
                </p>
              )}
              <div className="grid grid-cols-[1fr_100px] gap-4">
                <Field label="Base de la comisión (€)">
                  <Input
                    required
                    className={fieldClass}
                    placeholder="Lo facturado por la finca"
                    {...eurosInput}
                    value={f.base}
                    onChange={(e) => setF({ ...f, base: e.target.value })}
                  />
                </Field>
                <Field label="Comisión %">
                  <Input
                    inputMode="decimal"
                    className={fieldClass}
                    value={f.pct}
                    onChange={(e) => setF({ ...f, pct: e.target.value })}
                  />
                </Field>
              </div>
            </>
          )}
          <Field label="Vencimiento (opcional)">
            <Input
              type="date"
              className={fieldClass}
              value={f.dueDate}
              onChange={(e) => setF({ ...f, dueDate: e.target.value })}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending || !f.weddingId}>
              {pending ? 'Creando…' : 'Crear borrador'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function InvoiceDialog({
  invoice: i,
  planner,
  onClose,
}: {
  invoice: Invoice;
  planner: boolean;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const issue = useIssueInvoice();
  const { issueInvoices } =
    useOutletContext<BodasOutletContext>().ctx.permissions.specials;
  const paid = useMarkInvoicePaid();
  const cancel = useCancelInvoice();
  const draft = i.status === 'DRAFT';

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {i.number ? `Factura ${i.number}` : 'Borrador de factura'}
            <Pill tone={INVOICE_STATUS[i.status].tone}>
              {INVOICE_STATUS[i.status].label}
            </Pill>
          </DialogTitle>
          <DialogDescription>
            {INVOICE_KIND[i.kind]}
            {i.wedding && (
              <>
                {' · '}
                <Link
                  className="text-primary font-semibold"
                  to={`/bodas/${i.wedding.id}`}
                >
                  {i.wedding.title}
                </Link>
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        {editing ? (
          <EditInvoice invoice={i} onDone={() => setEditing(false)} />
        ) : (
          <InvoiceSheet invoice={i} />
        )}
        {!editing && (
          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <Button variant="outline" onClick={() => printInvoice(i)}>
              <Printer /> Imprimir
            </Button>
            {planner && (
              <div className="flex flex-wrap gap-2">
                {draft && (
                  <>
                    <ConfirmDialog
                      trigger={
                        <Button variant="ghost">
                          <Trash2 /> Borrar
                        </Button>
                      }
                      title="¿Borrar el borrador?"
                      destructiveLabel="Borrar"
                      isPending={cancel.isPending}
                      onConfirm={() =>
                        cancel.mutate(i.id, { onSuccess: onClose })
                      }
                    />
                    <Button variant="outline" onClick={() => setEditing(true)}>
                      <Pencil /> Editar
                    </Button>
                    {issueInvoices && (
                      <ConfirmDialog
                        trigger={
                          <Button>
                            <Send /> Emitir
                          </Button>
                        }
                        title="¿Emitir la factura?"
                        description={
                          !i.billToTaxId || !i.billToAddress
                            ? `Falta ${[!i.billToTaxId && 'el NIF', !i.billToAddress && 'la dirección'].filter(Boolean).join(' y ')} del cliente. Si la emites así, se le asigna número y ya no se puede editar: para añadirlo habría que anularla.`
                            : 'Se le asigna el siguiente número y ya no se puede editar. No se envía a nadie: descárgala o imprímela después.'
                        }
                        destructiveLabel="Emitir"
                        isPending={issue.isPending}
                        onConfirm={() => issue.mutate(i.id)}
                      />
                    )}
                  </>
                )}
                {i.status === 'ISSUED' && (
                  <>
                    {issueInvoices && (
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost">
                            <X /> Anular
                          </Button>
                        }
                        title="¿Anular la factura?"
                        description="Queda anulada con su número. Si hace falta, crea otra nueva."
                        destructiveLabel="Anular"
                        isPending={cancel.isPending}
                        onConfirm={() => cancel.mutate(i.id)}
                      />
                    )}
                    <Button
                      disabled={paid.isPending}
                      onClick={() => paid.mutate({ id: i.id, paid: true })}
                    >
                      <Check /> Marcar cobrada
                    </Button>
                  </>
                )}
                {i.status === 'PAID' && (
                  <Button
                    variant="outline"
                    disabled={paid.isPending}
                    onClick={() => paid.mutate({ id: i.id, paid: false })}
                  >
                    Desmarcar cobro
                  </Button>
                )}
              </div>
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

function InvoiceSheet({ invoice: i }: { invoice: Invoice }) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border p-5 text-sm">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <div className="text-muted-foreground text-xs font-semibold uppercase">
            Facturar a
          </div>
          <div className="font-bold">{i.billToName}</div>
          {i.billToTaxId && <div>{i.billToTaxId}</div>}
          {i.billToAddress && (
            <div className="whitespace-pre-line">{i.billToAddress}</div>
          )}
        </div>
        <div className="sm:text-right">
          <div>
            <span className="text-muted-foreground">Emitida: </span>
            {i.issuedAt ? formatDay(i.issuedAt) : '—'}
          </div>
          <div>
            <span className="text-muted-foreground">Vence: </span>
            {i.dueDate ? formatDay(i.dueDate) : '—'}
          </div>
          {i.paidAt && (
            <div>
              <span className="text-muted-foreground">Cobrada: </span>
              {formatDay(i.paidAt)}
            </div>
          )}
        </div>
      </div>
      <div className="flex justify-between gap-4 border-t pt-3">
        <span>
          {i.concept}
          {i.commissionBaseCents != null && i.commissionBps != null && (
            <span className="text-muted-foreground block text-xs">
              {(i.commissionBps / 100).toLocaleString('es-ES')} % sobre{' '}
              {formatEuros(i.commissionBaseCents)}
            </span>
          )}
        </span>
        <span className="font-semibold">{formatEuros(i.subtotalCents)}</span>
      </div>
      <div className="ml-auto grid w-56 grid-cols-2 gap-1 border-t pt-3">
        <span className="text-muted-foreground">Base</span>
        <span className="text-right">{formatEuros(i.subtotalCents)}</span>
        <span className="text-muted-foreground">
          IVA {(i.vatBps / 100).toLocaleString('es-ES')} %
        </span>
        <span className="text-right">{formatEuros(i.vatCents)}</span>
        <span className="font-bold">Total</span>
        <span className="text-right text-lg font-extrabold">
          {formatEuros(i.totalCents)}
        </span>
      </div>
    </div>
  );
}

function EditInvoice({
  invoice: i,
  onDone,
}: {
  invoice: Invoice;
  onDone: () => void;
}) {
  const save = useUpdateInvoice();
  const commission = i.kind === 'VENUE_COMMISSION';
  const [f, setF] = useState({
    billToName: i.billToName,
    billToTaxId: i.billToTaxId ?? '',
    billToAddress: i.billToAddress ?? '',
    concept: i.concept,
    dueDate: i.dueDate ?? '',
    amount: centsToInput(commission ? i.commissionBaseCents : i.subtotalCents),
    pct: i.commissionBps != null ? String(i.commissionBps / 100) : '8',
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    const cents = parseEuros(f.amount) ?? 0;
    save.mutate(
      {
        id: i.id,
        body: {
          billToName: f.billToName.trim(),
          billToTaxId: f.billToTaxId.trim() || null,
          billToAddress: f.billToAddress.trim() || null,
          concept: f.concept.trim(),
          dueDate: f.dueDate || null,
          ...(commission
            ? {
                baseCents: cents,
                commissionBps: Math.round(
                  Number(f.pct.replace(',', '.')) * 100,
                ),
              }
            : { subtotalCents: cents }),
        },
      },
      { onSuccess: onDone },
    );
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Facturar a">
          <Input
            required
            className={fieldClass}
            value={f.billToName}
            onChange={(e) => setF({ ...f, billToName: e.target.value })}
          />
        </Field>
        <Field label="NIF / CIF">
          <Input
            className={fieldClass}
            value={f.billToTaxId}
            onChange={(e) => setF({ ...f, billToTaxId: e.target.value })}
          />
        </Field>
      </div>
      <Field label="Dirección">
        <Textarea
          rows={2}
          value={f.billToAddress}
          onChange={(e) => setF({ ...f, billToAddress: e.target.value })}
        />
      </Field>
      <Field label="Concepto">
        <Input
          required
          className={fieldClass}
          value={f.concept}
          onChange={(e) => setF({ ...f, concept: e.target.value })}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={commission ? 'Base comisión (€)' : 'Importe sin IVA (€)'}>
          <Input
            required
            className={fieldClass}
            {...eurosInput}
            value={f.amount}
            onChange={(e) => setF({ ...f, amount: e.target.value })}
          />
        </Field>
        {commission && (
          <Field label="Comisión %">
            <Input
              inputMode="decimal"
              className={fieldClass}
              value={f.pct}
              onChange={(e) => setF({ ...f, pct: e.target.value })}
            />
          </Field>
        )}
        <Field label="Vence">
          <Input
            type="date"
            className={fieldClass}
            value={f.dueDate}
            onChange={(e) => setF({ ...f, dueDate: e.target.value })}
          />
        </Field>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Guardando…' : 'Guardar'}
        </Button>
      </DialogFooter>
    </form>
  );
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ] ?? c,
  );

/** Vista imprimible en una ventana aparte (el navegador la guarda como PDF). */
function printInvoice(i: Invoice) {
  const win = window.open('', '_blank');
  if (!win) return;
  const pct = (bps: number) => `${(bps / 100).toLocaleString('es-ES')} %`;
  const detail =
    i.commissionBaseCents != null && i.commissionBps != null
      ? `<div class="muted">${pct(i.commissionBps)} sobre ${formatEuros(i.commissionBaseCents)}</div>`
      : '';
  win.document
    .write(`<!doctype html><html lang="es"><head><meta charset="utf-8">
<title>${esc(i.number ? `Factura ${i.number}` : 'Borrador')}</title>
<style>
@font-face{font-family:Nunito;src:url('${new URL(nunito, location.href).href}');font-weight:200 1000}
body{font-family:Nunito,system-ui,sans-serif;color:#1F1B1A;margin:48px;font-size:14px}
h1{font-size:28px;margin:0 0 4px;color:#8C3B55}.muted{color:#6B6461;font-size:12px}
.row{display:flex;justify-content:space-between;gap:24px}table{width:100%;border-collapse:collapse;margin-top:32px}
td,th{padding:10px 0;border-bottom:1px solid #E6E1DC;text-align:left}th:last-child,td:last-child{text-align:right}
.tot{margin-left:auto;width:260px;margin-top:16px}.tot div{display:flex;justify-content:space-between;padding:4px 0}
.big{font-size:18px;font-weight:800;border-top:2px solid #1F1B1A;padding-top:8px!important}
</style></head><body>
<div class="row"><div><h1>${i.number ? `Factura ${esc(i.number)}` : 'Borrador de factura'}</h1>
<div class="muted">${esc(INVOICE_KIND[i.kind])}${i.wedding ? ` · ${esc(i.wedding.title)}` : ''}</div></div>
<div style="text-align:right"><div>Fecha: ${i.issuedAt ? formatDay(i.issuedAt) : '—'}</div><div>Vence: ${i.dueDate ? formatDay(i.dueDate) : '—'}</div></div></div>
<div style="margin-top:32px"><div class="muted">FACTURAR A</div><strong>${esc(i.billToName)}</strong>
${i.billToTaxId ? `<div>${esc(i.billToTaxId)}</div>` : ''}${i.billToAddress ? `<div style="white-space:pre-line">${esc(i.billToAddress)}</div>` : ''}</div>
<table><thead><tr><th>Concepto</th><th>Importe</th></tr></thead>
<tbody><tr><td>${esc(i.concept)}${detail}</td><td>${formatEuros(i.subtotalCents)}</td></tr></tbody></table>
<div class="tot"><div><span>Base imponible</span><span>${formatEuros(i.subtotalCents)}</span></div>
<div><span>IVA ${pct(i.vatBps)}</span><span>${formatEuros(i.vatCents)}</span></div>
<div class="big"><span>Total</span><span>${formatEuros(i.totalCents)}</span></div></div>
<script>window.onload=()=>document.fonts.ready.then(()=>window.print())</script></body></html>`);
  win.document.close();
}

// ── Packs ────────────────────────────────────────────────────────────────

function Packs() {
  const { data = [], isLoading } = usePacks();
  const [open, setOpen] = useState<Pack | null | undefined>(undefined);
  return (
    <>
      <Panel
        title="Packs para los novios"
        action={
          <Button size="sm" onClick={() => setOpen(null)}>
            <Plus /> Pack
          </Button>
        }
      >
        {isLoading ? (
          <Skeleton className="h-40" />
        ) : data.length === 0 ? (
          <EmptyState title="Sin packs">
            Define los packs que contratan los novios y su precio.
          </EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.map((p) => (
              <article
                key={p.id}
                className={`flex flex-col gap-2 rounded-xl border p-4 ${p.isActive ? '' : 'opacity-60'}`}
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <div className="font-bold">{p.name}</div>
                    <div className="text-muted-foreground text-xs">
                      {p.code} · {p.weddingsCount} bodas
                    </div>
                  </div>
                  {!p.isActive && <Pill>Inactivo</Pill>}
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Editar ${p.name}`}
                    onClick={() => setOpen(p)}
                  >
                    <Pencil />
                  </Button>
                </div>
                <div className="text-2xl font-extrabold">
                  {formatEuros(p.priceCents)}{' '}
                  <span className="text-muted-foreground text-xs font-medium">
                    + IVA
                  </span>
                </div>
                {p.description && (
                  <p className="text-body text-sm">{p.description}</p>
                )}
                {p.features.length > 0 && (
                  <ul className="flex flex-col gap-1 text-sm">
                    {p.features.map((x, k) => (
                      <li key={k} className="flex gap-2">
                        <Check className="text-success size-4 flex-none" /> {x}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        )}
      </Panel>
      {open !== undefined && (
        <PackDialog pack={open} onClose={() => setOpen(undefined)} />
      )}
    </>
  );
}

function PackDialog({
  pack,
  onClose,
}: {
  pack: Pack | null;
  onClose: () => void;
}) {
  const save = useSavePack();
  const [f, setF] = useState({
    name: pack?.name ?? '',
    price: centsToInput(pack?.priceCents),
    description: pack?.description ?? '',
    features: (pack?.features ?? []).join('\n'),
    isActive: pack?.isActive ?? true,
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(
      {
        id: pack?.id,
        body: {
          name: f.name.trim(),
          priceCents: parseEuros(f.price) ?? 0,
          description: f.description.trim() || null,
          features: f.features
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          isActive: f.isActive,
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
            <DialogTitle>{pack ? 'Editar pack' : 'Nuevo pack'}</DialogTitle>
            <DialogDescription>
              El precio va sin IVA; al facturar se suma el 21 %.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-[1fr_120px] gap-4">
            <Field label="Nombre">
              <Input
                required
                autoFocus
                className={fieldClass}
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
              />
            </Field>
            <Field label="Precio (€)">
              <Input
                required
                className={fieldClass}
                {...eurosInput}
                value={f.price}
                onChange={(e) => setF({ ...f, price: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Descripción">
            <Textarea
              rows={2}
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </Field>
          <Field label="Qué incluye (una línea por punto)">
            <Textarea
              rows={4}
              value={f.features}
              onChange={(e) => setF({ ...f, features: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.isActive}
              onChange={(e) => setF({ ...f, isActive: e.target.checked })}
            />
            Disponible para nuevas bodas
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={
                save.isPending || !f.name.trim() || parseEuros(f.price) == null
              }
            >
              {save.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
