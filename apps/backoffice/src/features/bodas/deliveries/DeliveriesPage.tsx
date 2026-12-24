import { Check, Eye, Pencil, RotateCcw, Send } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Link } from 'react-router-dom';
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
import { cn } from '@/lib/utils';
import type { WeddingDetail } from '../api';
import { EmptyState, fieldClass, Panel, Pill } from '../components/kit';
import { formatDateTime, formatDay } from '../format';
import { WeddingShell } from '../guests/WeddingShell';
import { Field } from '../pages/NewWeddingPage';
import {
  alertPill,
  byPriority,
  deadlineText,
  KIND_LABEL,
  statusMeta,
  useDeliveries,
  useDeliveryAction,
  type Deliveries,
  type Delivery,
  type DeliveryChange,
  type DeliveryKind,
} from './api';

const PROGRESS: Record<DeliveryKind, string> = {
  GUESTS: 'han confirmado',
  MENUS: 'tienen menú',
  ALLERGIES: 'han respondido',
  TABLES: 'tienen mesa',
};
const LINK: Record<DeliveryKind, { path: string; label: string }> = {
  GUESTS: { path: 'invitados', label: 'Ver invitados' },
  MENUS: { path: 'menus', label: 'Ver menús' },
  ALLERGIES: { path: 'menus?ver=cocina', label: 'Ver hoja de cocina' },
  TABLES: { path: 'mesas', label: 'Ver mesas' },
};

/** Lo que los novios cierran para la finca, y qué ha cambiado después. */
export function DeliveriesPage() {
  return (
    <WeddingShell section="Entregas">
      {(w) => <DeliveriesView w={w} />}
    </WeddingShell>
  );
}

function DeliveriesView({ w }: { w: WeddingDetail }) {
  const { data, isLoading, isError, refetch } = useDeliveries(w.id);

  if (isLoading) return <Skeleton className="h-96 w-full rounded-[18px]" />;
  if (isError || !data)
    return (
      <Panel>
        <EmptyState
          title="No se han podido cargar las entregas"
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              Reintentar
            </Button>
          }
        />
      </Panel>
    );
  return (
    <>
      <p className="text-muted-foreground max-w-3xl text-sm">
        Los novios entregan cada cosa desde su app antes de la fecha límite. Lo
        que cambie después sale aquí hasta que{' '}
        {data.canAcknowledge ? 'lo marquéis como visto' : 'la finca lo ve'}.
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {byPriority(data.items).map((d) => (
          <DeliveryPanel key={d.kind} w={w} data={data} d={d} />
        ))}
      </div>
    </>
  );
}

function DeliveryPanel({
  w,
  data,
  d,
}: {
  w: WeddingDetail;
  data: Deliveries;
  d: Delivery;
}) {
  const act = useDeliveryAction(w.id);
  const [editing, setEditing] = useState(false);
  const label = KIND_LABEL[d.kind];
  const { done, total, missing } = d.progress;
  const meta = statusMeta({ ...d, changes: d.changes.length, missing });
  const noBabies = d.kind === 'MENUS' || d.kind === 'TABLES';
  // Al entregar o reabrir desaparece el botón pulsado: el foco, a la tarjeta.
  const card = useRef<HTMLDivElement>(null);
  const focusCard = () => card.current?.focus();
  // Lo que ya había leído quien intenta darlo por visto, por si llega algo más.
  const [read, setRead] = useState<Set<string> | null>(null);
  const empty =
    total === 0 || ((d.kind === 'MENUS' || d.kind === 'TABLES') && done === 0);

  return (
    <div ref={card} tabIndex={-1} className="rounded-[18px]">
      <Panel
        title={label}
        action={
          <Pill tone={meta.tone} className={cn(meta.alert && alertPill)}>
            {meta.label}
          </Pill>
        }
      >
        <div className="flex flex-col gap-1 text-sm">
          <div>
            {total
              ? `${done} de ${total} ${PROGRESS[d.kind]}${noBabies ? ' (sin contar bebés)' : ''}`
              : 'Aún no hay invitados'}
          </div>
          <div className="flex flex-wrap items-center gap-x-1">
            <span
              className={
                d.status === 'LATE'
                  ? 'text-destructive font-semibold'
                  : 'text-muted-foreground'
              }
            >
              {d.deliveredAt
                ? `Entregado el ${formatDateTime(d.deliveredAt)}${d.deliveredBy ? ` por ${d.deliveredBy}` : ''}`
                : deadlineText(d.dueDate)}
            </span>
            {data.canSetDeadlines && !d.deliveredAt && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setEditing(true)}
                aria-label={`Cambiar la fecha límite de ${label.toLowerCase()}`}
              >
                <Pencil /> Cambiar
              </Button>
            )}
          </div>
          {d.reopened && (
            <div className="text-muted-foreground">
              Se entregó y se ha reabierto para cambiar algo.
            </div>
          )}
        </div>

        {d.changes.length > 0 && (
          <div className="bg-warning-soft flex flex-col gap-3 rounded-xl p-4">
            <h3 className="text-sm font-bold">
              {d.acknowledgedAt
                ? `Ha cambiado desde el ${formatDateTime(d.acknowledgedAt)}`
                : 'Ha cambiado después de entregarlo'}
            </h3>
            <ChangeList kind={d.kind} changes={d.changes} read={read} />
            {data.canAcknowledge ? (
              <Button
                className="self-start"
                disabled={act.isPending}
                aria-label={`Marcar como vistos los cambios de ${label.toLowerCase()}`}
                onClick={() => {
                  const seen = new Set(d.changes.map(changeKey));
                  act.mutate(
                    {
                      type: 'acknowledge',
                      kind: d.kind,
                      revision: d.revision,
                    },
                    {
                      onSuccess: () => {
                        setRead(null);
                        focusCard();
                      },
                      onError: () => setRead(seen),
                    },
                  );
                }}
              >
                <Check /> Marcar como visto
              </Button>
            ) : (
              <p className="text-body text-sm">
                La finca todavía no lo ha visto.
              </p>
            )}
          </div>
        )}
        {!d.changes.length && d.acknowledgedAt && (
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <Eye className="size-4 flex-none" />
            <span>
              {d.acknowledgedBy ?? 'La finca'} vio los últimos cambios el{' '}
              {formatDateTime(d.acknowledgedAt)}
            </span>
          </div>
        )}

        {data.canDeliver && !d.deliveredAt && empty && (
          <p className="text-muted-foreground text-sm">
            {total === 0
              ? 'Añadid invitados para poder entregarlo.'
              : d.kind === 'MENUS'
                ? 'Para entregarlo, alguien tiene que tener menú.'
                : 'Para entregarlo, alguien tiene que tener mesa.'}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {data.canDeliver && !d.deliveredAt && missing > 0 && !empty && (
            <ConfirmDialog
              trigger={
                <Button
                  disabled={act.isPending}
                  aria-label={`Entregar ${label.toLowerCase()}`}
                >
                  <Send /> Entregar
                </Button>
              }
              title={`¿Entregar ${label.toLowerCase()} con cosas pendientes?`}
              description={`${missing === 1 ? 'Falta 1 persona' : `Faltan ${missing} personas`} por resolver. Se puede entregar así: lo que se complete después le sale a la finca como cambio.`}
              destructiveLabel="Entregar"
              isPending={act.isPending}
              onConfirm={() =>
                act.mutate(
                  { type: 'deliver', kind: d.kind },
                  { onSuccess: focusCard },
                )
              }
            />
          )}
          {data.canDeliver && !d.deliveredAt && (missing === 0 || empty) && (
            <Button
              disabled={act.isPending || empty}
              onClick={() =>
                act.mutate(
                  { type: 'deliver', kind: d.kind },
                  { onSuccess: focusCard },
                )
              }
              aria-label={`Entregar ${label.toLowerCase()}`}
            >
              <Send /> Entregar
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to={`/bodas/${w.id}/${LINK[d.kind].path}`}>
              {LINK[d.kind].label}
            </Link>
          </Button>
          {data.canDeliver && d.deliveredAt && (
            <Button
              variant="ghost"
              disabled={act.isPending}
              onClick={() =>
                act.mutate(
                  { type: 'reopen', kind: d.kind },
                  { onSuccess: focusCard },
                )
              }
              aria-label={`Reabrir ${label.toLowerCase()}`}
            >
              <RotateCcw /> Reabrir
            </Button>
          )}
        </div>

        {editing && (
          <DueDateDialog
            label={label}
            d={d}
            max={data.weddingDate}
            pending={act.isPending}
            onClose={() => {
              setEditing(false);
              setTimeout(focusCard);
            }}
            onSave={(dueDate) =>
              act.mutate(
                { type: 'dueDate', kind: d.kind, dueDate },
                {
                  onSuccess: () => {
                    setEditing(false);
                    setTimeout(focusCard);
                  },
                },
              )
            }
          />
        )}
      </Panel>
    </div>
  );
}

const changeKey = (c: DeliveryChange) =>
  JSON.stringify([c.guestId, c.before, c.after]);

/** Con más filas que estas, se pliega. */
const SHORT = 6;
/** Varios con el mismo cambio van juntos: "26 personas: Olivar → Vegetariano". */
const TOGETHER = 3;

/** Lo nuevo arriba y lo que deja de hacer falta al final. */
function groupChanges(
  kind: DeliveryKind,
  changes: DeliveryChange[],
  isNew: (c: DeliveryChange) => boolean,
): DeliveryChange[][] {
  const groups = new Map<string, DeliveryChange[]>();
  for (const c of changes) {
    // Las alergias, y quien las tiene, siempre de una en una.
    const alone = kind === 'ALLERGIES' || !!c.diet || isNew(c);
    const key = alone ? changeKey(c) : JSON.stringify([c.before, c.after]);
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const rank = (g: DeliveryChange[]) =>
    isNew(g[0]) ? 0 : g[0].type === 'REMOVED' ? 3 : g[0].diet ? 1 : 2;
  return [...groups.values()]
    .flatMap((g) => (g.length >= TOGETHER ? [g] : g.map((c) => [c])))
    .sort((a, b) => rank(a) - rank(b));
}

function ChangeList({
  kind,
  changes,
  read,
}: {
  kind: DeliveryKind;
  changes: DeliveryChange[];
  read: Set<string> | null;
}) {
  const [all, setAll] = useState(false);
  const isNew = (c: DeliveryChange) => !!read && !read.has(changeKey(c));
  const groups = groupChanges(kind, changes, isNew);
  const shown = all ? groups : groups.slice(0, SHORT);
  return (
    <>
      <ul className="flex flex-col gap-3 text-sm">
        {shown.map((g) => (
          <li key={changeKey(g[0])}>
            {g.length > 1 ? (
              <span className="font-semibold">{g.length} personas</span>
            ) : (
              <>
                <span className="font-semibold">{g[0].label}</span>
                <span className="text-body">
                  {[g[0].group, g[0].table]
                    .filter(Boolean)
                    .map((x) => ` · ${x}`)}
                </span>
              </>
            )}
            {isNew(g[0]) && (
              <Pill tone="plum" className="ml-2">
                Acaba de llegar
              </Pill>
            )}
            <div>
              {g[0].before && <>Antes: {g[0].before} → </>}
              Ahora: <strong>{g[0].after}</strong>
            </div>
            {g.length > 1 && (
              <div className="text-body">
                {g.map((c) => c.label).join(', ')}
              </div>
            )}
            {g[0].diet && (
              <div className="text-destructive font-semibold">
                Ojo, alergias o dieta: {g[0].diet}
              </div>
            )}
          </li>
        ))}
      </ul>
      {groups.length > SHORT && (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all ? 'Ver menos' : `Ver los ${changes.length} cambios`}
        </Button>
      )}
    </>
  );
}

function DueDateDialog({
  label,
  d,
  max,
  pending,
  onClose,
  onSave,
}: {
  label: string;
  d: Delivery;
  max: string | null;
  pending: boolean;
  onClose: () => void;
  onSave: (dueDate: string | null) => void;
}) {
  const [value, setValue] = useState(d.dueDate ?? '');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (value) onSave(value);
  }
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Fecha límite · {label}</DialogTitle>
          <DialogDescription>
            Los novios la ven en su app, con un recordatorio cuando se acerca.
          </DialogDescription>
        </DialogHeader>
        <form id="due-date" onSubmit={submit}>
          <Field label="Entregar como tarde el">
            <Input
              type="date"
              required
              min={new Date().toLocaleDateString('sv-SE')}
              max={max ?? undefined}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className={fieldClass}
            />
          </Field>
        </form>
        <DialogFooter>
          {d.customDueDate && (
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => onSave(null)}
            >
              Volver al {formatDay(d.defaultDueDate)} (la habitual)
            </Button>
          )}
          <Button type="submit" form="due-date" disabled={pending}>
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
