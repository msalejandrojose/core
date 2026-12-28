import { ChefHat } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyState, Panel, Pill } from '../components/kit';
import { formatDateTime, formatDayLong } from '../format';
import { KIND_LABEL, type KitchenSheet, type Seating } from './api';
import { DIET_LABEL, tableSummary, type TableRow } from './table-summary';

/** Qué va a cada mesa: menús y necesidades. También sale al imprimir. */
function TableSummary({ k, seating }: { k: KitchenSheet; seating: Seating }) {
  const { rows, total } = tableSummary(k, seating);
  const num = 'px-2 py-2 text-right tabular-nums';
  const cells = (r: TableRow) => (
    <>
      <td className={num}>
        {r.people}
        {r.pending > 0 && (
          <span className="text-muted-foreground block text-xs">
            {r.pending} sin responder
          </span>
        )}
      </td>
      {r.menus.map((n, i) => (
        <td key={k.menus[i].id} className={num}>
          {n || '—'}
        </td>
      ))}
      <td
        className={cn(num, r.withoutMenu > 0 && 'text-warning font-semibold')}
      >
        {r.withoutMenu || '—'}
      </td>
      <td
        className={cn(
          'py-2 pl-3',
          r.severe && r !== total && 'text-destructive font-semibold',
        )}
      >
        {k.dietsHidden ? 'Oculto' : r.needs || '—'}
      </td>
    </>
  );
  return (
    <>
      <h3 className="mt-2 font-extrabold">Por mesas</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm print:min-w-0">
          <thead className="text-muted-foreground text-xs">
            <tr>
              <th className="py-2 pr-3 text-left font-semibold">Mesa</th>
              <th className="px-2 py-2 text-right font-semibold">Personas</th>
              {k.menus.map((m) => (
                <th key={m.id} className="px-2 py-2 text-right font-semibold">
                  {m.name}
                </th>
              ))}
              <th className="px-2 py-2 text-right font-semibold">Sin menú</th>
              <th className="py-2 pl-3 text-left font-semibold">Necesidades</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id ?? 'sin-mesa'}
                className="dark:border-border break-inside-avoid border-t border-[#F1EEEA] align-top"
              >
                <th
                  scope="row"
                  className={cn(
                    'py-2 pr-3 text-left font-semibold',
                    !r.id && 'text-primary',
                  )}
                >
                  {r.name}
                </th>
                {cells(r)}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 align-top font-extrabold">
              <th scope="row" className="py-2 pr-3 text-left font-extrabold">
                {total.name}
              </th>
              {cells(total)}
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}

/** La hoja de cocina de una boda: la misma para la finca y para el catering. */
export function KitchenSheetPanel({
  k,
  seating,
  updatedAt,
  allergiesReady = true,
}: {
  k: KitchenSheet;
  seating?: Seating | null;
  updatedAt: number;
  /** Sin entregar no se enseñan, y hay que decirlo: no es que no haya. */
  allergiesReady?: boolean;
}) {
  return (
    <Panel>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="text-muted-foreground flex items-center gap-2 text-sm font-semibold">
            <ChefHat className="size-4" /> Hoja de cocina
          </div>
          <div className="text-xl font-extrabold">{k.weddingTitle}</div>
          <div className="text-muted-foreground text-sm">
            {[k.date ? formatDayLong(k.date) : null, k.venueName]
              .filter(Boolean)
              .join(' · ')}
          </div>
          <div className="text-sm font-semibold">
            Datos del {formatDateTime(new Date(updatedAt).toISOString())}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Pill tone="green">{k.totals.attending} confirmados</Pill>
          {k.totals.pending > 0 && (
            <Pill tone="amber">{k.totals.pending} sin responder</Pill>
          )}
          {k.totals.babies > 0 && <Pill>{k.totals.babies} bebés</Pill>}
          {k.totals.withoutMenu > 0 && (
            <Pill tone="amber">{k.totals.withoutMenu} sin menú</Pill>
          )}
          {k.totals.conflicts > 0 && (
            <Pill tone="plum">
              {k.totals.conflicts}{' '}
              {k.totals.conflicts === 1 ? 'conflicto' : 'conflictos'}
            </Pill>
          )}
        </div>
      </div>

      {k.menus.length === 0 ? (
        <EmptyState title="Sin menús asignados" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {k.menus.map((m) => (
            <div key={m.id} className="rounded-xl border p-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-bold">{m.name}</span>
                <span className="text-2xl font-extrabold">{m.attending}</span>
              </div>
              <div className="text-muted-foreground text-xs">
                {KIND_LABEL[m.kind]}
                {m.pending > 0 && ` · +${m.pending} por confirmar`}
              </div>
              <ol className="mt-2 flex flex-col gap-0.5 text-sm">
                {m.dishes.map((d, i) => (
                  <li key={i}>
                    {d.name}
                    {d.allergens.length > 0 && (
                      <span className="text-warning text-xs">
                        {' '}
                        ({d.allergens.join(', ')})
                      </span>
                    )}
                    {!d.allergensReviewed ? (
                      <span className="text-warning text-xs font-semibold">
                        {' '}
                        · alérgenos sin revisar
                      </span>
                    ) : (
                      !d.allergens.length && (
                        <span className="text-muted-foreground text-xs">
                          {' '}
                          (sin alérgenos)
                        </span>
                      )
                    )}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}

      {seating && seating.guests.length > 0 && (
        <TableSummary k={k} seating={seating} />
      )}

      <h3 className="mt-2 font-extrabold">Alergias y adaptaciones</h3>
      {k.dietsHidden ? (
        <p className="bg-warning-soft rounded-xl px-4 py-3 text-sm">
          <strong>Alergias ocultas.</strong> Tu rol no permite verlas, así que
          esta hoja no sirve para cocinar: puede haber invitados con alergias.
        </p>
      ) : !allergiesReady ? (
        <p className="bg-warning-soft rounded-xl px-4 py-3 text-sm">
          <strong>Alergias sin entregar.</strong> Todavía no se sabe si hay
          alguna: los novios aún no han dado la lista por cerrada.
        </p>
      ) : k.adaptations.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Nadie ha indicado alergias ni dieta especial.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground text-left text-xs">
              <tr>
                <th className="bg-card sticky left-0 max-w-36 py-2 pr-3 font-semibold">
                  Invitado
                </th>
                <th className="py-2 pr-3 font-semibold">Mesa</th>
                <th className="py-2 pr-3 font-semibold">Menú</th>
                <th className="py-2 pr-3 font-semibold">Alergias / dieta</th>
                <th className="py-2 font-semibold">Platos a adaptar</th>
              </tr>
            </thead>
            <tbody>
              {k.adaptations.map((a) => (
                <tr
                  key={a.guestId}
                  className="dark:border-border border-t border-[#F1EEEA] align-top"
                >
                  <td className="bg-card sticky left-0 max-w-36 py-2 pr-3">
                    <div className="font-semibold">{a.name}</div>
                    <div className="text-muted-foreground text-xs">
                      {a.groupName}
                      {a.rsvpStatus === 'PENDING' && ' · sin confirmar'}
                    </div>
                  </td>
                  <td className="py-2 pr-3">{a.tableName ?? '—'}</td>
                  <td className="py-2 pr-3">{a.menuName ?? 'Sin menú'}</td>
                  <td className="py-2 pr-3">
                    {a.severeAllergy && (
                      <div className="text-destructive font-extrabold">
                        GRAVE{!a.allergens.length && ': sin concretar'}
                      </div>
                    )}
                    {a.allergens.length > 0 && (
                      <div className="text-warning font-semibold">
                        {a.allergens.join(', ')}
                      </div>
                    )}
                    {(a.diet || a.isPregnant) && (
                      <div className="font-semibold">
                        {[
                          a.diet && DIET_LABEL[a.diet],
                          a.isPregnant && 'Embarazo',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                    {a.dietaryNotes && (
                      <div className="text-body">{a.dietaryNotes}</div>
                    )}
                  </td>
                  <td className="py-2">
                    {a.conflicts.length > 0 && (
                      <div className="text-destructive font-semibold">
                        {a.conflicts.join(', ')}
                      </div>
                    )}
                    {a.unchecked && (
                      <div className="text-warning font-semibold">
                        Sin comprobar: {a.unchecked}
                      </div>
                    )}
                    {!a.conflicts.length && !a.unchecked && 'Ninguno'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {k.notes.length > 0 && (
        <>
          <h3 className="mt-2 font-extrabold">Mensajes al responder</h3>
          <p className="text-muted-foreground text-sm">
            Léelos: hay quien cuenta aquí una alergia y no la marca.
          </p>
          <ul className="flex flex-col gap-1.5 text-sm">
            {k.notes.map((n) => (
              <li key={n.groupName}>
                <strong>{n.groupName}:</strong> {n.note}
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
