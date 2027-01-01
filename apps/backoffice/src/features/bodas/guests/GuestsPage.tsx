import {
  ClipboardList,
  FileSpreadsheet,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import type { WeddingDetail } from '../api';
import { EmptyState, Panel, Pill, Segmented, Stat } from '../components/kit';
import {
  useDeleteGroup,
  useDeleteGuest,
  useGuests,
  type Guest,
  type GuestGroup,
  type GuestList,
} from './api';
import { GroupDialog, GuestDialog, ImportDialog } from './dialogs';
import { FileImportDialog } from './FileImportDialog';
import { GroupMessageDialog } from './GroupMessageDialog';
import {
  AGE_LABEL,
  awaitsReply,
  dietsToConfirm,
  groupState,
  guestName,
  hasDiet,
  RSVP_META,
  sideLabel,
} from './model';
import { SendDialog } from './SendDialog';
import { WeddingShell } from './WeddingShell';

type Filter = 'all' | 'ATTENDING' | 'PENDING' | 'DECLINED' | 'diet';

export function GuestsPage() {
  return (
    <WeddingShell section="Lista de invitados">
      {(w) => <Guests w={w} />}
    </WeddingShell>
  );
}

function Guests({ w }: { w: WeddingDetail }) {
  const { data, isLoading } = useGuests(w.id);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [dialog, setDialog] = useState<
    | { kind: 'group'; group: GuestGroup | null }
    | { kind: 'guest'; group: GuestGroup; guest: Guest | null }
    | { kind: 'import' }
    | { kind: 'file' }
    | { kind: 'ask'; group: GuestGroup }
    | { kind: 'diets'; group: GuestGroup }
    | { kind: 'askAll'; groups: GuestGroup[] }
    | null
  >(null);

  if (isLoading || !data) {
    return <Skeleton className="h-96 w-full rounded-[18px]" />;
  }
  const s = data.summary;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Confirmados"
          value={
            <>
              {s.attending}{' '}
              <span className="text-muted-foreground text-lg font-bold">
                / {s.guests}
              </span>
            </>
          }
          hint={`${s.pending} sin responder · ${s.declined} no vienen`}
        />
        <Stat
          label="Niños y bebés"
          value={s.children + s.babies}
          hint={`${s.adults} adultos`}
        />
        <Stat
          label="Con alergias o dieta"
          value={data.canSeeDiets ? s.withDiet : '—'}
          hint={
            data.canSeeDiets
              ? s.dietToConfirm > 0
                ? `${s.dietToConfirm} sin confirmar por el invitado`
                : 'Entre los que vienen o no han respondido'
              : 'Tu rol no permite verlo'
          }
        />
        <Stat
          label="Autobús"
          value={s.needsBus}
          hint="Confirmados que lo usan"
        />
      </div>

      <GuestTable
        data={data}
        w={w}
        filter={filter}
        setFilter={setFilter}
        q={q}
        setQ={setQ}
        onNewGroup={() => setDialog({ kind: 'group', group: null })}
        onImport={() => setDialog({ kind: 'import' })}
        onFile={() => setDialog({ kind: 'file' })}
        onEditGroup={(group) => setDialog({ kind: 'group', group })}
        onGuest={(group, guest) => setDialog({ kind: 'guest', group, guest })}
        onAsk={(group) => setDialog({ kind: 'ask', group })}
        onAskDiets={(group) => setDialog({ kind: 'diets', group })}
        onAskAll={(groups) => setDialog({ kind: 'askAll', groups })}
      />

      {dialog?.kind === 'group' && (
        <GroupDialog
          weddingId={w.id}
          w={w}
          group={dialog.group}
          canSeeContacts={data.canSeeContacts}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'guest' && (
        <GuestDialog
          weddingId={w.id}
          group={dialog.group}
          guest={dialog.guest}
          sees={data}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'ask' && (
        <GroupMessageDialog
          weddingId={w.id}
          group={dialog.group}
          kind={groupState(dialog.group) === 'draft' ? 'invite' : 'remind'}
          sees={data}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'diets' && (
        <GroupMessageDialog
          weddingId={w.id}
          group={dialog.group}
          kind="diets"
          sees={data}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'askAll' && (
        <SendDialog
          weddingId={w.id}
          kind="remind"
          groups={dialog.groups}
          prefer={
            data.canSeeContacts && data.canSeeDiets ? 'WHATSAPP' : 'EMAIL'
          }
          sees={data}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'file' && (
        <FileImportDialog w={w} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'import' && (
        <ImportDialog weddingId={w.id} onClose={() => setDialog(null)} />
      )}
    </>
  );
}

function GuestTable({
  data,
  w,
  filter,
  setFilter,
  q,
  setQ,
  onNewGroup,
  onImport,
  onFile,
  onEditGroup,
  onGuest,
  onAsk,
  onAskDiets,
  onAskAll,
}: {
  data: GuestList;
  w: WeddingDetail;
  filter: Filter;
  setFilter: (f: Filter) => void;
  q: string;
  setQ: (q: string) => void;
  onNewGroup: () => void;
  onImport: () => void;
  onFile: () => void;
  onEditGroup: (g: GuestGroup) => void;
  onGuest: (g: GuestGroup, guest: Guest | null) => void;
  onAsk: (g: GuestGroup) => void;
  onAskDiets: (g: GuestGroup) => void;
  onAskAll: (groups: GuestGroup[]) => void;
}) {
  const removeGroup = useDeleteGroup(w.id);
  const removeGuest = useDeleteGuest(w.id);
  const all = data.groups.flatMap((g) => g.guests);
  const match = (x: Guest) =>
    filter === 'all'
      ? true
      : filter === 'diet'
        ? hasDiet(x)
        : x.rsvpStatus === filter;

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.groups
      .map((g) => ({
        g,
        guests: g.guests.filter(
          (x) =>
            match(x) &&
            (!needle ||
              guestName(x).toLowerCase().includes(needle) ||
              g.name.toLowerCase().includes(needle)),
        ),
      }))
      .filter(
        ({ g, guests }) =>
          guests.length > 0 ||
          (filter === 'all' && !q.trim() && g.guests.length === 0),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.groups, filter, q]);

  // Ya tienen la invitación y no han contestado.
  const silent = data.canSend ? data.groups.filter(awaitsReply) : [];

  const count = (f: Filter) =>
    all.filter((x) =>
      f === 'all' ? true : f === 'diet' ? hasDiet(x) : x.rsvpStatus === f,
    ).length;

  return (
    <Panel
      padded={false}
      title={`${data.summary.groups} grupos · ${data.summary.guests} invitados`}
      action={
        data.canEdit ? (
          <div className="flex flex-wrap gap-2">
            {silent.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onAskAll(silent)}
              >
                <MessageCircle /> Pedir confirmación a {silent.length}{' '}
                {silent.length === 1 ? 'grupo' : 'grupos'}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={onFile}>
              <FileSpreadsheet /> Subir un Excel
            </Button>
            <Button variant="outline" size="sm" onClick={onImport}>
              <ClipboardList /> Pegar una lista
            </Button>
            <Button size="sm" onClick={onNewGroup}>
              <Plus /> Añadir grupo
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-6">
        <Segmented
          label="Filtrar invitados"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'Todos', count: count('all') },
            { value: 'ATTENDING', label: 'Asisten', count: count('ATTENDING') },
            {
              value: 'PENDING',
              label: 'Sin responder',
              count: count('PENDING'),
            },
            {
              value: 'DECLINED',
              label: 'No asisten',
              count: count('DECLINED'),
            },
            ...(data.canSeeDiets
              ? [
                  {
                    value: 'diet' as const,
                    label: 'Con dieta',
                    count: count('diet'),
                  },
                ]
              : []),
          ]}
        />
        <label className="relative w-full sm:w-64">
          <span className="sr-only">Buscar invitado</span>
          <Search
            size={16}
            className="text-muted-foreground absolute top-1/2 left-3 -translate-y-1/2"
          />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre o familia"
            className="bg-card h-10 rounded-[10px] pl-9"
          />
        </label>
      </div>

      {data.groups.length === 0 ? (
        <EmptyState
          title="Aún no hay invitados"
          action={
            data.canEdit ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={onFile}>
                  <FileSpreadsheet /> Subir un Excel
                </Button>
                <Button variant="outline" onClick={onImport}>
                  Pegar una lista
                </Button>
                <Button variant="outline" onClick={onNewGroup}>
                  Añadir grupo
                </Button>
              </div>
            ) : undefined
          }
        >
          Añádelos por familias o grupos: cada grupo recibe su invitación y
          confirma con su propio enlace.
        </EmptyState>
      ) : groups.length === 0 ? (
        <EmptyState title="Nadie coincide con el filtro" />
      ) : (
        <div className="relative overflow-x-auto border-t">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <thead>
              <tr className="text-muted-foreground bg-background text-left text-xs">
                <th className="px-6 py-3 font-medium">Invitado</th>
                <th className="px-3 py-3 font-medium">Edad</th>
                <th className="px-3 py-3 font-medium">Respuesta</th>
                <th className="px-3 py-3 font-medium">Dieta y alergias</th>
                <th className="px-3 py-3 font-medium">Bus</th>
                <th className="px-6 py-3">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            {groups.map(({ g, guests }) => (
              <tbody key={g.id} className="border-t">
                <tr className="bg-background/60">
                  <td colSpan={6} className="px-6 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{g.name}</span>
                      <span className="text-muted-foreground text-xs">
                        {sideLabel(g.side, w.partnerAName, w.partnerBName)}
                        {g.allowedPlusOnes > 0 &&
                          ` · +${g.allowedPlusOnes} acompañante${g.allowedPlusOnes > 1 ? 's' : ''}`}
                        {g.contactPhone && ` · ${g.contactPhone}`}
                      </span>
                      {g.responseNote && (
                        <span className="text-body text-xs italic">
                          «{g.responseNote}»
                        </span>
                      )}
                      {data.canEdit && (
                        <span className="ml-auto flex flex-wrap gap-1">
                          {data.canSend &&
                            (awaitsReply(g) || groupState(g) === 'draft') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-primary"
                                onClick={() => onAsk(g)}
                              >
                                <MessageCircle />{' '}
                                {awaitsReply(g)
                                  ? 'Pedir confirmación'
                                  : 'Enviar invitación'}
                              </Button>
                            )}
                          {data.canSend && dietsToConfirm(g) && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-primary"
                              onClick={() => onAskDiets(g)}
                            >
                              <MessageCircle /> Que confirme sus alergias
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onGuest(g, null)}
                          >
                            <UserPlus /> Persona
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar ${g.name}`}
                            onClick={() => onEditGroup(g)}
                          >
                            <Pencil />
                          </Button>
                          {data.canDelete && (
                            <ConfirmDialog
                              trigger={
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Borrar ${g.name}`}
                                >
                                  <Trash2 />
                                </Button>
                              }
                              title={`¿Borrar ${g.name}?`}
                              description="Se borran el grupo, sus invitados y su enlace de confirmación."
                              destructiveLabel="Borrar"
                              isPending={removeGroup.isPending}
                              onConfirm={() => removeGroup.mutate(g.id)}
                            />
                          )}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
                {guests.map((x) => (
                  <tr
                    key={x.id}
                    className="border-t border-[#F1EEEA] dark:border-border"
                  >
                    <td className="px-6 py-2.5">
                      {data.canEdit ? (
                        <button
                          type="button"
                          onClick={() => onGuest(g, x)}
                          className="hover:text-primary min-h-9 text-left font-semibold"
                        >
                          {guestName(x)}
                        </button>
                      ) : (
                        <span className="font-semibold">{guestName(x)}</span>
                      )}
                      {x.isPlusOne && (
                        <span className="text-muted-foreground ml-2 text-xs">
                          acompañante
                        </span>
                      )}
                    </td>
                    <td className="text-body px-3 py-2.5">
                      {AGE_LABEL[x.ageGroup]}
                    </td>
                    <td className="px-3 py-2.5">
                      <Pill tone={RSVP_META[x.rsvpStatus].tone}>
                        {RSVP_META[x.rsvpStatus].label}
                      </Pill>
                    </td>
                    <td className="text-body px-3 py-2.5">
                      {!data.canSeeDiets ? (
                        <span className="text-muted-foreground">Oculto</span>
                      ) : (
                        x.dietSummary || (
                          <span className="text-muted-foreground">—</span>
                        )
                      )}
                      {x.dietToConfirm && (
                        <div className="text-warning text-xs font-semibold">
                          Sin confirmar por el invitado
                        </div>
                      )}
                    </td>
                    <td className="text-body px-3 py-2.5">
                      {x.needsBus ? 'Sí' : '—'}
                    </td>
                    <td className="px-6 py-2.5 text-right">
                      {data.canDelete && (
                        <ConfirmDialog
                          trigger={
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Quitar a ${guestName(x)}`}
                            >
                              <Trash2 />
                            </Button>
                          }
                          title={`¿Quitar a ${guestName(x)}?`}
                          destructiveLabel="Quitar"
                          isPending={removeGuest.isPending}
                          onConfirm={() => removeGuest.mutate(x.id)}
                        />
                      )}
                    </td>
                  </tr>
                ))}
                {g.guests.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="text-muted-foreground px-6 py-3 text-sm"
                    >
                      Sin personas todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </Panel>
  );
}
