import {
  Clock,
  EyeOff,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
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
import type { WeddingDetail } from '../api';
import { selectClass } from '../catering/dialogs';
import { EmptyState, fieldClass, Panel, Pill } from '../components/kit';
import { useSuppliers } from '../finance/api';
import { formatDayLong } from '../format';
import { WeddingShell } from '../guests/WeddingShell';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { Field } from '../pages/NewWeddingPage';
import {
  PARTY_LABEL,
  PARTY_TONE,
  useDeleteTimelineItem,
  useSaveTimelineItem,
  useTimeline,
  type PartyRole,
  type Timeline,
  type TimelineItem,
} from './api';

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function TimelinePage() {
  return (
    <WeddingShell section="Cronograma">
      {(w) => <Schedule w={w} />}
    </WeddingShell>
  );
}

function Schedule({ w }: { w: WeddingDetail }) {
  const { data, isLoading } = useTimeline(w.id);
  const remove = useDeleteTimelineItem(w.id);
  const [dialog, setDialog] = useState<TimelineItem | null | undefined>(
    undefined,
  );

  if (isLoading || !data)
    return <Skeleton className="h-96 w-full rounded-[18px]" />;

  // Agrupado por día (por si hay preboda o tornaboda).
  const days = new Map<string, TimelineItem[]>();
  for (const i of data.items) {
    const d = localDay(i.startsAt);
    days.set(d, [...(days.get(d) ?? []), i]);
  }

  return (
    <>
      <Panel
        title="Cronograma del día"
        action={
          data.canEdit && (
            <Button size="sm" onClick={() => setDialog(null)}>
              <Plus /> Momento
            </Button>
          )
        }
      >
        {data.items.length === 0 ? (
          <EmptyState title="Sin cronograma">
            {data.canEdit
              ? 'Añade la ceremonia, el cóctel, el banquete, la fiesta y el bus, con su hora y espacio.'
              : 'El organizador y la finca prepararán el cronograma.'}
          </EmptyState>
        ) : (
          [...days.entries()].map(([d, items]) => (
            <section key={d} className="flex flex-col gap-2">
              <h3 className="text-muted-foreground text-sm font-bold">
                {formatDayLong(d)}
              </h3>
              <ol className="relative flex flex-col gap-3 border-l-2 border-[#EDE7E1] pl-6 dark:border-border">
                {items.map((i) => (
                  <li key={i.id} className="relative">
                    <span className="bg-primary absolute top-1.5 -left-[31px] size-3 rounded-full ring-4 ring-[var(--card)]" />
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="w-24 font-extrabold tabular-nums">
                        {time(i.startsAt)}
                        {i.endsAt && (
                          <span className="text-muted-foreground block text-xs font-semibold">
                            hasta {time(i.endsAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold">{i.title}</span>
                          {i.responsible && (
                            <Pill tone={PARTY_TONE[i.responsible]}>
                              {PARTY_LABEL[i.responsible]}
                            </Pill>
                          )}
                          {!i.visibleToCouple && (
                            <EyeOff
                              className="text-muted-foreground size-4"
                              aria-label="No lo ven los novios"
                            />
                          )}
                          {i.visibleToCouple && i.visibleToGuests && (
                            <Users
                              className="text-muted-foreground size-4"
                              aria-label="Lo ven los invitados"
                            />
                          )}
                        </div>
                        {(i.space || i.location) && (
                          <span className="text-muted-foreground flex items-center gap-1 text-sm">
                            <MapPin className="size-3.5" />
                            {i.space?.name ?? i.location}
                          </span>
                        )}
                        {i.supplier && (
                          <span className="text-muted-foreground text-sm">
                            {i.supplier.name}
                          </span>
                        )}
                        {i.description && (
                          <p className="text-body text-sm">{i.description}</p>
                        )}
                      </div>
                      {data.canEdit && (
                        <span className="flex">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar ${i.title}`}
                            onClick={() => setDialog(i)}
                          >
                            <Pencil />
                          </Button>
                          <ConfirmDialog
                            trigger={
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Quitar ${i.title}`}
                              >
                                <Trash2 />
                              </Button>
                            }
                            title={`¿Quitar ${i.title}?`}
                            destructiveLabel="Quitar"
                            isPending={remove.isPending}
                            onConfirm={() => remove.mutate(i.id)}
                          />
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))
        )}
      </Panel>
      {dialog !== undefined && (
        <TimelineDialog
          w={w}
          data={data}
          item={dialog}
          onClose={() => setDialog(undefined)}
        />
      )}
    </>
  );
}

function TimelineDialog({
  w,
  data,
  item,
  onClose,
}: {
  w: WeddingDetail;
  data: Timeline;
  item: TimelineItem | null;
  onClose: () => void;
}) {
  const save = useSaveTimelineItem(w.id);
  const { ctx } = useOutletContext<BodasOutletContext>();
  // El catálogo de proveedores es del equipo organizador: la finca no lo ve.
  const planner = ctx.profiles.includes('PLANNER');
  const last = data.items[data.items.length - 1];
  const [f, setF] = useState({
    title: item?.title ?? '',
    day: item
      ? localDay(item.startsAt)
      : (w.date ?? (last ? localDay(last.startsAt) : '')),
    start: item ? time(item.startsAt) : '',
    end: item?.endsAt ? time(item.endsAt) : '',
    where: item?.space?.id ?? (item?.location ? 'other' : ''),
    location: item?.location ?? '',
    supplierId: item?.supplier?.id ?? '',
    responsible: (item?.responsible ?? '') as PartyRole | '',
    visibleToCouple: item?.visibleToCouple ?? true,
    visibleToGuests: item?.visibleToGuests ?? false,
    description: item?.description ?? '',
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    // Quién lo ve se cambia también desde la app de los novios: solo se manda
    // si se toca aquí, para no volver a publicar algo recién ocultado.
    const guests = f.visibleToCouple && f.visibleToGuests;
    const audience = {
      ...(f.visibleToCouple !== item?.visibleToCouple
        ? { visibleToCouple: f.visibleToCouple }
        : {}),
      ...(planner && guests !== item?.visibleToGuests
        ? { visibleToGuests: guests }
        : {}),
    };
    const startsAt = new Date(`${f.day}T${f.start}`);
    let endsAt: Date | null = f.end ? new Date(`${f.day}T${f.end}`) : null;
    // Si acaba después de medianoche (fiesta hasta las 2), es el día siguiente.
    if (endsAt && endsAt <= startsAt)
      endsAt = new Date(endsAt.getTime() + 86_400_000);
    const isSpace = f.where && f.where !== 'other';
    save.mutate(
      {
        id: item?.id,
        body: {
          title: f.title.trim(),
          startsAt: startsAt.toISOString(),
          endsAt: endsAt?.toISOString() ?? null,
          spaceId: isSpace ? f.where : null,
          location: f.where === 'other' ? f.location.trim() || null : null,
          ...(planner ? { supplierId: f.supplierId || null } : {}),
          responsible: f.responsible || null,
          ...audience,
          description: f.description.trim() || null,
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              {item ? 'Editar momento' : 'Nuevo momento'}
            </DialogTitle>
            <DialogDescription>
              <Clock className="mr-1 inline size-3.5" />
              Horas en la zona horaria de tu navegador.
            </DialogDescription>
          </DialogHeader>
          <Field label="Qué">
            <Input
              required
              autoFocus
              className={fieldClass}
              value={f.title}
              onChange={(e) => setF({ ...f, title: e.target.value })}
              placeholder="Ceremonia"
            />
          </Field>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Día">
              <Input
                type="date"
                required
                className={fieldClass}
                value={f.day}
                onChange={(e) => setF({ ...f, day: e.target.value })}
              />
            </Field>
            <Field label="Empieza">
              <Input
                type="time"
                required
                className={fieldClass}
                value={f.start}
                onChange={(e) => setF({ ...f, start: e.target.value })}
              />
            </Field>
            <Field label="Acaba">
              <Input
                type="time"
                className={fieldClass}
                value={f.end}
                onChange={(e) => setF({ ...f, end: e.target.value })}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Dónde">
              <select
                className={selectClass}
                value={f.where}
                onChange={(e) => setF({ ...f, where: e.target.value })}
              >
                <option value="">Sin indicar</option>
                {data.spaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
                <option value="other">Fuera de la finca…</option>
              </select>
            </Field>
            <Field label="Responsable">
              <select
                className={selectClass}
                value={f.responsible}
                onChange={(e) =>
                  setF({ ...f, responsible: e.target.value as PartyRole | '' })
                }
              >
                <option value="">Sin indicar</option>
                {(['PLANNER', 'VENUE', 'COUPLE'] as const).map((r) => (
                  <option key={r} value={r}>
                    {PARTY_LABEL[r]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {planner && (
            <SupplierField
              value={f.supplierId}
              current={item?.supplier ?? null}
              onChange={(supplierId) => setF({ ...f, supplierId })}
            />
          )}
          {f.where === 'other' && (
            <Field label="Lugar">
              <Input
                className={fieldClass}
                value={f.location}
                onChange={(e) => setF({ ...f, location: e.target.value })}
                placeholder="Estación de Atocha, salida Glorieta"
              />
            </Field>
          )}
          <Field label="Notas (opcional)">
            <Textarea
              rows={2}
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </Field>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={f.visibleToCouple}
                onChange={(e) =>
                  setF({ ...f, visibleToCouple: e.target.checked })
                }
              />
              Lo ven los novios
            </label>
            {/* La web de los invitados no la lleva la finca. */}
            {planner && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={f.visibleToCouple && f.visibleToGuests}
                  disabled={!f.visibleToCouple}
                  onChange={(e) =>
                    setF({ ...f, visibleToGuests: e.target.checked })
                  }
                />
                Lo ven los invitados
              </label>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={save.isPending || !f.title.trim() || !f.day || !f.start}
            >
              {save.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SupplierField({
  value,
  current,
  onChange,
}: {
  value: string;
  current: { id: string; name: string } | null;
  onChange: (id: string) => void;
}) {
  const { data } = useSuppliers({});
  const list = (data ?? []).filter((s) => s.isActive || s.id === value);
  return (
    <Field label="Proveedor (opcional)">
      <select
        className={selectClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Ninguno</option>
        {current && !list.some((s) => s.id === current.id) && (
          <option value={current.id}>{current.name}</option>
        )}
        {list.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </Field>
  );
}
