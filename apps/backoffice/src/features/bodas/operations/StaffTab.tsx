import { Mail, Pencil, Phone, Plus, Trash2 } from 'lucide-react';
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
import { Avatar, EmptyState, fieldClass, Panel, Pill } from '../components/kit';
import { initials } from '../format';
import { Field } from '../pages/NewWeddingPage';
import { useDeleteStaff, useSaveStaff, useStaff, type Staff } from './api';

/** Personal de la finca (camareros, cocina, coordinación…), con o sin cuenta. */
export function StaffTab({
  venueId,
  canEdit,
}: {
  venueId: string;
  canEdit: boolean;
}) {
  const { data = [], isLoading } = useStaff(venueId);
  const remove = useDeleteStaff(venueId);
  const [open, setOpen] = useState<Staff | null | undefined>(undefined);

  return (
    <>
      <Panel
        padded={false}
        title="Personal"
        action={
          canEdit && (
            <Button size="sm" onClick={() => setOpen(null)}>
              <Plus /> Persona
            </Button>
          )
        }
      >
        {isLoading ? (
          <Skeleton className="m-6 h-40" />
        ) : data.length === 0 ? (
          <EmptyState title="Sin personal">
            Añade a quien trabaja en las bodas para asignarlo a cada evento con
            su turno.
          </EmptyState>
        ) : (
          <ul className="pb-2">
            {data.map((s) => (
              <li
                key={s.id}
                className={`dark:border-border flex flex-wrap items-center gap-3 border-t border-[#F1EEEA] px-6 py-3 ${s.isActive ? '' : 'opacity-60'}`}
              >
                <Avatar text={initials(s.name)} />
                <div className="flex min-w-40 flex-1 flex-col">
                  <span className="font-semibold">{s.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {s.position}
                  </span>
                </div>
                {s.phone && (
                  <a
                    href={`tel:${s.phone}`}
                    className="text-body flex items-center gap-1 text-sm"
                  >
                    <Phone className="size-3.5" /> {s.phone}
                  </a>
                )}
                {s.email && (
                  <a
                    href={`mailto:${s.email}`}
                    className="text-body flex items-center gap-1 text-sm"
                  >
                    <Mail className="size-3.5" /> {s.email}
                  </a>
                )}
                <Pill tone={s.upcomingAssignments ? 'blue' : 'neutral'}>
                  {s.upcomingAssignments}{' '}
                  {s.upcomingAssignments === 1
                    ? 'boda próxima'
                    : 'bodas próximas'}
                </Pill>
                {!s.isActive && <Pill>Inactivo</Pill>}
                {canEdit && (
                  <span className="flex">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${s.name}`}
                      onClick={() => setOpen(s)}
                    >
                      <Pencil />
                    </Button>
                    <ConfirmDialog
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Quitar ${s.name}`}
                        >
                          <Trash2 />
                        </Button>
                      }
                      title={`¿Quitar a ${s.name}?`}
                      description="Se quita también de las bodas a las que estaba asignado. Si solo deja de trabajar, márcalo como inactivo."
                      destructiveLabel="Quitar"
                      isPending={remove.isPending}
                      onConfirm={() => remove.mutate(s.id)}
                    />
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {open !== undefined && (
        <StaffDialog
          venueId={venueId}
          staff={open}
          onClose={() => setOpen(undefined)}
        />
      )}
    </>
  );
}

function StaffDialog({
  venueId,
  staff,
  onClose,
}: {
  venueId: string;
  staff: Staff | null;
  onClose: () => void;
}) {
  const save = useSaveStaff(venueId);
  const [f, setF] = useState({
    name: staff?.name ?? '',
    position: staff?.position ?? '',
    phone: staff?.phone ?? '',
    email: staff?.email ?? '',
    isActive: staff?.isActive ?? true,
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(
      {
        id: staff?.id,
        body: {
          name: f.name.trim(),
          position: f.position.trim(),
          phone: f.phone.trim() || null,
          email: f.email.trim() || null,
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
            <DialogTitle>
              {staff ? 'Editar persona' : 'Nueva persona'}
            </DialogTitle>
            <DialogDescription>
              No necesita cuenta: es para organizar los turnos de cada boda.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Nombre">
              <Input
                required
                autoFocus
                className={fieldClass}
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
              />
            </Field>
            <Field label="Puesto">
              <Input
                required
                className={fieldClass}
                placeholder="Maître, cocina…"
                value={f.position}
                onChange={(e) => setF({ ...f, position: e.target.value })}
              />
            </Field>
            <Field label="Teléfono">
              <Input
                className={fieldClass}
                value={f.phone}
                onChange={(e) => setF({ ...f, phone: e.target.value })}
              />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                className={fieldClass}
                value={f.email}
                onChange={(e) => setF({ ...f, email: e.target.value })}
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.isActive}
              onChange={(e) => setF({ ...f, isActive: e.target.checked })}
            />
            En activo
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={save.isPending || !f.name.trim() || !f.position.trim()}
            >
              {save.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
