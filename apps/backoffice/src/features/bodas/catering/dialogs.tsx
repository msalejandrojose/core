import { ArrowDown, ArrowUp, X } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { fieldClass } from '../components/kit';
import { centsToInput, eurosInput, parseEuros } from '../finance/api';
import { useAllergens } from '../guests/api';
import { Field } from '../pages/NewWeddingPage';
import {
  COURSE_LABEL,
  KIND_LABEL,
  useSaveDish,
  useSaveMenu,
  type Dish,
  type DishCourse,
  type Menu,
  type MenuKind,
} from './api';

export const selectClass =
  'border-input bg-card h-11 w-full rounded-[10px] border px-3 text-[15px]';

/** Chips de alérgenos (los 14 de la UE) para marcar. */
export function AllergenPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const { data: allergens = [] } = useAllergens();
  return (
    <div className="flex flex-wrap gap-1.5">
      {allergens.map((a) => {
        const on = value.includes(a.id);
        return (
          <button
            key={a.id}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(on ? value.filter((x) => x !== a.id) : [...value, a.id])
            }
            className={cn(
              'rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors',
              on
                ? 'border-warning bg-warning-soft text-warning'
                : 'text-body hover:bg-secondary',
            )}
          >
            {a.name}
          </button>
        );
      })}
    </div>
  );
}

// ── Plato ────────────────────────────────────────────────────────────────

export function DishDialog({
  venueId,
  dish,
  onClose,
}: {
  venueId: string;
  dish: Dish | null;
  onClose: () => void;
}) {
  const save = useSaveDish(venueId);
  const [f, setF] = useState({
    name: dish?.name ?? '',
    description: dish?.description ?? '',
    course: (dish?.course ?? 'MAIN') as DishCourse,
    isVegetarian: dish?.isVegetarian ?? false,
    isVegan: dish?.isVegan ?? false,
    allergenIds: dish?.allergens.map((a) => a.id) ?? [],
    allergensReviewed: !!dish?.allergensReviewedAt,
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(
      {
        id: dish?.id,
        body: {
          name: f.name.trim(),
          description: f.description.trim() || null,
          course: f.course,
          isVegetarian: f.isVegetarian || f.isVegan,
          isVegan: f.isVegan,
          allergenIds: f.allergenIds,
          allergensReviewed: f.allergensReviewed,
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
            <DialogTitle>{dish ? 'Editar plato' : 'Nuevo plato'}</DialogTitle>
            <DialogDescription>
              Marca sus alérgenos: con ellos avisamos a cocina de qué invitados
              no pueden tomarlo.
            </DialogDescription>
          </DialogHeader>
          <Field label="Nombre">
            <Input
              required
              autoFocus
              className={fieldClass}
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
              placeholder="Lubina a la sal con verduras"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipo">
              <select
                className={selectClass}
                value={f.course}
                onChange={(e) =>
                  setF({ ...f, course: e.target.value as DishCourse })
                }
              >
                {Object.entries(COURSE_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex flex-col justify-end gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={f.isVegetarian || f.isVegan}
                  disabled={f.isVegan}
                  onChange={(e) =>
                    setF({ ...f, isVegetarian: e.target.checked })
                  }
                />
                Vegetariano
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={f.isVegan}
                  onChange={(e) => setF({ ...f, isVegan: e.target.checked })}
                />
                Vegano
              </label>
            </div>
          </div>
          <Field label="Descripción (opcional; la ven los invitados)">
            <Textarea
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
              rows={2}
            />
          </Field>
          <div className="flex flex-col gap-1.5 text-sm font-semibold">
            Alérgenos
            <AllergenPicker
              value={f.allergenIds}
              onChange={(allergenIds) =>
                // Lo confirmado era la lista anterior.
                setF({ ...f, allergenIds, allergensReviewed: false })
              }
            />
          </div>
          <label className="bg-secondary/60 flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={f.allergensReviewed}
              onChange={(e) =>
                setF({ ...f, allergensReviewed: e.target.checked })
              }
            />
            <span>
              <span className="block font-semibold">
                {f.allergenIds.length
                  ? 'Revisado: no lleva ningún otro alérgeno'
                  : 'Revisado: no lleva ningún alérgeno'}
              </span>
              <span className="text-muted-foreground">
                Hasta que lo confirmes, cocina lo verá como «sin revisar».
              </span>
            </span>
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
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

// ── Menú (de la carta o de una boda) ─────────────────────────────────────

export function MenuDialog({
  venueId,
  weddingId,
  menu,
  dishes,
  onClose,
}: {
  venueId: string;
  /** Si viene, el menú es de esa boda. */
  weddingId?: string;
  menu: Menu | null;
  dishes: Dish[];
  onClose: () => void;
}) {
  const save = useSaveMenu(weddingId ? { weddingId } : { venueId });
  const [f, setF] = useState({
    name: menu?.name ?? '',
    kind: (menu?.kind ?? 'ADULT') as MenuKind,
    price:
      menu?.pricePerPersonCents != null
        ? centsToInput(menu.pricePerPersonCents)
        : '',
    description: menu?.description ?? '',
    dishIds: menu?.dishes.map((d) => d.id) ?? [],
  });
  const byId = new Map(dishes.map((d) => [d.id, d]));
  for (const d of menu?.dishes ?? []) if (!byId.has(d.id)) byId.set(d.id, d);
  const available = dishes.filter(
    (d) => d.isActive && !f.dishIds.includes(d.id),
  );

  function move(i: number, delta: number) {
    const ids = [...f.dishIds];
    const j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setF({ ...f, dishIds: ids });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(
      {
        id: menu?.id,
        body: {
          name: f.name.trim(),
          kind: f.kind,
          pricePerPersonCents: parseEuros(f.price),
          description: f.description.trim() || null,
          dishIds: f.dishIds,
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{menu ? 'Editar menú' : 'Nuevo menú'}</DialogTitle>
            <DialogDescription>
              {weddingId
                ? 'Los cambios solo afectan a esta boda, no a la carta de la finca.'
                : 'Los menús de la carta se copian a cada boda que los elige.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-[1fr_160px_130px]">
            <Field label="Nombre">
              <Input
                required
                autoFocus
                className={fieldClass}
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
                placeholder="Menú Olivar"
              />
            </Field>
            <Field label="Para">
              <select
                className={selectClass}
                value={f.kind}
                onChange={(e) =>
                  setF({ ...f, kind: e.target.value as MenuKind })
                }
              >
                {Object.entries(KIND_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="€ / persona">
              <Input
                className={fieldClass}
                {...eurosInput}
                value={f.price}
                onChange={(e) => setF({ ...f, price: e.target.value })}
                placeholder="95"
              />
            </Field>
          </div>
          <div className="flex flex-col gap-2 text-sm font-semibold">
            Platos, en el orden en que se sirven
            {f.dishIds.length === 0 && (
              <p className="text-muted-foreground font-normal">
                Aún no tiene platos.
              </p>
            )}
            <ol className="flex flex-col gap-1">
              {f.dishIds.map((id, i) => {
                const d = byId.get(id);
                return (
                  <li
                    key={id}
                    className="bg-secondary/60 flex items-center gap-2 rounded-lg px-3 py-1.5 font-normal"
                  >
                    <span className="text-muted-foreground w-20 text-xs">
                      {d ? COURSE_LABEL[d.course] : ''}
                    </span>
                    <span className="flex-1">{d?.name ?? 'Plato'}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Subir"
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Bajar"
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar ${d?.name ?? 'plato'}`}
                      onClick={() =>
                        setF({
                          ...f,
                          dishIds: f.dishIds.filter((x) => x !== id),
                        })
                      }
                    >
                      <X />
                    </Button>
                  </li>
                );
              })}
            </ol>
            {available.length > 0 && (
              <select
                className={selectClass}
                value=""
                aria-label="Añadir plato"
                onChange={(e) =>
                  e.target.value &&
                  setF({ ...f, dishIds: [...f.dishIds, e.target.value] })
                }
              >
                <option value="">+ Añadir plato de la carta…</option>
                {available.map((d) => (
                  <option key={d.id} value={d.id}>
                    {COURSE_LABEL[d.course]} · {d.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <Field label="Notas (opcional)">
            <Textarea
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
              rows={2}
              placeholder="Incluye barra libre de 2 horas"
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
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
