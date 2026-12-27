import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, Panel, Pill } from '../components/kit';
import {
  COURSE_LABEL,
  euros,
  KIND_LABEL,
  useCatalogMenus,
  useDeleteMenu,
  useDishes,
  useRemoveDish,
  useReviewDish,
  type Dish,
  type Menu,
} from './api';
import { formatDay } from '../format';
import { DishDialog, MenuDialog } from './dialogs';

/** Pestaña "Carta" de la ficha de la finca: platos con alérgenos y menús. */
export function CartaTab({
  venueId,
  canEdit,
}: {
  venueId: string;
  canEdit: boolean;
}) {
  const dishes = useDishes(venueId);
  const menus = useCatalogMenus(venueId);
  const removeDish = useRemoveDish(venueId);
  const review = useReviewDish(venueId);
  const deleteMenu = useDeleteMenu({ venueId });
  const [dish, setDish] = useState<Dish | null | undefined>(undefined);
  const [menu, setMenu] = useState<Menu | null | undefined>(undefined);

  if (dishes.isLoading || menus.isLoading) {
    return <Skeleton className="h-96 w-full rounded-[18px]" />;
  }
  const allDishes = dishes.data ?? [];
  const allMenus = menus.data ?? [];
  const unreviewed = allDishes.filter(
    (d) => d.isActive && !d.allergensReviewedAt,
  ).length;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
      <Panel
        title="Menús"
        action={
          canEdit && (
            <Button size="sm" onClick={() => setMenu(null)}>
              <Plus /> Nuevo menú
            </Button>
          )
        }
      >
        {allMenus.length === 0 ? (
          <EmptyState title="Sin menús en la carta">
            Crea los menús que ofrece la finca. Cada boda elige los suyos y
            puede adaptarlos.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {allMenus.map((m) => (
              <li key={m.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{m.name}</span>
                  <Pill tone="plum">{KIND_LABEL[m.kind]}</Pill>
                  {!m.isActive && <Pill>Retirado</Pill>}
                  <span className="text-muted-foreground ml-auto text-sm font-semibold">
                    {euros(m.pricePerPersonCents) ?? 'Sin precio'}
                  </span>
                  {canEdit && (
                    <span className="flex">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Editar ${m.name}`}
                        onClick={() => setMenu(m)}
                      >
                        <Pencil />
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Borrar ${m.name}`}
                          >
                            <Trash2 />
                          </Button>
                        }
                        title={`¿Borrar ${m.name}?`}
                        description="Las bodas que ya lo eligieron conservan su copia."
                        destructiveLabel="Borrar"
                        isPending={deleteMenu.isPending}
                        onConfirm={() => deleteMenu.mutate(m.id)}
                      />
                    </span>
                  )}
                </div>
                <ol className="text-body mt-2 flex flex-col gap-0.5 text-sm">
                  {m.dishes.map((d) => (
                    <li key={d.id}>
                      <span className="text-muted-foreground">
                        {COURSE_LABEL[d.course]} ·{' '}
                      </span>
                      {d.name}
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Platos"
        padded={false}
        action={
          canEdit && (
            <Button size="sm" variant="outline" onClick={() => setDish(null)}>
              <Plus /> Plato
            </Button>
          )
        }
      >
        {allDishes.length === 0 ? (
          <EmptyState title="Sin platos">
            Añade los platos con sus alérgenos para montar los menús.
          </EmptyState>
        ) : (
          <>
            {unreviewed > 0 && (
              <p className="bg-warning-soft mx-6 mb-4 rounded-xl px-4 py-3 text-sm">
                <strong>
                  {unreviewed === 1
                    ? '1 plato con los alérgenos sin revisar.'
                    : `${unreviewed} platos con los alérgenos sin revisar.`}
                </strong>{' '}
                Cocina verá el aviso en cada invitado con alergias que los tenga
                en su menú.
              </p>
            )}
            <ul className="pb-2">
              {allDishes.map((d) => (
                <li
                  key={d.id}
                  className="dark:border-border flex items-start gap-3 border-t border-[#F1EEEA] px-6 py-3"
                >
                  <div className="flex flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{d.name}</span>
                      <span className="text-muted-foreground text-xs">
                        {COURSE_LABEL[d.course]}
                      </span>
                      {d.isVegan ? (
                        <Pill tone="green">Vegano</Pill>
                      ) : d.isVegetarian ? (
                        <Pill tone="green">Vegetariano</Pill>
                      ) : null}
                      {!d.isActive && <Pill>Retirado</Pill>}
                    </div>
                    {d.allergens.length > 0 ? (
                      <div className="text-warning text-xs font-semibold">
                        {d.allergens.map((a) => a.name).join(' · ')}
                      </div>
                    ) : (
                      d.allergensReviewedAt && (
                        <div className="text-body text-xs font-semibold">
                          No lleva alérgenos
                        </div>
                      )
                    )}
                    {d.allergensReviewedAt ? (
                      <div className="text-muted-foreground text-xs">
                        Revisado
                        {d.allergensReviewedBy &&
                          ` por ${d.allergensReviewedBy}`}{' '}
                        el {formatDay(d.allergensReviewedAt)}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <Pill tone="amber">Alérgenos sin revisar</Pill>
                        {canEdit && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={review.isPending}
                            aria-label={`${d.name}: ${d.allergens.length ? 'no lleva más alérgenos' : 'no lleva alérgenos'}`}
                            onClick={() => review.mutate(d.id)}
                          >
                            <Check />
                            {d.allergens.length
                              ? 'No lleva más'
                              : 'No lleva ninguno'}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                  {canEdit && (
                    <span className="flex">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Editar ${d.name}`}
                        onClick={() => setDish(d)}
                      >
                        <Pencil />
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Quitar ${d.name}`}
                          >
                            <Trash2 />
                          </Button>
                        }
                        title={`¿Quitar ${d.name}?`}
                        description="Si está en algún menú, se retira de la carta pero se mantiene en esos menús."
                        destructiveLabel="Quitar"
                        isPending={removeDish.isPending}
                        onConfirm={() => removeDish.mutate(d.id)}
                      />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      {dish !== undefined && (
        <DishDialog
          venueId={venueId}
          dish={dish}
          onClose={() => setDish(undefined)}
        />
      )}
      {menu !== undefined && (
        <MenuDialog
          venueId={venueId}
          menu={menu}
          dishes={allDishes}
          onClose={() => setMenu(undefined)}
        />
      )}
    </div>
  );
}
