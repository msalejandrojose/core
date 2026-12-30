import { Copy, Link2, MessageCircle, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { useUpdateWedding, type WeddingDetail } from '../api';
import { EmptyState, Panel, Pill, Segmented } from '../components/kit';
import { formatDateTime, formatDay } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import {
  useGuests,
  useRegenerateLink,
  type GuestGroup,
  type GuestList,
} from './api';
import {
  answerText,
  AWAITING,
  channelFor,
  groupState,
  GROUP_STATE,
  guestName,
  sideLabel,
  type Channel,
  type GroupState,
  type SendKind,
} from './model';
import { GroupMessageDialog } from './GroupMessageDialog';
import { GuestPortalPanel } from './GuestPortalPanel';
import { SendDialog } from './SendDialog';
import { WeddingShell } from './WeddingShell';

type Filter = 'all' | 'draft' | 'pending' | 'yes' | 'no';

const matches = (f: Filter, s: GroupState) =>
  f === 'all' ? true : f === 'pending' ? AWAITING.includes(s) : s === f;

export function InvitationsPage() {
  return (
    <WeddingShell section="Invitaciones">
      {(w) => <Invitations w={w} />}
    </WeddingShell>
  );
}

function Invitations({ w }: { w: WeddingDetail }) {
  const { data, isError, refetch } = useGuests(w.id);
  if (isError && !data) {
    return (
      <Panel>
        <EmptyState
          title="No hemos podido cargar las invitaciones"
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              Reintentar
            </Button>
          }
        >
          Revisa tu conexión e inténtalo de nuevo.
        </EmptyState>
      </Panel>
    );
  }
  if (!data) return <Skeleton className="h-96 w-full rounded-[18px]" />;
  if (!data.groups.length) {
    return (
      <>
        <Panel>
          <EmptyState title="Primero añade invitados">
            Las invitaciones se envían por grupos desde la lista de invitados.
          </EmptyState>
        </Panel>
        <GuestPortalPanel weddingId={w.id} />
      </>
    );
  }
  return <Funnel w={w} data={data} />;
}

function Funnel({ w, data }: { w: WeddingDetail; data: GuestList }) {
  const { ctx, view } = useOutletContext<BodasOutletContext>();
  const canManage = view === 'PLANNER' && ctx.canManage;
  const [filter, setFilter] = useState<Filter>('all');
  const whatsapp = data.canSeeContacts && data.canSeeDiets;
  const [channel, setChannel] = useState<Channel>(
    whatsapp ? 'WHATSAPP' : 'EMAIL',
  );
  const [selected, setSelected] = useState<string>(data.groups[0].id);
  /** Envío a varios, abierto con los grupos de ese momento. */
  const [bulk, setBulk] = useState<{
    kind: SendKind;
    groups: GuestGroup[];
  } | null>(null);
  /** El mensaje de un grupo, para verlo antes de mandarlo. */
  const [writing, setWriting] = useState<{
    kind: SendKind;
    group: GuestGroup;
  } | null>(null);
  const s = data.summary;

  const states = new Map(data.groups.map((g) => [g.id, groupState(g)]));
  const rows = data.groups.filter((g) => matches(filter, states.get(g.id)!));
  const drafts = data.groups.filter((g) => states.get(g.id) === 'draft');
  const pendings = data.groups.filter((g) =>
    AWAITING.includes(states.get(g.id)!),
  );
  const detail = data.groups.find((g) => g.id === selected) ?? data.groups[0];

  // También los que aún tienen a alguien sin responder.
  const coming = data.groups.filter((g) =>
    g.guests.some((x) => x.rsvpStatus === 'ATTENDING'),
  );

  const funnel = [
    { label: 'Grupos', value: s.groups },
    { label: 'Invitación enviada', value: s.groupsInvited },
    { label: 'Abierta', value: s.groupsOpened },
    { label: 'Han respondido', value: s.groupsResponded },
    { label: 'Personas que asisten', value: s.attending, of: s.guests },
  ];

  return (
    <>
      <section
        aria-label="Embudo de respuestas"
        className="grid grid-cols-2 gap-3 md:grid-cols-5"
      >
        {funnel.map((f) => {
          const total = f.of ?? s.groups;
          const pct = total ? Math.round((f.value / total) * 100) : 0;
          return (
            <div key={f.label} className="bg-card rounded-[18px] border p-4">
              <div className="text-muted-foreground text-[13px]">{f.label}</div>
              <div className="mt-1 text-[26px] font-extrabold">{f.value}</div>
              <div className="bg-secondary mt-2.5 h-1.5 rounded-full">
                <div
                  className="bg-primary h-1.5 rounded-full"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </section>

      <Panel title="La invitación">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold">
            Si tienen móvil y email, enviar por
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as Channel)}
              className="border-input bg-card h-11 w-full min-w-0 rounded-[10px] border px-3 text-base font-medium md:text-sm"
            >
              {whatsapp && (
                <option value="WHATSAPP">WhatsApp (lo envías tú)</option>
              )}
              <option value="EMAIL">Email (sale desde la plataforma)</option>
            </select>
          </label>
          <Deadline w={w} canEdit={canManage} />
          <div className="text-muted-foreground flex items-end text-[13px] leading-relaxed">
            Cada grupo tiene su enlace: confirman persona a persona, con
            alergias, autobús y acompañantes.
          </div>
        </div>
      </Panel>

      <GuestPortalPanel
        weddingId={w.id}
        send={
          data.canSend && coming.length > 0
            ? {
                count: coming.length,
                onClick: () => setBulk({ kind: 'details', groups: coming }),
              }
            : undefined
        }
      />

      <div className="flex flex-wrap items-start gap-5">
        <Panel padded={false} className="min-w-0 flex-[2_1_520px]">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
            <Segmented
              label="Filtrar invitaciones"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'Todas', count: data.groups.length },
                {
                  value: 'pending',
                  label: 'Sin responder',
                  count: pendings.length,
                },
                {
                  value: 'yes',
                  label: 'Asisten',
                  count: data.groups.filter((g) => states.get(g.id) === 'yes')
                    .length,
                },
                {
                  value: 'no',
                  label: 'No asisten',
                  count: data.groups.filter((g) => states.get(g.id) === 'no')
                    .length,
                },
                { value: 'draft', label: 'Sin enviar', count: drafts.length },
              ]}
            />
            {data.canSend && (
              <div className="flex flex-wrap gap-2 [&>button]:h-11">
                {drafts.length > 0 && (
                  <Button
                    size="sm"
                    onClick={() => setBulk({ kind: 'invite', groups: drafts })}
                  >
                    {drafts.length === 1
                      ? 'Enviar al que falta'
                      : `Enviar a los ${drafts.length} sin enviar`}
                  </Button>
                )}
                {pendings.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setBulk({ kind: 'remind', groups: pendings })
                    }
                  >
                    Pedir confirmación a {pendings.length} sin responder
                  </Button>
                )}
              </div>
            )}
          </div>
          <div className="relative overflow-x-auto">
            <table className="w-full border-collapse text-sm max-md:block md:min-w-[620px]">
              <thead className="max-md:hidden">
                <tr className="text-muted-foreground bg-background text-left text-xs">
                  <th className="px-5 py-3 font-medium">Invitación</th>
                  <th className="px-3 py-3 font-medium">Personas</th>
                  <th className="px-3 py-3 font-medium">Estado</th>
                  <th className="px-3 py-3 font-medium">Última actividad</th>
                  <th className="px-5 py-3">
                    <span className="sr-only">Acción</span>
                  </th>
                </tr>
              </thead>
              <tbody className="max-md:block">
                {rows.map((g) => {
                  const st = states.get(g.id)!;
                  const via = channelFor(g, channel, data);
                  const reminder = AWAITING.includes(st);
                  const waiting = st === 'draft' || reminder;
                  return (
                    <tr
                      key={g.id}
                      className={cn(
                        // En el móvil, cada grupo es una tarjeta: nada queda fuera.
                        'border-t max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-center',
                        g.id === detail.id && 'bg-primary-soft/50',
                      )}
                    >
                      <td className="px-5 py-2">
                        <button
                          type="button"
                          onClick={() => setSelected(g.id)}
                          className="min-h-11 text-left"
                        >
                          <span className="block font-semibold">{g.name}</span>
                          <span className="text-muted-foreground block text-xs">
                            {sideLabel(g.side, w.partnerAName, w.partnerBName)}{' '}
                            ·{' '}
                            {g.guests.length === 1
                              ? '1 persona'
                              : `${g.guests.length} personas`}
                          </span>
                        </button>
                      </td>
                      <td className="px-3 py-2 max-md:hidden">
                        {g.guests.length}
                      </td>
                      <td className="px-3 py-2">
                        <Pill tone={GROUP_STATE[st].tone}>
                          {GROUP_STATE[st].label}
                        </Pill>
                      </td>
                      <td className="text-muted-foreground px-3 py-2 text-[13px] max-md:hidden">
                        {lastActivity(g, data.canSeeContacts)}
                      </td>
                      <td className="px-5 py-2 max-md:col-span-2 max-md:pb-4 max-md:empty:hidden md:text-right">
                        {data.canSend && waiting && (via || whatsapp) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-primary h-11 max-md:w-full"
                            onClick={() => {
                              setSelected(g.id);
                              setWriting({
                                kind: reminder ? 'remind' : 'invite',
                                group: g,
                              });
                            }}
                          >
                            {reminder ? 'Pedir confirmación' : 'Enviar'}
                          </Button>
                        )}
                        {data.canSend && waiting && !via && !whatsapp && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-11 max-md:w-full"
                            asChild
                          >
                            <Link to={`/bodas/${w.id}/invitados`}>
                              Añadir email
                            </Link>
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length === 0 && (
              <EmptyState title="Ninguna invitación en este filtro" />
            )}
          </div>
        </Panel>

        <Detail
          key={detail.id}
          g={detail}
          state={states.get(detail.id)!}
          canEdit={data.canEdit}
          canSend={data.canSend}
          sees={data}
          weddingId={w.id}
          onSend={(kind) => setWriting({ kind, group: detail })}
        />
      </div>

      {bulk && (
        <SendDialog
          weddingId={w.id}
          kind={bulk.kind}
          groups={bulk.groups}
          prefer={channel}
          sees={data}
          onClose={() => setBulk(null)}
        />
      )}
      {writing && (
        <GroupMessageDialog
          key={writing.group.id}
          weddingId={w.id}
          group={writing.group}
          kind={writing.kind}
          prefer={channel}
          sees={data}
          onClose={() => setWriting(null)}
        />
      )}
    </>
  );
}

function lastActivity(g: GuestGroup, canSeeContacts: boolean): string {
  if (g.respondedAt) return `Respondió ${formatDateTime(g.respondedAt)}`;
  const l = g.lastInvitation;
  if (!l)
    return !canSeeContacts || g.contactPhone || g.contactEmail
      ? '—'
      : 'Falta móvil o email';
  if (l.openedAt) return `Abrió ${formatDateTime(l.openedAt)}`;
  if (l.sentAt)
    return `${l.isReminder ? 'Recordatorio' : 'Enviada'} ${formatDateTime(l.sentAt)}`;
  return '—';
}

function Deadline({ w, canEdit }: { w: WeddingDetail; canEdit: boolean }) {
  const update = useUpdateWedding(w.id);
  const value = w.rsvpDeadline ? w.rsvpDeadline.slice(0, 10) : '';
  const [tooLate, setTooLate] = useState(false);
  if (!canEdit) {
    return (
      <div className="flex flex-col gap-1.5 text-[13px] font-semibold">
        Fecha límite para responder
        <span className="text-body flex h-11 items-center text-sm font-medium">
          {value ? formatDay(value) : 'Sin fecha límite'}
        </span>
      </div>
    );
  }
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold">
      Fecha límite para responder
      <Input
        type="date"
        defaultValue={value}
        max={w.date?.slice(0, 10)}
        aria-invalid={tooLate}
        onBlur={(e) => {
          setTooLate(e.target.validity.rangeOverflow);
          if (!e.target.validity.valid) return;
          const next = e.target.value || null;
          if (next !== (value || null)) update.mutate({ rsvpDeadline: next });
        }}
        className="h-11 w-full min-w-0 rounded-[10px]"
      />
      {tooLate && (
        <span role="alert" className="text-destructive">
          Tiene que ser antes de la boda. No se ha guardado.
        </span>
      )}
    </label>
  );
}

function Detail({
  g,
  state,
  canEdit,
  canSend,
  sees,
  weddingId,
  onSend,
}: {
  g: GuestGroup;
  state: GroupState;
  canEdit: boolean;
  canSend: boolean;
  sees: Pick<GuestList, 'canSeeContacts' | 'canSeeDiets'>;
  weddingId: string;
  onSend: (kind: SendKind) => void;
}) {
  const regenerate = useRegenerateLink(weddingId);
  const whatsapp = sees.canSeeContacts && sees.canSeeDiets;
  const reminder = state !== 'draft';
  // A quien ya viene se le mandan los detalles; a quien no, nada.
  const kind = state === 'yes' ? 'details' : reminder ? 'remind' : 'invite';
  const label = {
    invite: 'Enviar la invitación',
    remind: 'Pedir confirmación',
    details: 'Enviar los detalles',
  }[kind];

  return (
    <aside
      aria-label="Detalle de la invitación"
      className="bg-card flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-[18px] border p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="m-0 text-xl font-extrabold tracking-[-0.02em]">
          {g.name}
        </h2>
        <Pill tone={GROUP_STATE[state].tone}>{GROUP_STATE[state].label}</Pill>
      </div>
      <div className="text-muted-foreground text-[13px]">
        {[g.contactName, g.contactPhone, g.contactEmail]
          .filter(Boolean)
          .join(' · ') ||
          (sees.canSeeContacts ? 'Sin datos de contacto' : null)}
        {!sees.canSeeContacts && (
          <div>Teléfono y email ocultos para tu rol</div>
        )}
      </div>
      <div className="bg-background rounded-xl px-3.5 py-1">
        {g.guests.map((x) => (
          <div
            key={x.id}
            className="flex justify-between gap-3 border-b py-2.5 text-sm last:border-b-0"
          >
            <span className="font-semibold">{guestName(x)}</span>
            <span className="text-muted-foreground text-right">
              {answerText(x)}
            </span>
          </div>
        ))}
        {g.guests.length === 0 && (
          <div className="text-muted-foreground py-2.5 text-sm">
            Sin personas
          </div>
        )}
      </div>
      {g.responseNote && (
        <p className="text-body m-0 text-sm italic">«{g.responseNote}»</p>
      )}
      <div className="text-muted-foreground text-[13px]">
        {g.invitationsSent
          ? `${g.invitationsSent} envío${g.invitationsSent > 1 ? 's' : ''} · ${lastActivity(g, sees.canSeeContacts)}`
          : 'Aún no se ha enviado'}
        {g.detailsSentAt &&
          ` · Detalles enviados el ${formatDateTime(g.detailsSentAt)}`}
      </div>
      {canSend &&
        state !== 'no' &&
        (whatsapp || !sees.canSeeContacts || g.contactEmail) && (
          <Button
            variant="outline"
            className="h-11"
            onClick={() => onSend(kind)}
          >
            <MessageCircle /> {label}
          </Button>
        )}
      {canEdit && g.rsvpUrl && (
        <div className="flex flex-wrap gap-1 [&>*]:h-11">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void navigator.clipboard.writeText(g.rsvpUrl!);
              toast.success('Enlace copiado');
            }}
          >
            <Copy /> Copiar enlace
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <a href={g.rsvpUrl} target="_blank" rel="noreferrer">
              <Link2 /> Ver lo que ven
            </a>
          </Button>
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="sm">
                <RefreshCw /> Cambiar enlace
              </Button>
            }
            title="¿Crear un enlace nuevo?"
            description="El enlace anterior dejará de funcionar. Úsalo si se reenvió a quien no debía."
            destructiveLabel="Cambiar enlace"
            isPending={regenerate.isPending}
            onConfirm={() => regenerate.mutate(g.id)}
          />
        </div>
      )}
    </aside>
  );
}

/** Varios WhatsApp a la vez: el navegador solo deja abrir uno por clic. */
