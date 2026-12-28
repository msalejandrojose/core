import { MailPlus, Plus, UserMinus, X } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useOutletContext } from 'react-router-dom';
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
import { cn } from '@/lib/utils';
import { useWeddings } from '../api';
import { selectClass } from '../catering/dialogs';
import {
  Avatar,
  EmptyState,
  fieldClass,
  PageTitle,
  Panel,
  Pill,
} from '../components/kit';
import { formatDateTime, formatDay, initials } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { Field } from '../pages/NewWeddingPage';
import {
  permissionRows,
  PLATFORM_ADMIN,
  PLATFORM_ADMIN_ROLE,
  useChangeTeamRole,
  useInviteTeamMember,
  useRemoveTeamMember,
  useResendTeamInvite,
  useTeam,
  useTeamWedding,
  type TeamMember,
  type TeamRole,
  type TeamRoleCode,
} from './api';

/**
 * Equipo y permisos (pantalla del prototipo): quién trabaja en la empresa
 * organizadora, con qué rol, qué puede tocar y qué bodas lleva.
 */
export function TeamPage() {
  const { ctx, view } = useOutletContext<BodasOutletContext>();
  const allowed = view === 'PLANNER' && ctx.permissions.areas.team !== 'NONE';
  const { data, isLoading } = useTeam(allowed);
  const [selected, setSelected] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);

  if (!allowed) return <Navigate to="/bodas" replace />;

  const members = data?.members ?? [];
  const current =
    members.find((m) => m.id === selected) ??
    members.find((m) => m.id === ctx.user.id) ??
    members[0];
  const pending = members.filter((m) => m.pending);

  return (
    <>
      <PageTitle
        title="Equipo y permisos"
        subtitle="Quién administra Unaly y qué bodas lleva. Las fincas y los novios entran desde su finca y su boda."
        actions={
          data?.canManage && (
            <Button onClick={() => setInviting(true)}>
              <Plus /> Invitar persona
            </Button>
          )
        }
      />
      {isLoading ? (
        <Skeleton className="h-96 w-full rounded-[18px]" />
      ) : !members.length || !data ? (
        <Panel>
          <EmptyState title="Todavía no hay nadie en el equipo" />
        </Panel>
      ) : (
        <div className="flex flex-wrap items-start gap-5">
          <section
            aria-label="Personas"
            className="bg-card min-w-0 flex-[1_1_320px] overflow-hidden rounded-[18px] border"
          >
            <ul>
              {members.map((m) => {
                const on = current?.id === m.id;
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      aria-current={on}
                      onClick={() => setSelected(m.id)}
                      className={cn(
                        'dark:border-border flex min-h-16 w-full items-center gap-3 border-b border-[#F1EEEA] px-5 py-3.5 text-left',
                        on
                          ? 'bg-primary-soft/60 shadow-[inset_3px_0_0_var(--color-primary)]'
                          : 'hover:bg-secondary/50',
                      )}
                    >
                      <Avatar text={initials(m.name)} className="size-10" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold">
                          {m.name}
                          {m.id === ctx.user.id && (
                            <span className="text-muted-foreground font-medium">
                              {' '}
                              (tú)
                            </span>
                          )}
                        </span>
                        <span className="text-muted-foreground block text-[13px]">
                          {roleName(data.roles, m.role)}
                          {isRetired(data.roles, m.role) && ' · sin acceso'}
                          {m.pending && ' · invitación pendiente'}
                          {!m.isActive && ' · desactivada'}
                        </span>
                      </span>
                      <span className="flex-none text-right">
                        <span className="block font-extrabold">
                          {m.weddings.length}
                        </span>
                        <span className="text-muted-foreground block text-xs">
                          {m.weddings.length === 1 ? 'boda' : 'bodas'}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="text-muted-foreground bg-secondary/40 px-5 py-3.5 text-[13px]">
              {pending.length === 0
                ? 'Sin invitaciones pendientes'
                : `${pending.length} ${pending.length === 1 ? 'invitación pendiente' : 'invitaciones pendientes'} · ${pending
                    .map((m) => m.email)
                    .join(', ')}`}
            </div>
          </section>
          {current && (
            <MemberCard
              key={current.id}
              member={current}
              roles={data.roles}
              canManage={data.canManage}
            />
          )}
        </div>
      )}
      {inviting && data && (
        <InviteDialog roles={data.roles} onClose={() => setInviting(false)} />
      )}
    </>
  );
}

function roleName(roles: TeamRole[], code: TeamMember['role']) {
  if (code === PLATFORM_ADMIN) return PLATFORM_ADMIN_ROLE.name;
  return roles.find((r) => r.code === code)?.name ?? code;
}

/** Tiene un rol que ya no se usa: no entra hasta que le den otro. */
const isRetired = (roles: TeamRole[], code: TeamMember['role']) =>
  roles.some((r) => r.code === code && !r.active);

const tone = (v: string) =>
  v === 'No' ? 'neutral' : /ver|leer/i.test(v) ? 'blue' : 'green';

function MemberCard({
  member: m,
  roles,
  canManage,
}: {
  member: TeamMember;
  roles: TeamRole[];
  canManage: boolean;
}) {
  const changeRole = useChangeTeamRole();
  const remove = useRemoveTeamMember();
  const resend = useResendTeamInvite();
  const role =
    m.role === PLATFORM_ADMIN
      ? PLATFORM_ADMIN_ROLE
      : (roles.find((r) => r.code === m.role) ?? PLATFORM_ADMIN_ROLE);
  const onlyOwn = !role.allWeddings;
  const retired = isRetired(roles, m.role);
  // Con un solo rol no hay nada que elegir.
  const options = roles.filter((r) => r.active || r.code === m.role);

  return (
    <section
      aria-label={`Ficha de ${m.name}`}
      className="bg-card flex min-w-0 flex-[2_1_480px] flex-col gap-6 rounded-[18px] border p-6"
    >
      <div className="flex flex-wrap items-center gap-4">
        <Avatar text={initials(m.name)} className="size-16 text-xl" />
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-extrabold tracking-[-0.02em]">
            {m.name}
          </h2>
          <div className="text-muted-foreground text-sm">
            {m.email} ·{' '}
            {m.lastLoginAt
              ? `último acceso ${formatDateTime(m.lastLoginAt)}`
              : 'aún no ha entrado'}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          Rol
          {m.editable && options.length > 1 ? (
            <select
              className={cn(selectClass, 'w-52')}
              value={m.role}
              disabled={changeRole.isPending}
              onChange={(e) =>
                changeRole.mutate({
                  userId: m.id,
                  role: e.target.value as TeamRoleCode,
                })
              }
            >
              {options.map((r) => (
                <option key={r.code} value={r.code} disabled={!r.active}>
                  {r.name}
                </option>
              ))}
            </select>
          ) : (
            <Pill tone="plum">{role.name}</Pill>
          )}
        </label>
      </div>

      {retired ? (
        <p className="rounded-xl bg-[#FBF1DF] px-4 py-3 text-sm text-[#6B4A12]">
          El rol {role.name} ya no se usa, así que {m.name} no puede entrar.
          {canManage &&
            ' Hazle administrador, que ve y cambia todo, o quítale el acceso.'}
        </p>
      ) : (
        <div>
          <h3 className="mb-1 text-sm font-bold">Permisos</h3>
          <p className="text-muted-foreground mb-2 text-xs">
            {role.description}
          </p>
          <div className="dark:border-border overflow-hidden rounded-xl border border-[#F1EEEA]">
            {permissionRows(role).map((p) => (
              <div
                key={p.label}
                className="dark:border-border flex min-h-12 items-center justify-between gap-3 border-b border-[#F1EEEA] px-4 last:border-b-0"
              >
                <span className="text-sm">{p.label}</span>
                <Pill tone={tone(p.value)}>{p.value}</Pill>
              </div>
            ))}
          </div>
          <p className="text-muted-foreground mt-1.5 text-xs">
            Los permisos vienen del rol. Para un caso especial, ajústalos en{' '}
            <Link to="/roles" className="text-primary hover:underline">
              Ajustes avanzados › Roles
            </Link>
            .
          </p>
        </div>
      )}

      <MemberWeddings
        member={m}
        canManage={canManage && !retired}
        note={
          retired
            ? 'Las que coordinaba o en las que estaba.'
            : onlyOwn
              ? 'Con este rol solo ve estas bodas: las que coordina y en las que está en el equipo.'
              : 'Con este rol ve todas las bodas; aquí salen las que coordina o en las que está.'
        }
      />

      {canManage && m.editable && (
        <div className="flex flex-wrap gap-2 border-t pt-4">
          {m.pending && !retired && (
            <Button
              variant="outline"
              disabled={resend.isPending}
              onClick={() => resend.mutate(m.id)}
            >
              <MailPlus /> Reenviar enlace
            </Button>
          )}
          <ConfirmDialog
            trigger={
              <Button variant="ghost" className="text-destructive">
                <UserMinus /> Quitar acceso
              </Button>
            }
            title="¿Quitar el acceso?"
            description={`${m.name} dejará de entrar en Unaly como parte del equipo. Su cuenta y lo que ha hecho se conservan.`}
            destructiveLabel="Quitar acceso"
            isPending={remove.isPending}
            onConfirm={() => remove.mutate(m.id)}
          />
        </div>
      )}
    </section>
  );
}

function MemberWeddings({
  member: m,
  canManage,
  note,
}: {
  member: TeamMember;
  canManage: boolean;
  note: string;
}) {
  const toggle = useTeamWedding();
  const [adding, setAdding] = useState('');
  const today = new Date().toISOString().slice(0, 10);
  const { data } = useWeddings({ page: 1, limit: 100, from: today });
  const options = (data?.data ?? []).filter(
    (w) => !m.weddings.some((x) => x.id === w.id),
  );

  return (
    <div>
      <h3 className="mb-1 text-sm font-bold">Bodas que lleva</h3>
      <p className="text-muted-foreground mb-2 text-xs">{note}</p>
      {m.weddings.length === 0 ? (
        <div className="text-muted-foreground text-sm">No lleva bodas.</div>
      ) : (
        <ul>
          {m.weddings.map((w) => (
            <li
              key={w.id}
              className="dark:border-border flex min-h-11 items-center gap-3 border-t border-[#F1EEEA] py-2"
            >
              <Link
                to={`/bodas/${w.id}`}
                className="min-w-0 flex-1 hover:underline"
              >
                <span className="font-semibold">{w.title}</span>
                {w.venueName && (
                  <span className="text-muted-foreground text-[13px]">
                    {' '}
                    · {w.venueName}
                  </span>
                )}
              </Link>
              <Pill tone={w.coordinator ? 'plum' : 'neutral'}>
                {w.coordinator ? 'Coordina' : 'En el equipo'}
              </Pill>
              <span className="text-muted-foreground w-20 text-right text-[13px]">
                {formatDay(w.date)}
              </span>
              {canManage && !w.coordinator && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Sacar de ${w.title}`}
                  disabled={toggle.isPending}
                  onClick={() =>
                    toggle.mutate({ userId: m.id, weddingId: w.id, add: false })
                  }
                >
                  <X />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!adding) return;
            toggle.mutate(
              { userId: m.id, weddingId: adding, add: true },
              { onSuccess: () => setAdding('') },
            );
          }}
        >
          <select
            aria-label="Boda para añadir"
            className={cn(selectClass, 'min-w-60 flex-1')}
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
          >
            <option value="">Añadir a una próxima boda…</option>
            {options.map((w) => (
              <option key={w.id} value={w.id}>
                {w.title}
                {w.date ? ` · ${formatDay(w.date)}` : ''}
              </option>
            ))}
          </select>
          <Button
            type="submit"
            variant="outline"
            disabled={!adding || toggle.isPending}
          >
            <Plus /> Añadir
          </Button>
        </form>
      )}
      <p className="text-muted-foreground mt-2 text-xs">
        La coordinación principal se elige en la ficha de cada boda.
      </p>
    </div>
  );
}

function InviteDialog({
  roles,
  onClose,
}: {
  roles: TeamRole[];
  onClose: () => void;
}) {
  const invite = useInviteTeamMember();
  const offered = roles.filter((r) => r.active);
  const [f, setF] = useState({
    email: '',
    firstName: '',
    lastName: '',
    role: offered[0]?.code ?? ('organizador' as TeamRoleCode),
  });
  const role = roles.find((r) => r.code === f.role);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invitar al equipo</DialogTitle>
          <DialogDescription>
            Le llegará un email con un enlace para entrar, sin contraseña.
          </DialogDescription>
        </DialogHeader>
        <form
          id="team-invite"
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
              { onSuccess: onClose },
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
            {offered.length > 1 && (
              <Field label="Rol">
                <select
                  value={f.role}
                  onChange={(e) =>
                    setF({ ...f, role: e.target.value as TeamRoleCode })
                  }
                  className={selectClass}
                >
                  {offered.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {role && (
              <p className="text-muted-foreground mt-1.5 text-xs">
                {offered.length > 1
                  ? role.description
                  : 'Entrará como administrador: ve y cambia todas las bodas, el dinero, las fincas y el equipo.'}
              </p>
            )}
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="team-invite" disabled={invite.isPending}>
            {invite.isPending ? 'Enviando…' : 'Enviar invitación'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
