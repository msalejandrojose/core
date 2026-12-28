import { CalendarDays, MapPin, Pencil, Send, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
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
import {
  useInviteCouple,
  useUpdateWedding,
  useVenues,
  useWedding,
  useWeddingPacks,
  useWeddingPlanners,
  type UpdateWeddingBody,
  type WeddingDetail,
  type WeddingStatus,
} from '../api';
import {
  EmptyState,
  fieldClass,
  Panel,
  Pill,
  Row,
  Stat,
  StatusPill,
} from '../components/kit';
import {
  daysUntil,
  formatDateTime,
  formatDay,
  formatDayLong,
  formatEuros,
  personName,
} from '../format';
import {
  centsToInput,
  eurosInput,
  parseEuros,
  useSuppliers,
} from '../finance/api';
import { AgentButtons } from '../assistant/AgentButton';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { canManageLegal } from '../legal/model';
import { TrashButton } from '../legal/TrashButton';
import { Field } from './NewWeddingPage';
import { WeddingTitle } from '../guests/WeddingTitle';

export function WeddingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { ctx, view } = useOutletContext<BodasOutletContext>();
  const { data: w, isLoading, isError } = useWedding(id);
  const canManage = view === 'PLANNER' && ctx.canManage;

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full rounded-[18px]" />
        <Skeleton className="h-64 w-full rounded-[18px]" />
      </div>
    );
  }
  if (isError || !w) {
    return (
      <Panel>
        <EmptyState
          title="No encontramos esta boda"
          action={
            <Button asChild variant="outline">
              <Link to="/bodas">Volver a bodas</Link>
            </Button>
          }
        >
          Puede que no exista o que no tengas acceso.
        </EmptyState>
      </Panel>
    );
  }

  return (
    <Detail
      w={w}
      canManage={canManage}
      canTrash={view === 'PLANNER' && canManageLegal(ctx)}
      isPlanner={view === 'PLANNER'}
    />
  );
}

function Detail({
  w,
  canManage,
  canTrash,
  isPlanner,
}: {
  w: WeddingDetail;
  canManage: boolean;
  canTrash: boolean;
  isPlanner: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const update = useUpdateWedding(w.id);
  const invite = useInviteCouple(w.id);
  const days = daysUntil(w.date);
  const prog = w.tasksTotal
    ? Math.round((w.tasksDone / w.tasksTotal) * 100)
    : null;
  const setStatus = (status: WeddingStatus) => update.mutate({ status });

  return (
    <>
      <WeddingTitle
        w={w}
        title="Resumen"
        actions={
          isPlanner && (
            <AgentButtons audience="PLANNER" placement="wedding" wedding={w} />
          )
        }
      />
      {w.dataErasedAt && (
        <p className="bg-secondary text-body rounded-2xl px-5 py-4 text-sm">
          Los datos de esta boda se borraron el {formatDay(w.dataErasedAt)}, al
          pasar el plazo de conservación. Quedan la ficha y las facturas.
        </p>
      )}

      <section className="bg-card flex flex-wrap items-start justify-between gap-6 rounded-[18px] border p-7">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <StatusPill status={w.status} />
            {w.pack && <Pill tone="plum">Pack {w.pack.name}</Pill>}
          </div>
          <div className="text-body flex flex-wrap gap-x-5 gap-y-2 text-[15px]">
            <span className="flex items-center gap-2">
              <CalendarDays size={16} className="text-muted-foreground" />
              {formatDayLong(w.date)}
            </span>
            <span className="flex items-center gap-2">
              <MapPin size={16} className="text-muted-foreground" />
              {w.venue ? (
                isPlanner ? (
                  <Link
                    to={`/fincas/${w.venue.id}`}
                    className="hover:text-primary hover:underline"
                  >
                    {w.venue.name}
                    {w.venue.city ? `, ${w.venue.city}` : ''}
                  </Link>
                ) : (
                  `${w.venue.name}${w.venue.city ? `, ${w.venue.city}` : ''}`
                )
              ) : (
                'Sin finca'
              )}
            </span>
            <span className="flex items-center gap-2">
              <UserRound size={16} className="text-muted-foreground" />
              {w.coordinator
                ? `Coordina ${personName(w.coordinator)}`
                : 'Sin coordinador'}
            </span>
          </div>
          {canManage && (
            <div className="mt-1 flex flex-wrap gap-2">
              <Button
                variant="outline"
                className="h-10 rounded-[10px]"
                onClick={() => setEditing(true)}
              >
                <Pencil /> Editar datos
              </Button>
              {w.status === 'INQUIRY' && (
                <Button
                  className="h-10 rounded-[10px]"
                  disabled={update.isPending}
                  onClick={() => setStatus('BOOKED')}
                >
                  Confirmar boda
                </Button>
              )}
              {w.status === 'BOOKED' && days !== null && days < 0 && (
                <Button
                  className="h-10 rounded-[10px]"
                  onClick={() => setStatus('CELEBRATED')}
                >
                  Marcar como celebrada
                </Button>
              )}
              {w.status === 'CELEBRATED' && (
                <Button
                  className="h-10 rounded-[10px]"
                  onClick={() => setStatus('CLOSED')}
                >
                  Cerrar boda
                </Button>
              )}
              {w.status === 'CANCELLED' && (
                <Button
                  variant="outline"
                  className="h-10 rounded-[10px]"
                  onClick={() => setStatus('INQUIRY')}
                >
                  Reabrir
                </Button>
              )}
              {(w.status === 'INQUIRY' || w.status === 'BOOKED') && (
                <ConfirmDialog
                  trigger={
                    <Button
                      variant="ghost"
                      className="text-primary h-10 rounded-[10px]"
                    >
                      Cancelar boda
                    </Button>
                  }
                  title="¿Cancelar esta boda?"
                  description="La fecha quedará libre en la finca. Podrás reabrirla después."
                  destructiveLabel="Cancelar boda"
                  isPending={update.isPending}
                  onConfirm={() => setStatus('CANCELLED')}
                />
              )}
              {canTrash && <TrashButton id={w.id} title={w.title} />}
            </div>
          )}
        </div>
        {days !== null && days >= 0 && w.status !== 'CANCELLED' && (
          <div className="bg-primary-soft text-primary flex min-w-[140px] flex-col items-center rounded-2xl px-6 py-4">
            <div className="text-[40px] leading-none font-extrabold tracking-[-0.03em]">
              {days}
            </div>
            <div className="mt-1 text-[13px] font-semibold">
              {days === 1 ? 'día para la boda' : 'días para la boda'}
            </div>
          </div>
        )}
      </section>

      <section
        aria-label="Cifras clave"
        className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4"
      >
        <Stat
          label="Invitados confirmados"
          value={
            w.guestsTotal ? (
              <>
                {w.guestsAttending}{' '}
                <span className="text-muted-foreground text-lg font-bold">
                  / {w.guestsTotal}
                </span>
              </>
            ) : (
              '—'
            )
          }
          hint={
            w.guestsTotal
              ? `${w.guestsPending} sin responder · ${w.guestsDeclined} no vienen`
              : w.estimatedGuests
                ? `Unos ${w.estimatedGuests} previstos`
                : 'Aún sin lista de invitados'
          }
        />
        {isPlanner && (
          <Stat
            label="Presupuesto de la pareja"
            value={formatEuros(w.budgetTargetCents)}
            hint={w.pack ? `Pack ${w.pack.name}` : 'Sin paquete'}
          />
        )}
        <Stat
          label="Preparación"
          value={prog === null ? '—' : `${prog}%`}
          hint={
            prog === null
              ? 'Sin tareas todavía'
              : `${w.tasksDone} de ${w.tasksTotal} tareas`
          }
        />
        <Stat
          label="Fecha en la finca"
          value={
            w.venueHold
              ? w.venueHold.status === 'BOOKED'
                ? 'Reservada'
                : 'Pre-reserva'
              : 'Sin reserva'
          }
          hint={
            w.venueHold?.status === 'HOLD' && w.venueHold.holdUntil
              ? `Hasta el ${formatDay(w.venueHold.holdUntil.slice(0, 10))}`
              : undefined
          }
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="Pareja"
          action={
            canManage && (w.contactEmail || w.couple.length > 0) ? (
              <Button
                variant="outline"
                size="sm"
                disabled={invite.isPending}
                onClick={() => invite.mutate(null)}
              >
                <Send />{' '}
                {w.couple.length
                  ? 'Reenviar acceso a la app'
                  : 'Invitar a su app'}
              </Button>
            ) : undefined
          }
        >
          <div className="flex flex-col">
            <Row label="Nombres">
              {w.partnerAName} y {w.partnerBName}
            </Row>
            <Row label="Email">{w.contactEmail ?? '—'}</Row>
            <Row label="Teléfono">{w.contactPhone ?? '—'}</Row>
            {isPlanner && (
              <Row label="Cómo nos conocieron">{w.leadSource ?? '—'}</Row>
            )}
            <Row label="Acceso a la app">
              {w.couple.length === 0
                ? 'Sin invitar'
                : w.couple
                    .map((c) =>
                      c.lastLoginAt
                        ? `${c.email} (entró ${formatDateTime(c.lastLoginAt)})`
                        : `${c.email} (invitación enviada, aún no ha entrado)`,
                    )
                    .join(', ')}
            </Row>
            <Row label="Fecha límite RSVP">
              {w.rsvpDeadline ? formatDay(w.rsvpDeadline) : '—'}
            </Row>
          </div>
        </Panel>

        <Panel title="Finca y catering">
          {w.venue ? (
            <div className="flex flex-col">
              <Row label="Finca">{w.venue.name}</Row>
              <Row label="Reserva de la fecha">
                {w.venueHold
                  ? w.venueHold.status === 'BOOKED'
                    ? 'Confirmada'
                    : 'Provisional'
                  : 'Sin pedir'}
              </Row>
              {w.spaceBookings.length === 0 ? (
                <Row label="Espacios">Se asignan en el cronograma del día</Row>
              ) : (
                w.spaceBookings.map((b) => (
                  <Row key={b.id} label={b.purpose}>
                    {b.spaceName} · {formatDateTime(b.startsAt)}
                  </Row>
                ))
              )}
              <Row label="Catering">{w.caterer?.name ?? 'Sin asignar'}</Row>
            </div>
          ) : (
            <div className="flex flex-col">
              <Row label="Finca">Todavía no tiene</Row>
              <Row label="Catering">{w.caterer?.name ?? 'Sin asignar'}</Row>
            </div>
          )}
        </Panel>
      </div>

      {(w.notes || canManage) && (
        <Panel title="Notas">
          <p className="text-body text-[15px] leading-relaxed whitespace-pre-wrap">
            {w.notes || 'Sin notas.'}
          </p>
        </Panel>
      )}

      {canManage && editing && (
        <EditWeddingDialog
          w={w}
          onOpenChange={setEditing}
          onSave={(body) =>
            update.mutate(body, { onSuccess: () => setEditing(false) })
          }
          isPending={update.isPending}
        />
      )}
    </>
  );
}

function EditWeddingDialog({
  w,
  onOpenChange,
  onSave,
  isPending,
}: {
  w: WeddingDetail;
  onOpenChange: (v: boolean) => void;
  onSave: (body: UpdateWeddingBody) => void;
  isPending: boolean;
}) {
  const { ctx } = useOutletContext<BodasOutletContext>();
  const venues = useVenues({ isActive: true });
  const packs = useWeddingPacks();
  const planners = useWeddingPlanners();
  const suppliers = useSuppliers({});
  // El que ya tiene sale aunque lo hayan dado de baja: si no, guardar otra
  // cosa se lo quitaría.
  const caterers = (suppliers.data ?? []).filter(
    (s) =>
      (s.category.code === 'catering' && s.isActive) || s.id === w.caterer?.id,
  );
  const initial = () => ({
    partnerAName: w.partnerAName,
    partnerBName: w.partnerBName,
    contactEmail: w.contactEmail ?? '',
    contactPhone: w.contactPhone ?? '',
    leadSource: w.leadSource ?? '',
    date: w.date ?? '',
    estimatedGuests: w.estimatedGuests?.toString() ?? '',
    venueId: w.venue?.id ?? '',
    catererId: w.caterer?.id ?? '',
    packId: w.pack?.id ?? '',
    budget: centsToInput(w.budgetTargetCents),
    coordinatorId: w.coordinator?.id ?? '',
    rsvpDeadline: w.rsvpDeadline ?? '',
    notes: w.notes ?? '',
  });
  const [f, setF] = useState(initial);
  const set = (k: keyof ReturnType<typeof initial>, v: string) =>
    setF((s) => ({ ...s, [k]: v }));
  const select =
    'border-input bg-card h-11 w-full rounded-[10px] border px-3 text-[15px]';

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Editar boda</DialogTitle>
          <DialogDescription>
            Si cambias la fecha o la finca, comprobamos que esté libre y movemos
            la reserva.
          </DialogDescription>
        </DialogHeader>
        <form
          id="edit-wedding"
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSave({
              partnerAName: f.partnerAName,
              partnerBName: f.partnerBName,
              contactEmail: f.contactEmail || null,
              contactPhone: f.contactPhone || null,
              leadSource: f.leadSource || null,
              date: f.date || null,
              estimatedGuests: f.estimatedGuests
                ? Number(f.estimatedGuests)
                : null,
              venueId: f.venueId || null,
              catererId: f.catererId || null,
              packId: f.packId || null,
              budgetTargetCents: parseEuros(f.budget),
              coordinatorId: f.coordinatorId || null,
              rsvpDeadline: f.rsvpDeadline || null,
              notes: f.notes || null,
            });
          }}
        >
          <Field label="Primera persona">
            <Input
              value={f.partnerAName}
              onChange={(e) => set('partnerAName', e.target.value)}
              className={fieldClass}
              required
            />
          </Field>
          <Field label="Segunda persona">
            <Input
              value={f.partnerBName}
              onChange={(e) => set('partnerBName', e.target.value)}
              className={fieldClass}
              required
            />
          </Field>
          <Field label="Email de contacto">
            <Input
              type="email"
              pattern="\S+@\S+\.\S+"
              title="Escribe el email completo, por ejemplo pareja@email.com"
              value={f.contactEmail}
              onChange={(e) => set('contactEmail', e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Teléfono">
            <Input
              type="tel"
              value={f.contactPhone}
              onChange={(e) => set('contactPhone', e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Fecha">
            <Input
              type="date"
              value={f.date}
              onChange={(e) => set('date', e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Invitados aproximados">
            <Input
              type="number"
              min={1}
              value={f.estimatedGuests}
              onChange={(e) => set('estimatedGuests', e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Finca">
            <select
              value={f.venueId}
              onChange={(e) => set('venueId', e.target.value)}
              className={select}
            >
              <option value="">Sin finca</option>
              {(venues.data ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={
              ctx.catererAccounts
                ? 'Catering (verá alergias y menús entregados)'
                : 'Catering'
            }
          >
            <select
              value={f.catererId}
              onChange={(e) => set('catererId', e.target.value)}
              className={select}
            >
              <option value="">Sin catering</option>
              {w.caterer && !caterers.length && (
                <option value={w.caterer.id}>{w.caterer.name}</option>
              )}
              {caterers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Coordinador">
            <select
              value={f.coordinatorId}
              onChange={(e) => set('coordinatorId', e.target.value)}
              className={select}
            >
              <option value="">Sin coordinador</option>
              {(planners.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {personName(p)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Paquete">
            <select
              value={f.packId}
              onChange={(e) => set('packId', e.target.value)}
              className={select}
            >
              <option value="">Sin paquete</option>
              {(packs.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Presupuesto de la pareja (€)">
            <Input
              {...eurosInput}
              value={f.budget}
              onChange={(e) => set('budget', e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Cómo nos conocieron">
            <Input
              value={f.leadSource}
              onChange={(e) => set('leadSource', e.target.value)}
              className={fieldClass}
            />
          </Field>
          <Field label="Fecha límite para responder (RSVP)">
            <Input
              type="date"
              max={f.date || undefined}
              value={f.rsvpDeadline}
              onChange={(e) => set('rsvpDeadline', e.target.value)}
              className={fieldClass}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Notas">
              <Textarea
                rows={4}
                value={f.notes}
                onChange={(e) => set('notes', e.target.value)}
                className="rounded-[10px] text-[15px]"
              />
            </Field>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="edit-wedding" disabled={isPending}>
            {isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
