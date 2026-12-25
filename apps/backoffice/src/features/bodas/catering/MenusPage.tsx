import {
  ChefHat,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import type { WeddingDetail } from '../api';
import { EmptyState, Panel, Pill, Segmented, Stat } from '../components/kit';
import { KIND_LABEL as DELIVERY_LABEL, useDeliveries } from '../deliveries/api';
import { formatDateTime, formatDayLong } from '../format';
import { useGuests, type Guest } from '../guests/api';
import { guestName, RSVP_META } from '../guests/model';
import { WeddingShell } from '../guests/WeddingShell';
import type { BodasOutletContext } from '../layout/BodasLayout';
import {
  COURSE_LABEL,
  euros,
  KIND_LABEL,
  useAssignMenu,
  useAutoAssign,
  useDeleteMenu,
  useDishes,
  useKitchen,
  useSaveMenu,
  useSeating,
  useSendToKitchen,
  useWeddingMenus,
  type Menu,
  type KitchenSheet,
  type Seating,
  type WeddingMenus,
} from './api';
import { MenuDialog, selectClass } from './dialogs';
import { logKitchenDownload } from '../history/api';
import { downloadKitchenExcel } from './kitchen-excel';
import { DIET_LABEL, tableSummary, type TableRow } from './table-summary';

type Section = 'menus' | 'invitados' | 'cocina';

export function MenusPage() {
  return <WeddingShell section="Menús">{(w) => <Menus w={w} />}</WeddingShell>;
}

function Menus({ w }: { w: WeddingDetail }) {
  const { data, isLoading } = useWeddingMenus(w.id);
  const [params] = useSearchParams();
  const [section, setSection] = useState<Section>(
    params.get('ver') === 'cocina' ? 'cocina' : 'menus',
  );

  if (isLoading || !data) {
    return <Skeleton className="h-96 w-full rounded-[18px]" />;
  }
  return (
    <>
      <Segmented
        label="Secciones de menús"
        value={section}
        onChange={setSection}
        options={[
          { value: 'menus', label: 'Menús', count: data.menus.length },
          { value: 'invitados', label: 'Por invitado' },
          { value: 'cocina', label: 'Hoja de cocina' },
        ]}
      />
      {section === 'menus' && <WeddingMenuList w={w} data={data} />}
      {section === 'invitados' && <GuestMenus w={w} data={data} />}
      {section === 'cocina' && <Kitchen w={w} canSend={data.canEdit} />}
    </>
  );
}

// ── Menús elegidos ───────────────────────────────────────────────────────

function WeddingMenuList({
  w,
  data,
}: {
  w: WeddingDetail;
  data: WeddingMenus;
}) {
  const venueId = w.venue?.id ?? '';
  const dishes = useDishes(venueId);
  const add = useSaveMenu({ weddingId: w.id });
  const remove = useDeleteMenu({ weddingId: w.id });
  const [editing, setEditing] = useState<Menu | null | undefined>(undefined);
  const chosen = new Set(data.menus.map((m) => m.name));
  const catalog = data.catalog.filter((m) => m.isActive && !chosen.has(m.name));

  if (!w.venue) {
    return (
      <Panel>
        <EmptyState title="Esta boda aún no tiene finca">
          Los menús salen de la carta de la finca. Asígnale una finca en el
          resumen de la boda.
        </EmptyState>
      </Panel>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Panel
        title="Menús de la boda"
        action={
          data.canEdit && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditing(null)}
            >
              <Plus /> Menú a medida
            </Button>
          )
        }
      >
        {data.menus.length === 0 ? (
          <EmptyState title="Sin menús todavía">
            {data.canEdit
              ? 'Elige los menús de la carta de la finca: adultos, infantil y los especiales que hagan falta.'
              : 'El organizador o la finca elegirán los menús.'}
          </EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {data.menus.map((m) => (
              <article
                key={m.id}
                className="flex flex-col gap-2 rounded-xl border p-4"
              >
                <div className="flex items-start gap-2">
                  <div className="flex flex-1 flex-col gap-1">
                    <span className="font-bold">{m.name}</span>
                    <span className="flex flex-wrap gap-1.5">
                      <Pill tone="plum">{KIND_LABEL[m.kind]}</Pill>
                      <Pill tone="blue">{m.guestsCount} invitados</Pill>
                    </span>
                  </div>
                  {data.canEdit && (
                    <span className="flex">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Editar ${m.name}`}
                        onClick={() => setEditing(m)}
                      >
                        <Pencil />
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Quitar ${m.name}`}
                          >
                            <Trash2 />
                          </Button>
                        }
                        title={`¿Quitar ${m.name}?`}
                        description="Los invitados con este menú se quedan sin menú."
                        destructiveLabel="Quitar"
                        isPending={remove.isPending}
                        onConfirm={() => remove.mutate(m.id)}
                      />
                    </span>
                  )}
                </div>
                <ol className="text-body flex flex-col gap-0.5 text-sm">
                  {m.dishes.map((d) => (
                    <li key={d.id}>
                      <span className="text-muted-foreground">
                        {COURSE_LABEL[d.course]} ·{' '}
                      </span>
                      {d.name}
                      {d.allergens.length > 0 && (
                        <span className="text-warning text-xs font-semibold">
                          {' '}
                          ({d.allergens.map((a) => a.name).join(', ')})
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
                {m.pricePerPersonCents != null && (
                  <div className="text-muted-foreground mt-auto text-sm font-semibold">
                    {euros(m.pricePerPersonCents)} / persona
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </Panel>

      {data.canEdit && (
        <Panel title={`Carta de ${w.venue.name}`}>
          {catalog.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {data.catalog.length
                ? 'Ya están todos los menús de la carta.'
                : 'La finca aún no tiene menús en su carta.'}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {catalog.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center gap-3 rounded-xl border px-4 py-3"
                >
                  <div className="flex flex-1 flex-col">
                    <span className="font-semibold">{m.name}</span>
                    <span className="text-muted-foreground text-xs">
                      {KIND_LABEL[m.kind]} · {m.dishes.length} platos
                      {m.pricePerPersonCents != null &&
                        ` · ${euros(m.pricePerPersonCents)}`}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    disabled={add.isPending}
                    onClick={() => add.mutate({ body: { fromMenuId: m.id } })}
                  >
                    <Plus /> Añadir
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {editing !== undefined && (
        <MenuDialog
          venueId={venueId}
          weddingId={w.id}
          menu={editing}
          dishes={dishes.data ?? []}
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}

// ── Menú por invitado ────────────────────────────────────────────────────

function GuestMenus({ w, data }: { w: WeddingDetail; data: WeddingMenus }) {
  const guestsQ = useGuests(w.id);
  const assign = useAssignMenu(w.id);
  const auto = useAutoAssign(w.id);
  const [onlyIssues, setOnlyIssues] = useState(false);

  const rows = useMemo(() => {
    const menus = new Map(data.menus.map((m) => [m.id, m]));
    return (guestsQ.data?.groups ?? []).flatMap((g) =>
      g.guests
        .filter((x) => x.rsvpStatus !== 'DECLINED')
        .map((x) => {
          const menu = x.menuId ? menus.get(x.menuId) : undefined;
          const mine = new Set(x.allergens.map((a) => a.id));
          const conflicts = (menu?.dishes ?? [])
            .filter((d) => d.allergens.some((a) => mine.has(a.id)))
            .map((d) => d.name);
          return { guest: x, groupName: g.name, conflicts };
        }),
    );
  }, [guestsQ.data, data.menus]);

  if (guestsQ.isLoading)
    return <Skeleton className="h-96 w-full rounded-[18px]" />;

  const withoutMenu = rows.filter(
    (r) => !r.guest.menuId && r.guest.ageGroup !== 'BABY',
  );
  const conflicts = rows.filter((r) => r.conflicts.length);
  const shown = onlyIssues
    ? rows.filter(
        (r) =>
          r.conflicts.length ||
          (!r.guest.menuId && r.guest.ageGroup !== 'BABY'),
      )
    : rows;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Invitados que vienen o no han respondido"
          value={rows.length}
        />
        <Stat
          label="Sin menú"
          value={withoutMenu.length}
          hint="Sin contar bebés"
        />
        <Stat
          label="Alérgeno en su menú"
          value={
            <span className={cn(conflicts.length && 'text-destructive')}>
              {conflicts.length}
            </span>
          }
          hint="Hay que adaptarles algún plato"
        />
      </div>
      <Panel
        padded={false}
        title="Menú de cada invitado"
        action={
          <span className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlyIssues}
                onChange={(e) => setOnlyIssues(e.target.checked)}
              />
              Solo pendientes y conflictos
            </label>
            {data.canAssign && data.menus.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                disabled={auto.isPending || withoutMenu.length === 0}
                onClick={() => auto.mutate()}
              >
                <Sparkles /> Asignar automáticamente
              </Button>
            )}
          </span>
        }
      >
        {data.menus.length === 0 ? (
          <EmptyState title="Primero elige los menús de la boda" />
        ) : shown.length === 0 ? (
          <EmptyState title="Nada pendiente">
            Todos tienen menú y ninguno choca con sus alergias.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground text-left text-xs">
                <tr>
                  <th className="px-6 py-2 font-semibold">Invitado</th>
                  <th className="px-3 py-2 font-semibold">Alergias y dieta</th>
                  <th className="px-3 py-2 font-semibold">Menú</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ guest: x, groupName, conflicts: c }) => (
                  <GuestMenuRow
                    key={x.id}
                    guest={x}
                    groupName={groupName}
                    conflicts={c}
                    menus={data.menus}
                    canAssign={data.canAssign}
                    onChange={(menuId) =>
                      assign.mutate({ guestId: x.id, menuId })
                    }
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

function GuestMenuRow({
  guest: x,
  groupName,
  conflicts,
  menus,
  canAssign,
  onChange,
}: {
  guest: Guest;
  groupName: string;
  conflicts: string[];
  menus: Menu[];
  canAssign: boolean;
  onChange: (menuId: string | null) => void;
}) {
  const rsvp = RSVP_META[x.rsvpStatus];
  return (
    <tr className="dark:border-border border-t border-[#F1EEEA] align-top">
      <td className="px-6 py-2.5">
        <div className="font-semibold">{guestName(x)}</div>
        <div className="text-muted-foreground text-xs">
          {groupName} · {rsvp.label}
          {x.ageGroup !== 'ADULT' &&
            ` · ${x.ageGroup === 'CHILD' ? 'Niño' : 'Bebé'}`}
        </div>
      </td>
      <td className="px-3 py-2.5">
        {x.dietSummary && (
          <div
            className={cn(
              'text-xs font-semibold',
              x.severeAllergy ? 'text-destructive' : 'text-warning',
            )}
          >
            {x.dietSummary}
          </div>
        )}
        {conflicts.length > 0 && (
          <div className="text-destructive mt-1 text-xs font-semibold">
            Revisar: {conflicts.join(', ')}
          </div>
        )}
      </td>
      <td className="px-3 py-2.5">
        {canAssign ? (
          <select
            className={cn(selectClass, 'h-9 min-w-44 text-sm')}
            value={x.menuId ?? ''}
            aria-label={`Menú de ${guestName(x)}`}
            onChange={(e) => onChange(e.target.value || null)}
          >
            <option value="">
              {x.ageGroup === 'BABY' ? 'Sin menú (bebé)' : 'Sin menú'}
            </option>
            {menus.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        ) : (
          <span>{menus.find((m) => m.id === x.menuId)?.name ?? '—'}</span>
        )}
      </td>
    </tr>
  );
}

// ── Hoja de cocina ───────────────────────────────────────────────────────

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
        {r.needs || '—'}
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

function Kitchen({ w, canSend }: { w: WeddingDetail; canSend: boolean }) {
  const { view, ctx } = useOutletContext<BodasOutletContext>();
  // El Excel lleva la lista entera: solo para quien ve los invitados.
  const seesGuests =
    view !== 'PLANNER' || ctx.permissions.areas.guests !== 'NONE';
  const { data: k, isLoading, refetch, dataUpdatedAt } = useKitchen(w.id);
  const seating = useSeating(w.id, seesGuests);
  const deliveries = useDeliveries(w.id, seesGuests);
  const send = useSendToKitchen(w.id);
  const [exporting, setExporting] = useState(false);
  const changed = (deliveries.data?.items ?? []).filter(
    (d) => d.changes.length > 0,
  );
  const allergies = deliveries.data?.items.find((d) => d.kind === 'ALLERGIES');
  // Sin entregar, la lista de alergias puede cambiar sin que nadie avise.
  const draft = !!allergies && !allergies.deliveredAt && !allergies.reopened;

  /** Con lo último: un Excel con una alergia de menos es peor que ninguno. */
  async function exportExcel() {
    setExporting(true);
    try {
      const [sheet, tables] = await Promise.all([
        refetch({ throwOnError: true }),
        seating.refetch({ throwOnError: true }),
      ]);
      if (sheet.data && tables.data) {
        downloadKitchenExcel(sheet.data, tables.data, draft);
        void logKitchenDownload(w.id);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'No se pudo preparar el Excel'));
    } finally {
      setExporting(false);
    }
  }

  if (isLoading || !k)
    return <Skeleton className="h-96 w-full rounded-[18px]" />;

  return (
    <div className="flex flex-col gap-4 print:gap-2">
      {changed.length > 0 && (
        <div className="bg-warning-soft flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-sm print:hidden">
          <span className="flex-1">
            Ha cambiado algo después de entregarlo (
            {changed
              .map((d) => DELIVERY_LABEL[d.kind].toLowerCase())
              .join(', ')}
            ). Esta hoja ya lo incluye.
          </span>
          <Link
            to={`/bodas/${w.id}/entregas`}
            className="text-primary font-semibold hover:underline"
          >
            Ver qué ha cambiado
          </Link>
        </div>
      )}
      {draft && (
        <div className="bg-warning-soft rounded-xl px-4 py-3 text-sm">
          <strong>Alergias sin entregar.</strong> Los novios aún no las han dado
          por cerradas: pueden cambiar sin aviso.
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <div className="text-muted-foreground flex-1 text-sm">
          {k.sentToKitchenAt
            ? `Enviada a cocina el ${formatDateTime(k.sentToKitchenAt)}. Si cambia algo, vuelve a enviarla.`
            : 'Aún no se ha enviado a cocina.'}
        </div>
        {seesGuests && (
          <Button
            variant="outline"
            disabled={exporting}
            onClick={() => void exportExcel()}
          >
            <FileSpreadsheet /> Descargar Excel
          </Button>
        )}
        <Button variant="outline" onClick={() => window.print()}>
          <Printer /> Imprimir
        </Button>
        {canSend && (
          <ConfirmDialog
            trigger={
              <Button disabled={send.isPending}>
                <Send />{' '}
                {k.sentToKitchenAt ? 'Reenviar a cocina' : 'Enviar a cocina'}
              </Button>
            }
            title="¿Enviar la hoja a cocina?"
            description={`Se manda por email a ${k.venueName ?? 'la finca'} con el recuento por menú y las alergias de cada invitado.`}
            destructiveLabel="Enviar"
            isPending={send.isPending}
            onConfirm={() => send.mutate()}
          />
        )}
      </div>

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
              Datos del {formatDateTime(new Date(dataUpdatedAt).toISOString())}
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
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}

        {seating.data && seating.data.guests.length > 0 && (
          <TableSummary k={k} seating={seating.data} />
        )}

        <h3 className="mt-2 font-extrabold">Alergias y adaptaciones</h3>
        {k.adaptations.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Nadie ha indicado alergias ni dieta especial.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground text-left text-xs">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Invitado</th>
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
                    <td className="py-2 pr-3">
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
    </div>
  );
}
