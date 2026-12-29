import {
  Check,
  Eye,
  MessageCircle,
  Pencil,
  RotateCcw,
  Send,
} from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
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
import { cn } from '@/lib/utils';
import type { WeddingDetail } from '../api';
import { EmptyState, fieldClass, Panel, Pill } from '../components/kit';
import { MessageDialog } from '../components/MessageDialog';
import { openWhatsapp } from '../components/message';
import { daysUntil, formatDateTime, formatDay } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { WeddingShell } from '../guests/WeddingShell';
import { Field } from '../pages/NewWeddingPage';
import { ChangeList } from './ChangeList';
import {
  alertPill,
  byPriority,
  changeKey,
  deadlineText,
  KIND_LABEL,
  statusMeta,
  useDeliveries,
  useDeliveryAction,
  useDeliveryReminder,
  useSendDeliveryReminder,
  type Deliveries,
  type Delivery,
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
  const [asking, setAsking] = useState(false);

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
  const missing = data.items.filter((i) => !i.deliveredAt).length;
  const over = (daysUntil(data.weddingDate) ?? 0) < 0;
  return (
    <>
      <p className="text-muted-foreground max-w-3xl text-sm">
        Los novios entregan cada cosa desde su app antes de la fecha límite. Lo
        que cambie después sale aquí hasta que{' '}
        {data.canAcknowledge ? 'lo marquéis como visto' : 'la finca lo ve'}.
      </p>
      {data.canSetDeadlines && missing > 0 && !over && (
        <Button className="h-11 self-start" onClick={() => setAsking(true)}>
          <MessageCircle /> Recordar a los novios lo que falta
        </Button>
      )}
      {asking && (
        <ReminderDialog weddingId={w.id} onClose={() => setAsking(false)} />
      )}
      {data.dietsHidden && (
        <p className="bg-warning-soft max-w-3xl rounded-xl px-4 py-3 text-sm">
          Tu rol no permite ver las alergias: si cambian después de entregarlas,
          aquí no sale.
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {byPriority(data.items).map((d) => (
          <DeliveryPanel key={d.kind} w={w} data={data} d={d} />
        ))}
      </div>
    </>
  );
}

/** Lo que les falta, escrito para mandarlo por WhatsApp, por email o copiarlo. */
function ReminderDialog({
  weddingId,
  onClose,
}: {
  weddingId: string;
  onClose: () => void;
}) {
  const { ctx } = useOutletContext<BodasOutletContext>();
  const { data, isError, refetch } = useDeliveryReminder(weddingId);
  const send = useSendDeliveryReminder(weddingId);
  const people = data?.people ?? [];
  const emails = people.filter((p) => p.email);
  const chats = people.flatMap((p) =>
    p.whatsapp ? [{ name: p.name, phone: p.whatsapp }] : [],
  );
  const firstName = ctx.user.firstName?.trim();
  return (
    <MessageDialog
      title="Recordar a los novios lo que falta"
      text={data && [data.text, firstName].filter(Boolean).join('\n\n')}
      isError={isError}
      onRetry={() => void refetch()}
      whatsapp={chats.map(({ name, phone }) => ({
        label: `WhatsApp a ${name}`,
        onClick: (text) => openWhatsapp(phone, text),
      }))}
      email={
        emails.length
          ? {
              label:
                emails.length === 2
                  ? 'Email a los dos'
                  : `Email a ${emails[0].name}`,
              pending: send.isPending,
              onClick: (text) => send.mutate(text, { onSuccess: onClose }),
            }
          : undefined
      }
      note={
        data && !chats.length && !emails.length ? (
          <p className="text-muted-foreground m-0 text-[13px]">
            La ficha no tiene su móvil ni su email. Puedes copiar el mensaje.
          </p>
        ) : undefined
      }
      onClose={onClose}
    />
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
