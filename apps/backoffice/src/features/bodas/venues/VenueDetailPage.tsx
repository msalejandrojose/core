import { Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import {
  Link,
  useNavigate,
  useOutletContext,
  useParams,
  useSearchParams,
} from 'react-router-dom';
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
import { useAuthStore } from '@/store/auth.store';
import {
  useDeleteVenueSpace,
  useInviteVenueMember,
  useRemoveVenueMember,
  useSaveVenueSpace,
  useUpdateVenue,
  useVenue,
  useVenueMembers,
  useVenueSpaces,
  useWeddings,
  type VenueDetail,
  type VenueSpace,
} from '../api';
import {
  Avatar,
  EmptyState,
  fieldClass,
  PageTitle,
  Panel,
  Pill,
  Row,
  Segmented,
  StatusPill,
} from '../components/kit';
import { formatDateTime, formatDay, initials, personName } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { venueTabsInMenu } from '../layout/nav';
import { Field } from '../pages/NewWeddingPage';
import { AgendaPanel } from '../appointments/AgendaPanel';
import { CartaTab } from '../catering/CartaTab';
import { AvailabilityTab } from '../operations/AvailabilityTab';
import { StaffTab } from '../operations/StaffTab';
import { ReviewsTab } from '../surveys/ReviewsTab';
import { VenueFormDialog } from './VenueFormDialog';

type Tab =
  | 'ficha'
  | 'espacios'
  | 'disponibilidad'
  | 'carta'
  | 'personal'
  | 'resenas'
  | 'equipo'
  | 'bodas';

const TITLE: Record<Tab, string> = {
  ficha: 'Ficha',
  espacios: 'Espacios',
  disponibilidad: 'Disponibilidad',
  carta: 'Carta',
  personal: 'Personal',
  resenas: 'Reseñas',
  equipo: 'Accesos',
  bodas: 'Próximas bodas',
};

export function VenueDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { ctx, main, view } = useOutletContext<BodasOutletContext>();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab | null) ?? 'ficha';
  // Desde los primeros pasos se viene a marcar fechas, no a poner horario.
  const calendarFirst = params.get('ver') === 'calendario';
  const { data: venue, isLoading, isError } = useVenue(id);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-72 w-full rounded-[18px]" />
      </div>
    );
  }
  if (isError || !venue) {
    return (
      <Panel>
        <EmptyState title="No encontramos esta finca">
          Puede que no exista o que no tengas acceso.
        </EmptyState>
      </Panel>
    );
  }

  const membership = ctx.venues.find((v) => v.id === venue.id);
  const isPlanner = view === 'PLANNER';
  const canEdit =
    (isPlanner && ctx.canManage) || membership?.role === 'MANAGER';

  // Quien lleva solo esta finca tiene sus secciones en el menú, y su nombre en
  // la cabecera.
  const inMenu = venueTabsInMenu(ctx, main, venue.id);

  return (
    <>
      <PageTitle
        title={inMenu ? TITLE[tab] : venue.name}
        subtitle={
          (!inMenu || tab === 'ficha') &&
          [venue.city, venue.maxCapacity ? `Aforo ${venue.maxCapacity}` : null]
            .filter(Boolean)
            .join(' · ')
        }
        crumbs={
          isPlanner
            ? [{ label: 'Fincas', to: '/fincas' }, { label: venue.name }]
            : undefined
        }
        actions={
          <>
            {!venue.isActive && <Pill tone="neutral">De baja</Pill>}
            {!inMenu && canEdit && (
              <Button asChild variant="outline" className="h-11 rounded-xl">
                <Link to={`/presupuestos?finca=${venue.id}`}>Presupuestos</Link>
              </Button>
            )}
          </>
        }
      />
      {!inMenu && (
        <Segmented
          label="Secciones de la finca"
          value={tab}
          onChange={(t) =>
            setParams(t === 'ficha' ? {} : { tab: t }, { replace: true })
          }
          options={[
            { value: 'ficha', label: 'Ficha' },
            { value: 'espacios', label: 'Espacios', count: venue.spacesCount },
            { value: 'disponibilidad', label: 'Disponibilidad' },
            { value: 'carta', label: 'Carta' },
            { value: 'personal', label: 'Personal' },
            { value: 'resenas', label: 'Reseñas' },
            ...(canEdit
              ? [
                  {
                    value: 'equipo' as const,
                    label: 'Accesos',
                    count: venue.membersCount,
                  },
                ]
              : []),
            { value: 'bodas', label: 'Bodas', count: venue.upcomingWeddings },
          ]}
        />
      )}
      {tab === 'ficha' && (
        <VenueInfo
          venue={venue}
          canEdit={canEdit}
          isPlanner={isPlanner && ctx.canManage}
        />
      )}
      {tab === 'disponibilidad' && calendarFirst && (
        <AvailabilityTab venueId={venue.id} />
      )}
      {/* Quien lleva la finca lo tiene en Citas. */}
      {tab === 'disponibilidad' && canEdit && !membership && (
        <AgendaPanel type="venue" hostId={venue.id} />
      )}
      {tab === 'espacios' && (
        <VenueSpaces venueId={venue.id} canEdit={canEdit} />
      )}
      {tab === 'disponibilidad' && !calendarFirst && (
        <AvailabilityTab venueId={venue.id} />
      )}
      {tab === 'carta' && <CartaTab venueId={venue.id} canEdit={canEdit} />}
      {tab === 'personal' && <StaffTab venueId={venue.id} canEdit={canEdit} />}
      {tab === 'resenas' && <ReviewsTab venueId={venue.id} />}
      {tab === 'equipo' && canEdit && <VenueTeam venue={venue} />}
      {tab === 'bodas' && <VenueWeddings venueId={venue.id} />}
    </>
  );
}

// ── Ficha ────────────────────────────────────────────────────────────────

function VenueInfo({
  venue,
  canEdit,
  isPlanner,
}: {
  venue: VenueDetail;
  canEdit: boolean;
  isPlanner: boolean;
}) {
  const [params] = useSearchParams();
  // Desde los primeros pasos se llega con el formulario ya abierto.
  const [editing, setEditing] = useState(canEdit && params.has('editar'));
  const update = useUpdateVenue(venue.id);
  return (
    <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
      <Panel
        title="Datos de la finca"
        action={
          canEdit ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditing(true)}
            >
              <Pencil /> Editar
            </Button>
          ) : undefined
        }
      >
        <div className="flex flex-col">
          <Row label="Localidad">{venue.city ?? '—'}</Row>
          <Row label="Dirección">{venue.address ?? '—'}</Row>
          <Row label="Email de eventos">{venue.email ?? '—'}</Row>
          <Row label="Teléfono">{venue.phone ?? '—'}</Row>
          <Row label="Aforo máximo">{venue.maxCapacity ?? '—'}</Row>
          <Row label="Razón social">{venue.legalName ?? '—'}</Row>
          <Row label="CIF">{venue.taxId ?? '—'}</Row>
          {isPlanner && venue.commissionBps !== null && (
            <Row label="Comisión por boda">{venue.commissionBps / 100} %</Row>
          )}
        </div>
        {venue.description && (
          <p className="text-body border-t pt-4 text-[15px] leading-relaxed whitespace-pre-wrap">
            {venue.description}
          </p>
        )}
      </Panel>
      <Panel title="De un vistazo">
        <div className="flex flex-col">
          <Row label="Espacios activos">{venue.spacesCount}</Row>
          <Row label="Personas con acceso">{venue.membersCount}</Row>
          <Row label="Próximas bodas">{venue.upcomingWeddings}</Row>
          <Row label="Siguiente boda">
            {venue.nextWeddingDate ? formatDay(venue.nextWeddingDate) : '—'}
          </Row>
        </div>
        {isPlanner && (
          <div className="flex flex-wrap gap-2 border-t pt-4">
            {venue.isActive ? (
              <ConfirmDialog
                trigger={
                  <Button variant="ghost" className="text-primary">
                    Dar de baja
                  </Button>
                }
                title="¿Dar de baja la finca?"
                description="No aparecerá en el alta de bodas y su equipo dejará de tener acceso. Sus bodas se conservan."
                destructiveLabel="Dar de baja"
                isPending={update.isPending}
                onConfirm={() => update.mutate({ isActive: false })}
              />
            ) : (
              <Button
                variant="outline"
                onClick={() => update.mutate({ isActive: true })}
              >
                Reactivar
              </Button>
            )}
          </div>
        )}
      </Panel>
      <VenueFormDialog
        venue={venue}
        open={editing}
        onOpenChange={setEditing}
        isPending={update.isPending}
        canEditCommission={isPlanner && venue.commissionBps !== null}
        onSave={(body) =>
          update.mutate(body, { onSuccess: () => setEditing(false) })
        }
      />
    </div>
  );
}

// ── Espacios ─────────────────────────────────────────────────────────────

function VenueSpaces({
  venueId,
  canEdit,
}: {
  venueId: string;
  canEdit: boolean;
}) {
  const { data: spaces, isLoading } = useVenueSpaces(venueId);
  const save = useSaveVenueSpace(venueId);
  const remove = useDeleteVenueSpace(venueId);
  const [params] = useSearchParams();
  const [editing, setEditing] = useState<VenueSpace | 'new' | null>(
    canEdit && params.has('nuevo') ? 'new' : null,
  );

  return (
    <Panel
      title="Espacios"
      padded={false}
      action={
        canEdit ? (
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus /> Añadir espacio
          </Button>
        ) : undefined
      }
    >
      {isLoading ? (
        <div className="px-6 pb-6">
          <Skeleton className="h-24 w-full" />
        </div>
      ) : !spaces?.length ? (
        <EmptyState title="Aún no hay espacios">
          Añade el jardín, el salón, la capilla… para poder usarlos en el
          cronograma y el plano de mesas.
        </EmptyState>
      ) : (
        <ul className="divide-y border-t">
          {spaces.map((s) => (
            <li
              key={s.id}
              className="flex flex-wrap items-center gap-4 px-6 py-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold">{s.name}</span>
                  <Pill tone={s.isIndoor ? 'blue' : 'green'}>
                    {s.isIndoor ? 'Interior' : 'Exterior'}
                  </Pill>
                  {!s.isActive && <Pill tone="neutral">Desactivado</Pill>}
                </div>
                {s.description && (
                  <div className="text-muted-foreground mt-0.5 text-sm">
                    {s.description}
                  </div>
                )}
              </div>
              <div className="text-body flex gap-5 text-sm">
                <span>
                  <span className="text-muted-foreground">Sentados </span>
                  <strong>{s.seatedCapacity ?? '—'}</strong>
                </span>
                <span>
                  <span className="text-muted-foreground">De pie </span>
                  <strong>{s.standingCapacity ?? '—'}</strong>
                </span>
              </div>
              {canEdit && (
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar ${s.name}`}
                    onClick={() => setEditing(s)}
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
                    title={`¿Quitar ${s.name}?`}
                    description="Si ya se ha usado en alguna boda, lo desactivamos en vez de borrarlo."
                    destructiveLabel="Quitar"
                    isPending={remove.isPending}
                    onConfirm={() => remove.mutate(s.id)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <SpaceDialog
          space={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          isPending={save.isPending}
          onSave={(body) =>
            save.mutate(
              { id: editing === 'new' ? undefined : editing.id, body },
              { onSuccess: () => setEditing(null) },
            )
          }
        />
      )}
    </Panel>
  );
}

function SpaceDialog({
  space,
  onClose,
  onSave,
  isPending,
}: {
  space: VenueSpace | null;
  onClose: () => void;
  onSave: (body: {
    name: string;
    description: string | null;
    isIndoor: boolean;
    seatedCapacity: number | null;
    standingCapacity: number | null;
    isActive: boolean;
    sortOrder?: number;
  }) => void;
  isPending: boolean;
}) {
  const [f, setF] = useState({
    name: space?.name ?? '',
    description: space?.description ?? '',
    isIndoor: space?.isIndoor ?? false,
    seated: space?.seatedCapacity?.toString() ?? '',
    standing: space?.standingCapacity?.toString() ?? '',
    isActive: space?.isActive ?? true,
  });
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {space ? 'Editar espacio' : 'Nuevo espacio'}
          </DialogTitle>
          <DialogDescription>
            Jardín, salón, capilla, carpa… con su aforo.
          </DialogDescription>
        </DialogHeader>
        <form
          id="space-form"
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSave({
              name: f.name.trim(),
              description: f.description.trim() || null,
              isIndoor: f.isIndoor,
              seatedCapacity: f.seated ? Number(f.seated) : null,
              standingCapacity: f.standing ? Number(f.standing) : null,
              isActive: f.isActive,
            });
          }}
        >
          <div className="sm:col-span-2">
            <Field label="Nombre">
              <Input
                required
                autoFocus
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
                placeholder="Jardín de los olivos"
                className={fieldClass}
              />
            </Field>
          </div>
          <Field label="Aforo sentados">
            <Input
              type="number"
              min={0}
              value={f.seated}
              onChange={(e) => setF({ ...f, seated: e.target.value })}
              className={fieldClass}
            />
          </Field>
          <Field label="Aforo de pie">
            <Input
              type="number"
              min={0}
              value={f.standing}
              onChange={(e) => setF({ ...f, standing: e.target.value })}
              className={fieldClass}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Descripción">
              <Textarea
                rows={3}
                value={f.description}
                onChange={(e) => setF({ ...f, description: e.target.value })}
                className="rounded-[10px] text-[15px]"
              />
            </Field>
          </div>
          <label className="flex items-center gap-2.5 text-sm font-medium">
            <input
              type="checkbox"
              checked={f.isIndoor}
              onChange={(e) => setF({ ...f, isIndoor: e.target.checked })}
              className="accent-primary size-4"
            />
            Es interior
          </label>
          {space && (
            <label className="flex items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={f.isActive}
                onChange={(e) => setF({ ...f, isActive: e.target.checked })}
                className="accent-primary size-4"
              />
              Activo
            </label>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="space-form"
            disabled={isPending || !f.name.trim()}
          >
            {isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Accesos ───────────────────────────────────────────────────────────────

function VenueTeam({ venue }: { venue: VenueDetail }) {
  const me = useAuthStore((s) => s.user?.id);
  const { data: members, isLoading } = useVenueMembers(venue.id);
  const invite = useInviteVenueMember(venue.id);
  const remove = useRemoveVenueMember(venue.id);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    email: '',
    firstName: '',
    lastName: '',
    role: 'MANAGER' as 'MANAGER' | 'STAFF',
  });

  return (
    <Panel
      title="Personas con acceso al portal"
      padded={false}
      action={
        <Button size="sm" onClick={() => setOpen(true)}>
          <UserPlus /> Dar acceso
        </Button>
      }
    >
      <p className="text-muted-foreground -mt-2 px-6 text-sm">
        Ven las bodas de {venue.name}, sus espacios y fechas, sin los importes
        de las parejas. Entran con un enlace que les llega por email.
      </p>
      {isLoading ? (
        <div className="px-6 pb-6">
          <Skeleton className="h-20 w-full" />
        </div>
      ) : !members?.length ? (
        <EmptyState title="Nadie de la finca tiene acceso todavía" />
      ) : (
        <ul className="divide-y border-t">
          {members.map((m) => (
            <li
              key={m.userId}
              className="flex flex-wrap items-center gap-3 px-6 py-3.5"
            >
              <Avatar text={initials(personName(m))} />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{personName(m)}</div>
                <div className="text-muted-foreground text-sm">{m.email}</div>
              </div>
              <Pill tone={m.role === 'MANAGER' ? 'plum' : 'neutral'}>
                {m.role === 'MANAGER' ? 'Gerente' : 'Solo consulta'}
              </Pill>
              <span className="text-muted-foreground w-40 text-right text-xs">
                {m.lastLoginAt
                  ? `Entró ${formatDateTime(m.lastLoginAt)}`
                  : 'Aún no ha entrado'}
              </span>
              {m.userId !== me && (
                <ConfirmDialog
                  trigger={
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Quitar acceso a ${personName(m)}`}
                    >
                      <Trash2 />
                    </Button>
                  }
                  title="¿Quitar el acceso?"
                  description={`${personName(m)} dejará de ver el portal de ${venue.name}.`}
                  destructiveLabel="Quitar acceso"
                  isPending={remove.isPending}
                  onConfirm={() => remove.mutate(m.userId)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Dar acceso al portal</DialogTitle>
            <DialogDescription>
              Le enviaremos un email con un enlace para entrar.
            </DialogDescription>
          </DialogHeader>
          <form
            id="member-form"
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              invite.mutate(
                {
                  email: f.email.trim(),
                  firstName: f.firstName.trim() || null,
                  lastName: f.lastName.trim() || null,
                  role: f.role,
                },
                {
                  onSuccess: () => {
                    setOpen(false);
                    setF({
                      email: '',
                      firstName: '',
                      lastName: '',
                      role: 'MANAGER',
                    });
                  },
                },
              );
            }}
          >
            <div className="sm:col-span-2">
              <Field label="Email">
                <Input
                  type="email"
                  required
                  value={f.email}
                  onChange={(e) => setF({ ...f, email: e.target.value })}
                  className={fieldClass}
                />
              </Field>
            </div>
            <Field label="Nombre">
              <Input
                value={f.firstName}
                onChange={(e) => setF({ ...f, firstName: e.target.value })}
                className={fieldClass}
              />
            </Field>
            <Field label="Apellidos">
              <Input
                value={f.lastName}
                onChange={(e) => setF({ ...f, lastName: e.target.value })}
                className={fieldClass}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Rol">
                <select
                  value={f.role}
                  onChange={(e) =>
                    setF({ ...f, role: e.target.value as 'MANAGER' | 'STAFF' })
                  }
                  className="border-input bg-card h-11 w-full rounded-[10px] border px-3 text-[15px]"
                >
                  <option value="MANAGER">
                    Gerente: edita la ficha, los espacios y los accesos
                  </option>
                  <option value="STAFF">Solo consulta</option>
                </select>
              </Field>
            </div>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              form="member-form"
              disabled={invite.isPending}
            >
              {invite.isPending ? 'Enviando…' : 'Enviar acceso'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

// ── Bodas de la finca ────────────────────────────────────────────────────

function VenueWeddings({ venueId }: { venueId: string }) {
  const navigate = useNavigate();
  const [upcoming, setUpcoming] = useState(true);
  const today = new Date().toISOString().slice(0, 10);
  const { data, isLoading } = useWeddings({
    page: 1,
    limit: 50,
    venueId,
    ...(upcoming ? { from: today, status: ['INQUIRY', 'BOOKED'] } : {}),
  });
  const rows = data?.data ?? [];
  return (
    <Panel
      title="Bodas en esta finca"
      padded={false}
      action={
        <Segmented
          label="Qué bodas"
          value={upcoming ? 'next' : 'all'}
          onChange={(v) => setUpcoming(v === 'next')}
          options={[
            { value: 'next', label: 'Próximas' },
            { value: 'all', label: 'Todas' },
          ]}
        />
      }
    >
      {isLoading ? (
        <div className="px-6 pb-6">
          <Skeleton className="h-20 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={upcoming ? 'No hay bodas próximas' : 'Aún no hay bodas'}
        />
      ) : (
        <ul className="divide-y border-t">
          {rows.map((w) => (
            <li key={w.id}>
              <button
                type="button"
                onClick={() => navigate(`/bodas/${w.id}`)}
                className="hover:bg-background flex w-full flex-wrap items-center gap-3 px-6 py-3.5 text-left"
              >
                <Avatar text={initials(w.title)} />
                <span className="min-w-0 flex-1 font-semibold">{w.title}</span>
                <span className="text-body text-sm">{formatDay(w.date)}</span>
                <span className="text-muted-foreground w-28 text-right text-sm">
                  {w.guestsTotal
                    ? `${w.guestsAttending} / ${w.guestsTotal}`
                    : w.estimatedGuests
                      ? `~${w.estimatedGuests}`
                      : '—'}
                </span>
                <StatusPill status={w.status} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="border-t px-6 py-3 text-sm">
        <Link
          to="/bodas"
          className="text-primary font-semibold hover:underline"
        >
          Ver todas las bodas
        </Link>
      </div>
    </Panel>
  );
}
