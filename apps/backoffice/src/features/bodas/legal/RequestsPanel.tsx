import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { selectClass } from '../catering/dialogs';
import { fieldClass, Panel, Pill, Row } from '../components/kit';
import { daysUntil, formatDay } from '../format';
import { Field } from '../pages/NewWeddingPage';
import {
  useCreateDataRequest,
  useEraseFromRequest,
  useExportWedding,
  useGuestSearch,
  useRequestData,
  useResolveDataRequest,
  type DataRequest,
} from './api';
import { LegalDialog } from './dialogs';

const KIND: Record<DataRequest['kind'], string> = {
  ACCESS: 'Ver mis datos',
  RECTIFY: 'Corregir mis datos',
  ERASE: 'Borrar mis datos',
};

/** Peticiones de invitados y parejas sobre sus datos, con su plazo. */
export function RequestsPanel({ requests }: { requests: DataRequest[] }) {
  const [adding, setAdding] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const open = requests.filter((r) => r.status === 'OPEN');
  const closed = requests.filter((r) => r.status !== 'OPEN');
  return (
    <Panel
      title="Peticiones de datos"
      action={
        <div className="flex items-center gap-2">
          {open.length > 0 && (
            <Pill tone="plum">
              {open.length} {open.length === 1 ? 'abierta' : 'abiertas'}
            </Pill>
          )}
          <Button variant="outline" onClick={() => setAdding(true)}>
            <Plus /> Apuntar
          </Button>
        </div>
      }
    >
      <p className="text-muted-foreground -mt-2 text-[13px]">
        Un invitado o una pareja puede pedir ver, corregir o borrar sus datos.
        Hay un mes para responder.
      </p>
      {open.map((r) => (
        <OpenRequest key={r.id} request={r} />
      ))}
      {open.length === 0 && (
        <p className="text-muted-foreground border-t pt-4 text-sm">
          No hay peticiones por responder.
        </p>
      )}
      {closed.length > 0 && (
        <button
          type="button"
          className="text-primary min-h-10 self-start text-sm font-semibold hover:underline"
          aria-expanded={showClosed}
          onClick={() => setShowClosed(!showClosed)}
        >
          {showClosed
            ? 'Ocultar las cerradas'
            : `Ver las cerradas (${closed.length})`}
        </button>
      )}
      {showClosed &&
        closed.map((r) => (
          <div key={r.id} className="border-t pt-3 text-sm">
            <div className="font-semibold">
              {KIND[r.kind]} · {r.name}
            </div>
            <div className="text-muted-foreground text-[13px]">
              {r.status === 'REJECTED' ? 'Rechazada' : 'Atendida'} el{' '}
              {formatDay(r.resolvedAt)}. {r.resolution}
            </div>
          </div>
        ))}
      {adding && <AddRequestDialog onClose={() => setAdding(false)} />}
    </Panel>
  );
}

function OpenRequest({ request: r }: { request: DataRequest }) {
  const erase = useEraseFromRequest();
  const download = useExportWedding();
  const [viewing, setViewing] = useState(false);
  const [closing, setClosing] = useState(false);
  const late = (daysUntil(r.dueDate) ?? 0) < 0;
  return (
    <div className="bg-secondary/40 rounded-xl px-3.5 py-3">
      <div className="text-sm font-bold">
        {KIND[r.kind]} · {r.name}
      </div>
      <div className="text-muted-foreground mt-0.5 text-[13px]">
        {r.wedding && `Boda de ${r.wedding.title} · `}llegó el{' '}
        {formatDay(r.createdAt)} ·{' '}
        <span className={late ? 'text-destructive font-semibold' : undefined}>
          {late ? 'había que responder' : 'responder'} antes del{' '}
          {formatDay(r.dueDate)}
        </span>
        {r.email && (
          <>
            {' · '}
            <a
              href={`mailto:${encodeURIComponent(r.email)}`}
              className="text-primary break-all hover:underline"
            >
              {r.email}
            </a>
          </>
        )}
      </div>
      {r.message && (
        <p className="mt-1.5 text-sm break-words whitespace-pre-line">
          {r.message}
        </p>
      )}
      {r.kind === 'ERASE' && !r.guestId && r.wedding && (
        <p className="text-muted-foreground mt-1.5 text-[13px]">
          La pide la pareja. Para borrarlo todo, retira la boda desde su ficha y
          elimínala en la papelera.
        </p>
      )}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {r.kind === 'ERASE' && r.guestId && (
          <ConfirmDialog
            trigger={
              <Button disabled={erase.isPending}>Borrar y avisar</Button>
            }
            title={`¿Borrar los datos de ${r.name}?`}
            description={`Sale de la lista de invitados, con sus alergias, su menú y su mesa. No se puede deshacer.${r.email ? ` Se le avisa en ${r.email}.` : ' No dejó email: tendrás que avisarle tú.'}`}
            destructiveLabel="Borrar"
            isPending={erase.isPending}
            onConfirm={() => erase.mutate(r.id)}
          />
        )}
        {r.guestId && (
          <Button variant="outline" onClick={() => setViewing(true)}>
            Ver sus datos
          </Button>
        )}
        {!r.guestId && r.wedding && (
          <Button
            variant="outline"
            disabled={download.isPending}
            onClick={() => download.mutate(r.wedding!.id)}
          >
            Exportar la boda
          </Button>
        )}
        <Button variant="ghost" onClick={() => setClosing(true)}>
          Cerrar petición
        </Button>
      </div>
      {viewing && <DataDialog request={r} onClose={() => setViewing(false)} />}
      {closing && (
        <ResolveDialog request={r} onClose={() => setClosing(false)} />
      )}
    </div>
  );
}

function DataDialog({
  request,
  onClose,
}: {
  request: DataRequest;
  onClose: () => void;
}) {
  const { data, isLoading } = useRequestData(request.id);
  return (
    <LegalDialog
      title={`Datos de ${request.name}`}
      description="Todo lo que se guarda de esta persona, para responderle."
      onClose={onClose}
    >
      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : !data ? (
        <p className="text-sm">Ya no se guardan datos de esta persona.</p>
      ) : (
        <>
          <div>
            {data.fields.map((f) => (
              <Row key={f.label} label={f.label}>
                {f.value}
              </Row>
            ))}
          </div>
          <Button
            variant="outline"
            className="self-start"
            onClick={() =>
              void navigator.clipboard.writeText(
                data.fields.map((f) => `${f.label}: ${f.value}`).join('\n'),
              )
            }
          >
            Copiar para enviárselo
          </Button>
        </>
      )}
    </LegalDialog>
  );
}

function ResolveDialog({
  request,
  onClose,
}: {
  request: DataRequest;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<'DONE' | 'REJECTED'>('DONE');
  const [resolution, setResolution] = useState('');
  const resolve = useResolveDataRequest();
  function submit(e: FormEvent) {
    e.preventDefault();
    resolve.mutate(
      { id: request.id, status, resolution },
      { onSuccess: onClose },
    );
  }
  return (
    <LegalDialog
      title="Cerrar petición"
      description="Queda apuntado qué se hizo, por si hay que demostrarlo. No envía ningún email."
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Resultado">
          <select
            className={selectClass}
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
          >
            <option value="DONE">Atendida</option>
            <option value="REJECTED">Rechazada</option>
          </select>
        </Field>
        <Field
          label={status === 'DONE' ? 'Qué se ha hecho' : 'Por qué se rechaza'}
        >
          <Textarea
            required
            value={resolution}
            maxLength={1000}
            onChange={(e) => setResolution(e.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={resolve.isPending}>
            Cerrar petición
          </Button>
        </DialogFooter>
      </form>
    </LegalDialog>
  );
}

function AddRequestDialog({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<DataRequest['kind']>('ERASE');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [guest, setGuest] = useState<{ id: string; label: string } | null>(
    null,
  );
  const matches = useGuestSearch(guest ? '' : name).data ?? [];
  const create = useCreateDataRequest();
  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate(
      {
        kind,
        name,
        email: email || null,
        message: message || null,
        guestId: guest?.id ?? null,
      },
      { onSuccess: onClose },
    );
  }
  return (
    <LegalDialog
      title="Apuntar una petición"
      description="Para las que llegan por email o por teléfono. Los invitados también pueden hacerla desde su invitación."
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Qué pide">
          <select
            className={selectClass}
            value={kind}
            onChange={(e) => setKind(e.target.value as DataRequest['kind'])}
          >
            {(['ERASE', 'ACCESS', 'RECTIFY'] as const).map((k) => (
              <option key={k} value={k}>
                {KIND[k]}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex flex-col gap-2">
          <Field label="Quién lo pide">
            <Input
              required
              className={fieldClass}
              value={name}
              maxLength={200}
              onChange={(e) => {
                setName(e.target.value);
                setGuest(null);
              }}
            />
          </Field>
          {guest ? (
            <p className="text-success text-sm font-semibold">{guest.label}</p>
          ) : (
            matches.length > 0 && (
              <ul
                aria-label="Invitados con ese nombre"
                className="overflow-hidden rounded-xl border"
              >
                {matches.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      className="hover:bg-secondary/50 min-h-11 w-full px-3.5 text-left text-sm"
                      onClick={() => {
                        setName(m.name);
                        setGuest({
                          id: m.id,
                          label: `Invitado de ${m.weddingTitle}`,
                        });
                      }}
                    >
                      <strong>{m.name}</strong>, invitado de {m.weddingTitle}
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}
        </div>
        <Field label="Su email (opcional)">
          <Input
            type="email"
            className={fieldClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Notas (opcional)">
          <Textarea
            value={message}
            maxLength={2000}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={create.isPending}>
            Apuntar
          </Button>
        </DialogFooter>
      </form>
    </LegalDialog>
  );
}
