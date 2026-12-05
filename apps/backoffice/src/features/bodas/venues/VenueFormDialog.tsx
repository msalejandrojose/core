import { useState } from 'react';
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
import { Textarea } from '@/components/ui/textarea';
import type { VenueDetail, VenueInput } from '../api';
import { fieldClass } from '../components/kit';
import { Field } from '../pages/NewWeddingPage';

type FormState = Record<
  | 'name'
  | 'city'
  | 'address'
  | 'email'
  | 'phone'
  | 'legalName'
  | 'taxId'
  | 'maxCapacity'
  | 'commission'
  | 'description',
  string
>;

function toForm(v?: VenueDetail | null): FormState {
  return {
    name: v?.name ?? '',
    city: v?.city ?? '',
    address: v?.address ?? '',
    email: v?.email ?? '',
    phone: v?.phone ?? '',
    legalName: v?.legalName ?? '',
    taxId: v?.taxId ?? '',
    maxCapacity: v?.maxCapacity?.toString() ?? '',
    commission: ((v?.commissionBps ?? 800) / 100).toString(),
    description: v?.description ?? '',
  };
}

/** Alta y edición de la ficha de una finca. */
export function VenueFormDialog({
  venue,
  open,
  onOpenChange,
  onSave,
  isPending,
  canEditCommission,
}: {
  venue?: VenueDetail | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSave: (body: VenueInput) => void;
  isPending: boolean;
  canEditCommission: boolean;
}) {
  const [f, setF] = useState<FormState>(() => toForm(venue));
  const set = (k: keyof FormState, v: string) =>
    setF((s) => ({ ...s, [k]: v }));

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setF(toForm(venue));
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{venue ? 'Editar finca' : 'Nueva finca'}</DialogTitle>
          <DialogDescription>
            {venue
              ? 'Los datos de la ficha que ven el organizador y el equipo de la finca.'
              : 'Después podrás añadir sus espacios y dar acceso a su equipo.'}
          </DialogDescription>
        </DialogHeader>
        <form
          id="venue-form"
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSave({
              name: f.name.trim(),
              city: f.city || null,
              address: f.address || null,
              email: f.email || null,
              phone: f.phone || null,
              legalName: f.legalName || null,
              taxId: f.taxId || null,
              maxCapacity: f.maxCapacity ? Number(f.maxCapacity) : null,
              description: f.description || null,
              ...(canEditCommission
                ? {
                    commissionBps: Math.round(
                      Number(f.commission || '0') * 100,
                    ),
                  }
                : {}),
            });
          }}
        >
          <Field label="Nombre">
            <Input
              required
              value={f.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="Finca El Olivar"
              className={fieldClass}
            />
          </Field>
          <Field label="Localidad">
            <Input
              value={f.city}
              onChange={(e) => set('city', e.target.value)}
              placeholder="Toledo"
              className={fieldClass}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Dirección">
              <Input
                value={f.address}
                onChange={(e) => set('address', e.target.value)}
                className={fieldClass}
              />
            </Field>
          </div>
          <Field label="Email de eventos">
            <Input
              type="email"
              value={f.email}
              onChange={(e) => set('email', e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Teléfono">
            <Input
              value={f.phone}
              onChange={(e) => set('phone', e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Aforo máximo">
            <Input
              type="number"
              min={1}
              value={f.maxCapacity}
              onChange={(e) => set('maxCapacity', e.target.value)}
              className={fieldClass}
            />
          </Field>
          {canEditCommission && (
            <Field label="Comisión por boda (%)">
              <Input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={f.commission}
                onChange={(e) => set('commission', e.target.value)}
                className={fieldClass}
              />
            </Field>
          )}
          <Field label="Razón social">
            <Input
              value={f.legalName}
              onChange={(e) => set('legalName', e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="CIF">
            <Input
              value={f.taxId}
              onChange={(e) => set('taxId', e.target.value)}
              className={fieldClass}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Descripción">
              <Textarea
                rows={3}
                value={f.description}
                onChange={(e) => set('description', e.target.value)}
                className="rounded-[10px] text-[15px]"
              />
            </Field>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="venue-form"
            disabled={isPending || !f.name.trim()}
          >
            {isPending ? 'Guardando…' : venue ? 'Guardar' : 'Dar de alta'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
