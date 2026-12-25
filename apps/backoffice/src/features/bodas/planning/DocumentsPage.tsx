import { Check, FileText, PenLine, Trash2, Upload, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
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
import type { WeddingDetail } from '../api';
import { selectClass } from '../catering/dialogs';
import { EmptyState, fieldClass, Panel, Pill } from '../components/kit';
import { formatDateTime, personName } from '../format';
import { WeddingShell } from '../guests/WeddingShell';
import { Field } from '../pages/NewWeddingPage';
import {
  KIND_LABEL,
  openDocument,
  useDeleteDocument,
  useDocuments,
  useSignDocument,
  useUpdateDocument,
  useUploadDocument,
  type DocumentKind,
  type WeddingDocument,
} from './api';

const size = (b: number) =>
  b > 1_000_000
    ? `${(b / 1_000_000).toFixed(1)} MB`
    : `${Math.max(1, Math.round(b / 1000))} KB`;

export function DocumentsPage() {
  return (
    <WeddingShell section="Documentos">{(w) => <Docs w={w} />}</WeddingShell>
  );
}

function Docs({ w }: { w: WeddingDetail }) {
  const { data, isLoading } = useDocuments(w.id);
  const [upload, setUpload] = useState(false);

  if (isLoading || !data)
    return <Skeleton className="h-96 w-full rounded-[18px]" />;

  const toSign = data.documents.filter((d) => d.mySignature === 'PENDING');

  return (
    <>
      {toSign.length > 0 && (
        <Panel title="Pendiente de tu firma">
          {toSign.map((d) => (
            <SignBox key={d.id} w={w} d={d} />
          ))}
        </Panel>
      )}
      <Panel
        padded={false}
        title="Documentos"
        action={
          data.canUpload && (
            <Button size="sm" onClick={() => setUpload(true)}>
              <Upload /> Subir
            </Button>
          )
        }
      >
        {data.documents.length === 0 ? (
          <EmptyState title="Sin documentos">
            Contrato, anexos, presupuestos firmados, plano… Todo lo de la boda
            en un sitio.
          </EmptyState>
        ) : (
          <ul className="pb-2">
            {data.documents.map((d) => (
              <DocRow
                key={d.id}
                w={w}
                d={d}
                canManageAll={data.canManage}
                canAskSignature={data.canRequestSignatures}
              />
            ))}
          </ul>
        )}
      </Panel>
      {upload && (
        <UploadDialog
          w={w}
          planner={data.canManage}
          canAskSignature={data.canRequestSignatures}
          onClose={() => setUpload(false)}
        />
      )}
    </>
  );
}

function DocRow({
  w,
  d,
  canManageAll,
  canAskSignature,
}: {
  w: WeddingDetail;
  d: WeddingDocument;
  canManageAll: boolean;
  canAskSignature: boolean;
}) {
  const update = useUpdateDocument(w.id);
  const remove = useDeleteDocument(w.id);
  const signed = d.signatures.filter((s) => s.status === 'SIGNED').length;
  return (
    <li className="dark:border-border flex flex-wrap items-center gap-3 border-t border-[#F1EEEA] px-6 py-3">
      <FileText className="text-primary size-5 flex-none" />
      <button
        type="button"
        className="flex min-w-0 flex-1 flex-col text-left"
        onClick={() => void openDocument(d.id)}
      >
        <span className="truncate font-semibold hover:underline">
          {d.title}
        </span>
        <span className="text-muted-foreground text-xs">
          {KIND_LABEL[d.kind]} · {size(d.file.sizeBytes)} ·{' '}
          {formatDateTime(d.createdAt)}
          {d.uploadedBy && ` · ${personName(d.uploadedBy)}`}
        </span>
      </button>
      {d.requiresSignature && (
        <Pill tone={signed === d.signatures.length ? 'green' : 'amber'}>
          {signed === d.signatures.length
            ? 'Firmado'
            : `Firmas ${signed}/${d.signatures.length}`}
        </Pill>
      )}
      {d.signatures.some((s) => s.status === 'DECLINED') && (
        <Pill tone="plum">Rechazado</Pill>
      )}
      {canManageAll && (
        <span className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={d.visibleToCouple}
              disabled={d.requiresSignature}
              onChange={(e) =>
                update.mutate({
                  id: d.id,
                  body: { visibleToCouple: e.target.checked },
                })
              }
            />
            Novios
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={d.visibleToVenue}
              onChange={(e) =>
                update.mutate({
                  id: d.id,
                  body: { visibleToVenue: e.target.checked },
                })
              }
            />
            Finca
          </label>
          {canAskSignature && !d.requiresSignature && (
            <Button
              variant="outline"
              size="sm"
              disabled={update.isPending || w.couple.length === 0}
              title={
                w.couple.length ? undefined : 'Los novios aún no tienen acceso'
              }
              onClick={() =>
                update.mutate({ id: d.id, body: { requiresSignature: true } })
              }
            >
              <PenLine /> Pedir firma
            </Button>
          )}
        </span>
      )}
      {d.canManage && (
        <ConfirmDialog
          trigger={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Borrar ${d.title}`}
            >
              <Trash2 />
            </Button>
          }
          title={`¿Borrar ${d.title}?`}
          description={
            signed
              ? 'Ya tiene firmas: se pierde también su registro.'
              : undefined
          }
          destructiveLabel="Borrar"
          isPending={remove.isPending}
          onConfirm={() => remove.mutate(d.id)}
        />
      )}
    </li>
  );
}

function SignBox({ w, d }: { w: WeddingDetail; d: WeddingDocument }) {
  const sign = useSignDocument(w.id);
  const [read, setRead] = useState(false);
  return (
    <div className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-center gap-2">
        <FileText className="text-primary size-5" />
        <span className="font-bold">{d.title}</span>
        <Button
          variant="link"
          size="sm"
          onClick={() => void openDocument(d.id)}
        >
          Abrir
        </Button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={read}
          onChange={(e) => setRead(e.target.checked)}
        />
        He leído el documento y estoy de acuerdo
      </label>
      <div className="flex gap-2">
        <Button
          disabled={!read || sign.isPending}
          onClick={() => sign.mutate({ id: d.id, decision: 'SIGNED' })}
        >
          <Check /> Firmar
        </Button>
        <Button
          variant="outline"
          disabled={sign.isPending}
          onClick={() => sign.mutate({ id: d.id, decision: 'DECLINED' })}
        >
          <X /> Rechazar
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">
        Guardamos la fecha, tu IP y la huella del fichero como prueba de la
        firma.
      </p>
    </div>
  );
}

function UploadDialog({
  w,
  planner,
  canAskSignature,
  onClose,
}: {
  w: WeddingDetail;
  planner: boolean;
  canAskSignature: boolean;
  onClose: () => void;
}) {
  const upload = useUploadDocument(w.id);
  const [file, setFile] = useState<File | null>(null);
  const [f, setF] = useState({
    title: '',
    kind: 'OTHER' as DocumentKind,
    visibleToCouple: true,
    visibleToVenue: false,
    requiresSignature: false,
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    upload.mutate(
      {
        file,
        body: {
          title: f.title.trim() || file.name.replace(/\.[^.]+$/, ''),
          kind: f.kind,
          visibleToCouple: f.visibleToCouple || f.requiresSignature,
          visibleToVenue: f.visibleToVenue,
          requiresSignature: f.requiresSignature,
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Subir documento</DialogTitle>
            <DialogDescription>
              {planner
                ? 'Elige quién puede verlo. Si pides la firma, los novios lo firmarán desde su app.'
                : 'Lo verán el organizador y tu finca.'}
            </DialogDescription>
          </DialogHeader>
          <Field label="Fichero">
            <Input
              type="file"
              required
              className={fieldClass}
              accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <div className="grid grid-cols-[1fr_150px] gap-4">
            <Field label="Título">
              <Input
                className={fieldClass}
                value={f.title}
                placeholder={file?.name ?? 'Contrato de servicios'}
                onChange={(e) => setF({ ...f, title: e.target.value })}
              />
            </Field>
            <Field label="Tipo">
              <select
                className={selectClass}
                value={f.kind}
                onChange={(e) =>
                  setF({ ...f, kind: e.target.value as DocumentKind })
                }
              >
                {Object.entries(KIND_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {planner && (
            <div className="flex flex-col gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={f.visibleToCouple || f.requiresSignature}
                  disabled={f.requiresSignature}
                  onChange={(e) =>
                    setF({ ...f, visibleToCouple: e.target.checked })
                  }
                />
                Lo ven los novios
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={f.visibleToVenue}
                  onChange={(e) =>
                    setF({ ...f, visibleToVenue: e.target.checked })
                  }
                />
                Lo ve la finca
              </label>
              {canAskSignature && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={f.requiresSignature}
                    disabled={w.couple.length === 0}
                    onChange={(e) =>
                      setF({ ...f, requiresSignature: e.target.checked })
                    }
                  />
                  Pedir la firma de los novios
                  {w.couple.length === 0 && (
                    <span className="text-muted-foreground text-xs">
                      (aún no tienen acceso)
                    </span>
                  )}
                </label>
              )}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={upload.isPending || !file}>
              {upload.isPending ? 'Subiendo…' : 'Subir'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
