import { Plus, Search, Star } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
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
import { AgendaPanel } from '../appointments/AgendaPanel';
import { CatererTeam } from '../caterer/CatererTeam';
import { selectClass } from '../catering/dialogs';
import {
  EmptyState,
  fieldClass,
  PageTitle,
  Panel,
  Pill,
} from '../components/kit';
import { formatDay, formatEuros } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { Field } from '../pages/NewWeddingPage';
import {
  QUOTE_STATUS,
  useSaveSupplier,
  useSupplier,
  useSupplierCategories,
  useSuppliers,
  type Supplier,
} from './api';

export function SuppliersPage() {
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const { data: categories = [] } = useSupplierCategories();
  const { data, isLoading } = useSuppliers({ q, categoryId });
  const [open, setOpen] = useState<Supplier | null | undefined>(undefined);

  return (
    <>
      <PageTitle
        title="Proveedores"
        subtitle="Catálogo común para todas las bodas"
        actions={
          <Button onClick={() => setOpen(null)}>
            <Plus /> Proveedor
          </Button>
        }
      />
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="text-muted-foreground absolute top-3.5 left-3 size-4" />
          <Input
            className={`${fieldClass} pl-9`}
            placeholder="Buscar por nombre, contacto o email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select
          className={`${selectClass} w-full sm:w-56`}
          value={categoryId}
          aria-label="Categoría"
          onChange={(e) => setCategoryId(e.target.value)}
        >
          <option value="">Todas las categorías</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <Panel padded={false}>
        {isLoading ? (
          <Skeleton className="m-6 h-64" />
        ) : !data?.length ? (
          <EmptyState title="Sin proveedores">
            Añade fotógrafos, floristas, música… y luego úsalos en los
            presupuestos de cada boda.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground text-left text-xs">
                <tr>
                  <th className="px-6 py-3 font-semibold">Proveedor</th>
                  <th className="px-3 py-3 font-semibold">Categoría</th>
                  <th className="px-3 py-3 font-semibold">Contacto</th>
                  <th className="px-3 py-3 font-semibold">Valoración</th>
                  <th className="px-6 py-3 text-right font-semibold">
                    Contratado
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.map((s) => (
                  <tr
                    key={s.id}
                    className="hover:bg-secondary/50 dark:border-border cursor-pointer border-t border-[#F1EEEA]"
                    onClick={() => setOpen(s)}
                  >
                    <td className="px-6 py-3">
                      <span className="font-semibold">{s.name}</span>
                      {!s.isActive && <Pill className="ml-2">De baja</Pill>}
                    </td>
                    <td className="px-3 py-3">{s.category.name}</td>
                    <td className="text-body px-3 py-3">
                      {[s.contactName, s.phone ?? s.email]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                    <td className="px-3 py-3">
                      <Rating value={s.rating} />
                    </td>
                    <td className="px-6 py-3 text-right">
                      {s.acceptedCount} de {s.quotesCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {open !== undefined && (
        <SupplierDialog supplier={open} onClose={() => setOpen(undefined)} />
      )}
    </>
  );
}

function Rating({ value }: { value: number | null }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="text-warning flex" aria-label={`${value} de 5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className="size-3.5"
          fill={i < value ? 'currentColor' : 'none'}
        />
      ))}
    </span>
  );
}

function SupplierDialog({
  supplier,
  onClose,
}: {
  supplier: Supplier | null;
  onClose: () => void;
}) {
  const { ctx } = useOutletContext<BodasOutletContext>();
  const { data: categories = [] } = useSupplierCategories();
  const detail = useSupplier(supplier?.id ?? null);
  const save = useSaveSupplier();
  const [f, setF] = useState({
    categoryId: supplier?.category.id ?? '',
    name: supplier?.name ?? '',
    contactName: supplier?.contactName ?? '',
    email: supplier?.email ?? '',
    phone: supplier?.phone ?? '',
    website: supplier?.website ?? '',
    taxId: supplier?.taxId ?? '',
    notes: supplier?.notes ?? '',
    rating: supplier?.rating ? String(supplier.rating) : '',
    isActive: supplier?.isActive ?? true,
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(
      {
        id: supplier?.id,
        body: {
          categoryId: f.categoryId || categories[0]?.id,
          name: f.name.trim(),
          contactName: f.contactName.trim() || null,
          email: f.email.trim() || null,
          phone: f.phone.trim() || null,
          website: f.website.trim() || null,
          taxId: f.taxId.trim() || null,
          notes: f.notes.trim() || null,
          rating: f.rating ? Number(f.rating) : null,
          isActive: f.isActive,
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              {supplier ? supplier.name : 'Nuevo proveedor'}
            </DialogTitle>
            <DialogDescription>
              Los datos de contacto solo los ve el equipo organizador.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre">
              <Input
                required
                className={fieldClass}
                value={f.name}
                onChange={set('name')}
              />
            </Field>
            <Field label="Categoría">
              <select
                className={selectClass}
                value={f.categoryId || categories[0]?.id || ''}
                onChange={set('categoryId')}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Persona de contacto">
              <Input
                className={fieldClass}
                value={f.contactName}
                onChange={set('contactName')}
              />
            </Field>
            <Field label="Teléfono">
              <Input
                className={fieldClass}
                value={f.phone}
                onChange={set('phone')}
              />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                className={fieldClass}
                value={f.email}
                onChange={set('email')}
              />
            </Field>
            <Field label="Web">
              <Input
                className={fieldClass}
                value={f.website}
                onChange={set('website')}
              />
            </Field>
            <Field label="NIF / CIF">
              <Input
                className={fieldClass}
                value={f.taxId}
                onChange={set('taxId')}
              />
            </Field>
            <Field label="Valoración">
              <select
                className={selectClass}
                value={f.rating}
                onChange={set('rating')}
              >
                <option value="">Sin valorar</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {'★'.repeat(n)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Notas">
            <Textarea rows={2} value={f.notes} onChange={set('notes')} />
          </Field>
          {supplier && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={f.isActive}
                onChange={(e) => setF({ ...f, isActive: e.target.checked })}
              />
              Activo (aparece al pedir presupuestos)
            </label>
          )}
          {supplier && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-bold">Presupuestos en bodas</h3>
              {detail.isLoading ? (
                <Skeleton className="h-16" />
              ) : !detail.data?.quotes.length ? (
                <p className="text-muted-foreground text-sm">
                  Aún no ha presupuestado ninguna boda.
                </p>
              ) : (
                <ul className="flex flex-col gap-1 text-sm">
                  {detail.data.quotes.map((q) => (
                    <li key={q.id} className="flex items-center gap-2">
                      <Link
                        to={`/bodas/${q.wedding.id}/presupuesto`}
                        className="text-primary hover:underline"
                      >
                        {q.wedding.title}
                      </Link>
                      <span className="text-muted-foreground">
                        {formatDay(q.wedding.date)} · {q.budgetItemName}
                      </span>
                      <span className="ml-auto font-semibold">
                        {formatEuros(q.amountCents)}
                      </span>
                      <Pill tone={QUOTE_STATUS[q.status].tone}>
                        {QUOTE_STATUS[q.status].label}
                      </Pill>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {supplier?.category.code === 'catering' &&
            supplier.isActive &&
            ctx.permissions.areas.venues === 'WRITE' && (
              <>
                <CatererTeam
                  canInvite={ctx.catererAccounts}
                  supplierId={supplier.id}
                  name={supplier.name}
                  email={supplier.email}
                />
                {ctx.catererAccounts && (
                  <AgendaPanel type="caterer" hostId={supplier.id} />
                )}
              </>
            )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cerrar
            </Button>
            <Button type="submit" disabled={save.isPending || !f.name.trim()}>
              {save.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
