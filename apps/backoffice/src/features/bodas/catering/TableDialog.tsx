import { useState, type FormEvent } from 'react';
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
import { cn } from '@/lib/utils';
import { fieldClass } from '../components/kit';
import { Field } from '../pages/NewWeddingPage';
import {
  SHAPE_LABEL,
  useSaveTable,
  type Seating,
  type Table,
  type TableShape,
} from './api';
import { selectClass } from './dialogs';
import { freeSpot, seatPositions, tableSize } from './plan';

export function TableDialog({
  weddingId,
  table,
  data,
  onClose,
}: {
  weddingId: string;
  table: Table | null;
  data: Seating;
  onClose: () => void;
}) {
  const save = useSaveTable(weddingId);
  const next = data.tables.reduce((n, t) => Math.max(n, t.number ?? 0), 0) + 1;
  // Una mesa nueva sale como la última de su forma: en una boda se repiten.
  const lastOf = (shape?: TableShape) =>
    data.tables
      .filter((t) => (shape ? t.shape === shape : !t.isHeadTable))
      .sort((a, b) => (b.number ?? 0) - (a.number ?? 0))[0];
  const like = table ?? lastOf();
  const [f, setF] = useState({
    name: table?.name ?? `Mesa ${next}`,
    number: String(table?.number ?? (table ? '' : next)),
    shape: (like?.shape ?? 'ROUND') as TableShape,
    minSeats: String(like?.minSeats ?? ''),
    seats: String(like?.seats ?? 10),
    isHeadTable: table?.isHeadTable ?? false,
    freeSeating: like?.freeSeating ?? false,
    spaceId: table ? (table.spaceId ?? '') : (data.spaces[0]?.id ?? ''),
    rotation: String(table?.rotation ?? 0),
  });
  const badRange = !!f.minSeats && Number(f.minSeats) > Number(f.seats);

  function pickShape(shape: TableShape) {
    const same = table ? undefined : lastOf(shape);
    setF({
      ...f,
      shape,
      ...(same && {
        seats: String(same.seats),
        minSeats: String(same.minSeats ?? ''),
      }),
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (badRange) return;
    const body = {
      name: f.name.trim(),
      number: f.number ? Number(f.number) : null,
      shape: f.shape,
      seats: Number(f.seats),
      minSeats: f.minSeats ? Number(f.minSeats) : null,
      isHeadTable: f.isHeadTable,
      freeSeating: f.freeSeating,
      spaceId: f.spaceId || null,
      rotation: Number(f.rotation) || 0,
      ...(table ? {} : freeSpot(data.tables)),
    };
    save.mutate({ id: table?.id, body }, { onSuccess: onClose });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{table ? 'Editar mesa' : 'Nueva mesa'}</DialogTitle>
            <DialogDescription>
              Después puedes moverla arrastrándola en el plano.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-[1fr_90px] gap-4">
            <Field label="Nombre">
              <Input
                required
                autoFocus
                className={fieldClass}
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
              />
            </Field>
            <Field label="Número">
              <Input
                inputMode="numeric"
                className={fieldClass}
                value={f.number}
                onChange={(e) =>
                  setF({ ...f, number: e.target.value.replace(/\D/g, '') })
                }
              />
            </Field>
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">Forma</legend>
            <div className="grid grid-cols-4 gap-2">
              {(Object.keys(SHAPE_LABEL) as TableShape[]).map((shape) => (
                <label
                  key={shape}
                  className={cn(
                    'has-focus-visible:ring-ring flex cursor-pointer flex-col items-center gap-1 rounded-[10px] border py-2 text-xs font-semibold has-focus-visible:ring-2',
                    f.shape === shape
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'text-body hover:bg-secondary',
                  )}
                >
                  <input
                    type="radio"
                    name="shape"
                    className="sr-only"
                    checked={f.shape === shape}
                    onChange={() => pickShape(shape)}
                  />
                  <ShapeIcon shape={shape} />
                  {SHAPE_LABEL[shape]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Mínimo">
              <Input
                type="number"
                min={1}
                max={40}
                placeholder="Sin mínimo"
                className={fieldClass}
                aria-invalid={badRange}
                value={f.minSeats}
                onChange={(e) => setF({ ...f, minSeats: e.target.value })}
              />
            </Field>
            <Field label="Máximo">
              <Input
                type="number"
                min={1}
                max={40}
                required
                className={fieldClass}
                value={f.seats}
                onChange={(e) => setF({ ...f, seats: e.target.value })}
              />
            </Field>
            <Field label="Giro (º)">
              <Input
                type="number"
                min={-360}
                max={360}
                step={15}
                className={fieldClass}
                value={f.rotation}
                onChange={(e) => setF({ ...f, rotation: e.target.value })}
              />
            </Field>
          </div>
          <p
            role={badRange ? 'alert' : undefined}
            className={cn(
              'text-xs',
              badRange ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {badRange
              ? 'El mínimo no puede ser mayor que el máximo.'
              : 'Personas por mesa. Del máximo no se pasa; si faltan para el mínimo, solo avisa.'}
          </p>
          {data.spaces.length > 0 && (
            <Field label="Espacio">
              <select
                className={selectClass}
                value={f.spaceId}
                onChange={(e) => setF({ ...f, spaceId: e.target.value })}
              >
                <option value="">Sin espacio</option>
                {data.spaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.isHeadTable}
              onChange={(e) => setF({ ...f, isHeadTable: e.target.checked })}
            />
            Mesa presidencial
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={f.freeSeating}
              onChange={(e) => setF({ ...f, freeSeating: e.target.checked })}
            />
            <span>
              Sin sitio asignado
              <span className="text-muted-foreground block text-xs">
                Se elige la mesa de cada persona, y allí se sienta donde quiera.
              </span>
            </span>
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={save.isPending || !f.name.trim() || badRange}
            >
              {save.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Dibujo de la mesa con sus sillas, con las mismas medidas que el plano. */
function ShapeIcon({ shape }: { shape: TableShape }) {
  const form = { shape, seats: 8 };
  const { w, h } = tableSize(form);
  return (
    <svg viewBox="-2 -1.4 4 2.8" className="h-9" aria-hidden="true">
      {seatPositions(form).map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={0.17} fill="currentColor" />
      ))}
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={shape === 'ROUND' ? w / 2 : 0.12}
        fill="none"
        stroke="currentColor"
        strokeWidth={0.12}
      />
    </svg>
  );
}
