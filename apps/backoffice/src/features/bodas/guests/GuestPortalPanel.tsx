import { ExternalLink, Pencil, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Panel, Pill } from '../components/kit';
import { formatDateTime } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import {
  usePortal,
  useUpdatePortal,
  type Portal,
  type PortalPatch,
} from './api';

const TEXTS = [
  { key: 'dressCode', label: 'Cómo vestir' },
  { key: 'transport', label: 'Autobús y transporte' },
  { key: 'lodging', label: 'Dónde dormir' },
  { key: 'gifts', label: 'Regalo (solo lo ve quien ha confirmado)' },
  { key: 'other', label: 'Otras cosas' },
] as const;

/** Lo que ven los invitados en su enlace, además de confirmar. */
export function GuestPortalPanel({
  weddingId,
  send,
}: {
  weddingId: string;
  /** Mandar los detalles a los grupos en los que viene alguien. */
  send?: {
    count: number;
    /** De esos, a cuántos ya se les mandaron. */
    again: number;
    byEmail: boolean;
    pending: boolean;
    onClick: () => void;
  };
}) {
  const { view } = useOutletContext<BodasOutletContext>();
  // La finca no lleva los contactos de los invitados: tampoco su web.
  const { data } = usePortal(weddingId, view === 'PLANNER');
  const [editing, setEditing] = useState(false);
  if (!data) return null;

  const shown = data.moments.filter((m) => m.visible).length;
  const filled =
    TEXTS.filter((t) => data[t.key]).length + (data.contactPhone ? 1 : 0);
  const facts = [
    {
      label: 'Menú',
      on: data.showMenu,
      text: data.showMenu ? 'Lo ven' : 'Oculto',
      note: !data.menus
        ? 'Aún no hay menús'
        : data.withoutMenu
          ? `${data.withoutMenu} de ${data.attending} sin menú`
          : data.menusWithoutDishes
            ? `${data.menusWithoutDishes} de ${data.menus} sin platos`
            : null,
    },
    {
      label: 'Mesa',
      on: data.showTables,
      text: data.showTables ? 'La ven' : 'Oculta',
      note: !data.tables
        ? 'Aún no hay mesas'
        : data.withoutTable
          ? `${data.withoutTable} de ${data.attending} sin mesa`
          : null,
    },
    {
      label: 'Programa',
      on: shown > 0,
      text: `${shown} de ${data.moments.length} momentos`,
      note: null,
    },
    {
      label: 'Información',
      on: filled > 0,
      text: `${filled} de ${TEXTS.length + 1} apartados`,
      note: data.address ? null : 'La finca no tiene dirección',
    },
  ];

  return (
    <Panel title="Lo que ven los invitados">
      {data.isOver && (
        <p className="text-muted-foreground m-0 mb-4 text-sm">
          La boda ya ha pasado: los detalles se han retirado del enlace.
        </p>
      )}
      <dl className="m-0 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {facts.map((f) => (
          <div key={f.label} className="flex flex-col items-start gap-1.5">
            <dt className="text-[13px] font-semibold">{f.label}</dt>
            <dd className="m-0 flex flex-col items-start gap-1">
              <Pill tone={f.on ? 'green' : 'neutral'}>{f.text}</Pill>
              {f.note && (
                <span className="text-muted-foreground text-[13px]">
                  {f.note}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        {data.canEdit && (
          <EditDialog
            weddingId={weddingId}
            data={data}
            open={editing}
            onOpen={setEditing}
          />
        )}
        <Button variant="outline" asChild>
          <a href={data.previewUrl} target="_blank" rel="noreferrer">
            <ExternalLink /> Ver un ejemplo
          </a>
        </Button>
        {send && !data.isOver && <SendDetails {...send} />}
      </div>
    </Panel>
  );
}

function SendDetails({
  count,
  again,
  byEmail,
  pending,
  onClick,
}: {
  count: number;
  again: number;
  byEmail: boolean;
  pending: boolean;
  onClick: () => void;
}) {
  const groups = count === 1 ? '1 grupo' : `${count} grupos`;
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          disabled={pending}
          className="h-auto min-h-9 py-1.5 text-left whitespace-normal"
        >
          <Send /> Enviar los detalles a {groups}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Enviar los detalles a {groups}?</AlertDialogTitle>
          <AlertDialogDescription>
            {byEmail
              ? 'Sale ahora un email a cada grupo en el que viene alguien.'
              : 'Preparamos un WhatsApp para cada grupo en el que viene alguien: los envías tú.'}
            {again > 0 &&
              ` Ojo: ${again === 1 ? '1 ya lo recibió' : `${again} ya los recibieron`}.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onClick}>
            {byEmail ? 'Enviar los emails' : 'Preparar los mensajes'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function EditDialog({
  weddingId,
  data,
  open,
  onOpen,
}: {
  weddingId: string;
  data: Portal;
  open: boolean;
  onOpen: (open: boolean) => void;
}) {
  // Cerrar con algo escrito pregunta antes.
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState(false);
  const close = () => {
    setAsking(false);
    setDirty(false);
    onOpen(false);
  };
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (o) onOpen(true);
          else if (dirty) setAsking(true);
          else close();
        }}
      >
        <DialogTrigger asChild>
          <Button>
            <Pencil /> Editar
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Lo que ven los invitados</DialogTitle>
            <DialogDescription>
              En el mismo enlace con el que confirman. Lo que quede vacío no
              aparece; los novios también pueden cambiarlo.
            </DialogDescription>
          </DialogHeader>
          <EditForm
            weddingId={weddingId}
            data={data}
            onDirty={setDirty}
            onCancel={() => (dirty ? setAsking(true) : close())}
            onSaved={close}
          />
        </DialogContent>
      </Dialog>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Salir sin guardar?</AlertDialogTitle>
            <AlertDialogDescription>
              Se perderá lo que has cambiado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Seguir editando</AlertDialogCancel>
            <AlertDialogAction onClick={close}>
              Salir sin guardar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function EditForm({
  weddingId,
  data,
  onDirty,
  onCancel,
  onSaved,
}: {
  weddingId: string;
  data: Portal;
  onDirty: (dirty: boolean) => void;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const update = useUpdatePortal(weddingId);
  // Lo que había al abrir: solo se manda lo que se toca, y así no se pisa lo
  // que cambien los novios mientras tanto.
  const [before] = useState(data);
  const [f, change] = useState(data);
  const setF = (next: Portal) => {
    change(next);
    onDirty(true);
  };
  const text = (key: (typeof TEXTS)[number]['key'], value: string) =>
    setF({ ...f, [key]: value });

  function submit(e: FormEvent) {
    e.preventDefault();
    const body: PortalPatch = {};
    if (f.showMenu !== before.showMenu) body.showMenu = f.showMenu;
    if (f.showTables !== before.showTables) body.showTables = f.showTables;
    for (const k of [
      ...TEXTS.map((t) => t.key),
      'contactName',
      'contactPhone',
    ] as const)
      if ((f[k] ?? '') !== (before[k] ?? '')) body[k] = f[k];
    const moments = f.moments.filter(
      (m, i) => m.visible !== before.moments[i].visible,
    );
    if (moments.length)
      body.moments = moments.map(({ id, visible }) => ({ id, visible }));
    if (!Object.keys(body).length) onSaved();
    else update.mutate(body, { onSuccess: onSaved });
  }

  return (
    <form onSubmit={submit} className="flex min-w-0 flex-col gap-5">
      <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
        <legend className="p-0 text-sm font-bold">
          Quien ha confirmado ve
        </legend>
        <Check
          checked={f.showMenu}
          disabled={!data.menus && !f.showMenu}
          onChange={(showMenu) => setF({ ...f, showMenu })}
          note={data.menus ? undefined : 'aún no hay menús'}
        >
          Su menú, con alérgenos y sin precios
        </Check>
        <Check
          checked={f.showTables}
          disabled={!data.tables && !f.showTables}
          onChange={(showTables) => setF({ ...f, showTables })}
          note={data.tables ? undefined : 'aún no hay mesas'}
        >
          Su mesa
        </Check>
      </fieldset>
      <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
        <legend className="p-0 text-sm font-bold">Programa del día</legend>
        {f.moments.length === 0 && (
          <p className="text-muted-foreground m-0 text-sm">
            Aún no hay momentos en el cronograma.
          </p>
        )}
        {f.moments.map((m) => (
          <Check
            key={m.id}
            checked={m.visible}
            onChange={(visible) =>
              setF({
                ...f,
                moments: f.moments.map((x) =>
                  x.id === m.id ? { ...x, visible } : x,
                ),
              })
            }
            note={formatDateTime(m.startsAt)}
          >
            {m.title}
          </Check>
        ))}
      </fieldset>
      {TEXTS.map((t) => (
        <label
          key={t.key}
          className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold"
        >
          {t.label}
          <Textarea
            value={f[t.key] ?? ''}
            maxLength={1000}
            rows={2}
            onChange={(e) => text(t.key, e.target.value)}
            className="min-w-0 font-medium wrap-anywhere"
          />
        </label>
      ))}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
          A quién preguntar
          <Input
            value={f.contactName ?? ''}
            maxLength={160}
            onChange={(e) => setF({ ...f, contactName: e.target.value })}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
          Su teléfono
          <Input
            type="tel"
            pattern="[\s().\-]*\+?([\s().\-]*[0-9]){6,15}[\s().\-]*"
            title="Un teléfono, por ejemplo 600 111 222"
            value={f.contactPhone ?? ''}
            maxLength={30}
            required={!!f.contactName?.trim()}
            onChange={(e) => setF({ ...f, contactPhone: e.target.value })}
          />
        </label>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={update.isPending}>
          Guardar
        </Button>
      </DialogFooter>
    </form>
  );
}

function Check({
  checked,
  disabled,
  onChange,
  note,
  children,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
  note?: string;
  children: string;
}) {
  return (
    <label className="flex min-h-9 items-center gap-2.5 text-sm">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4"
      />
      <span>
        {children}
        {note && <span className="text-muted-foreground"> · {note}</span>}
      </span>
    </label>
  );
}
