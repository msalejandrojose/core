import { useState, type FormEvent, type ReactNode } from 'react';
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
import { toast } from '@/lib/toast';
import { selectClass } from '../catering/dialogs';
import { fieldClass, Segmented } from '../components/kit';
import { uploadFile } from '../finance/api';
import { daysUntil, formatDay } from '../format';
import { Field } from '../pages/NewWeddingPage';
import {
  useLegalDraft,
  usePublishLegal,
  useSaveLegalDraft,
  useSaveLegalSettings,
  useSignAgreement,
  versionName,
  type AgreementParty,
  type LegalDocumentStatus,
  type LegalOverview,
  type LegalSettings,
} from './api';
import { LegalText } from './LegalText';

export function LegalDialog({
  title,
  description,
  onClose,
  wide,
  children,
}: {
  title: string;
  description: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className={`max-h-[88svh] overflow-y-auto ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

// ── Datos del titular ────────────────────────────────────────────────────

const FIELDS: {
  key: Exclude<keyof LegalSettings, 'retentionDays'>;
  label: string;
  placeholder?: string;
  max: number;
}[] = [
  { key: 'ownerName', label: 'Razón social o nombre completo', max: 200 },
  { key: 'taxId', label: 'NIF', max: 40 },
  { key: 'address', label: 'Domicilio', max: 300 },
  { key: 'privacyEmail', label: 'Email de privacidad', max: 255 },
  {
    key: 'jurisdiction',
    label: 'Juzgados y tribunales de',
    placeholder: 'Por ejemplo: Madrid',
    max: 120,
  },
  {
    key: 'hosting',
    label: 'Dónde se alojan los datos y las copias',
    placeholder: 'Vacío: Google Cloud, TiDB Cloud, Cloudflare y Resend',
    max: 500,
  },
];

export function SettingsDialog({
  settings,
  onClose,
}: {
  settings: LegalSettings;
  onClose: () => void;
}) {
  const [f, setF] = useState(settings);
  const save = useSaveLegalSettings();
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(f, { onSuccess: onClose });
  }
  return (
    <LegalDialog
      title="Datos del titular"
      description="Salen en los textos legales. Si cambias uno, los textos publicados siguen igual hasta que publiques la versión nueva."
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        {FIELDS.map((x) => (
          <Field key={x.key} label={x.label}>
            <Input
              type={x.key === 'privacyEmail' ? 'email' : 'text'}
              className={fieldClass}
              value={f[x.key] ?? ''}
              placeholder={x.placeholder}
              maxLength={x.max}
              onChange={(e) => setF({ ...f, [x.key]: e.target.value })}
            />
          </Field>
        ))}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={save.isPending}>
            Guardar
          </Button>
        </DialogFooter>
      </form>
    </LegalDialog>
  );
}

// ── Texto legal: leer, editar y publicar ─────────────────────────────────

export function DocumentDialog({
  document: d,
  onClose,
}: {
  document: LegalDocumentStatus;
  onClose: () => void;
}) {
  const { data } = useLegalDraft(d.kind);
  const [tab, setTab] = useState<'read' | 'edit'>('read');
  const [edited, setEdited] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [changeNote, setChangeNote] = useState('');
  const [now, setNow] = useState(false);
  // Lo que ya se aceptó no cambia de un día para otro: se avisa un mes antes.
  const announce = d.mustAccept && d.publishedVersion !== null;
  const saveDraft = useSaveLegalDraft(d.kind);
  const publish = usePublishLegal(d.kind);
  const dirty = edited !== null && data !== undefined && edited !== data.source;

  return (
    <LegalDialog
      wide
      title={d.title}
      description={
        d.draftVersion === null
          ? `Versión ${versionName(d.publishedVersion ?? 1)}, publicada el ${formatDay(d.publishedAt)}. Si la editas, se crea la ${versionName((d.publishedVersion ?? 0) + 1)}.`
          : `Borrador de la versión ${versionName(d.draftVersion)}.${d.publishedVersion ? ` Publicada: la ${versionName(d.publishedVersion)}.` : ''}`
      }
      onClose={onClose}
    >
      {!data ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <Segmented
            label="Texto"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'read', label: 'Leer' },
              { value: 'edit', label: 'Editar' },
            ]}
          />
          {tab === 'read' ? (
            <div className="max-h-[46svh] overflow-y-auto rounded-xl border p-5">
              <LegalText blocks={data.blocks} />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Textarea
                aria-label="Texto"
                className="max-h-[46svh] min-h-72 text-sm"
                value={edited ?? data.source}
                maxLength={60_000}
                onChange={(e) => setEdited(e.target.value)}
              />
              <p className="text-muted-foreground text-xs">
                Una línea que empieza por «## » es un título y por «- », un
                punto. Lo que va entre llaves dobles, como {'{{titular}}'}, se
                rellena con los datos del titular.
              </p>
              <Button
                variant="outline"
                className="self-start"
                disabled={!dirty || saveDraft.isPending}
                onClick={() =>
                  saveDraft.mutate(edited!, {
                    onSuccess() {
                      setEdited(null);
                      setTab('read');
                    },
                  })
                }
              >
                Guardar borrador
              </Button>
            </div>
          )}
          {d.draftVersion !== null &&
            (d.missing.length > 0 ? (
              <p className="bg-warning-soft text-warning rounded-xl px-4 py-3 text-sm">
                Para publicarlo falta: {d.missing.join(', ')}. Se rellenan en
                Datos del titular y Borrado automático.
              </p>
            ) : (
              <div className="flex flex-col gap-3 border-t pt-4">
                {announce && (
                  <>
                    <Segmented
                      label="Cuándo empieza a valer"
                      value={now ? 'now' : 'notice'}
                      onChange={(v) => setNow(v === 'now')}
                      options={[
                        { value: 'notice', label: 'Avisar un mes antes' },
                        { value: 'now', label: 'Ya mismo' },
                      ]}
                    />
                    {now ? (
                      <p className="bg-warning-soft text-warning rounded-xl px-4 py-3 text-sm">
                        Nadie recibe aviso y todos tendrán que aceptarlo al
                        entrar. Las condiciones prometen avisar 30 días antes:
                        úsalo solo si lo obliga la ley, por una urgencia de
                        seguridad o para corregir una errata.
                      </p>
                    ) : d.upcoming ? (
                      <p className="bg-warning-soft text-warning rounded-xl px-4 py-3 text-sm">
                        Ya está anunciada la versión{' '}
                        {versionName(d.upcoming.version)} para el{' '}
                        {formatDay(d.upcoming.effectiveAt)}. Espera a ese día
                        para anunciar otra.
                      </p>
                    ) : (
                      <Field label="Qué cambia (va en el email que avisa a todos)">
                        <Textarea
                          rows={4}
                          maxLength={2000}
                          value={changeNote}
                          onChange={(e) => setChangeNote(e.target.value)}
                        />
                      </Field>
                    )}
                  </>
                )}
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={reviewed}
                    onChange={(e) => setReviewed(e.target.checked)}
                    className="accent-primary mt-px size-5 flex-none"
                  />
                  <span>
                    Un abogado ha revisado este texto.
                    {d.mustAccept &&
                      (announce && !now
                        ? ' Cuando empiece a valer, todo el mundo tendrá que aceptarlo para seguir entrando, tú también.'
                        : ' Al publicarlo, todo el mundo tendrá que aceptarlo para seguir entrando, tú también.')}
                  </span>
                </label>
                <Button
                  className="self-start"
                  disabled={
                    !reviewed ||
                    dirty ||
                    publish.isPending ||
                    (announce && !now && (!changeNote.trim() || !!d.upcoming))
                  }
                  onClick={() =>
                    publish.mutate(
                      { now, changeNote: changeNote.trim() || null },
                      { onSuccess: onClose },
                    )
                  }
                >
                  {dirty
                    ? 'Guarda antes el borrador'
                    : publish.isPending
                      ? 'Publicando…'
                      : `${announce && !now ? 'Anunciar' : 'Publicar'} la versión ${versionName(d.draftVersion)}`}
                </Button>
              </div>
            ))}
        </>
      )}
    </LegalDialog>
  );
}

// ── Acuerdo firmado ──────────────────────────────────────────────────────

export function AgreementDialog({
  parties,
  partyId,
  onClose,
}: {
  parties: AgreementParty[];
  partyId: string;
  onClose: () => void;
}) {
  const [party, setParty] = useState(partyId);
  const [signerName, setSignerName] = useState('');
  const [signedAt, setSignedAt] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const sign = useSignAgreement();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    try {
      const fileId = await uploadFile(file);
      sign.mutate(
        { partyId: party, signerName, signedAt, fileId },
        { onSuccess: onClose },
      );
    } catch {
      toast.error('No se ha podido subir el fichero');
    } finally {
      setUploading(false);
    }
  }

  return (
    <LegalDialog
      title="Registrar acuerdo firmado"
      description="Sube el acuerdo que te han devuelto firmado."
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Finca o catering">
          <select
            required
            className={selectClass}
            value={party}
            onChange={(e) => setParty(e.target.value)}
          >
            <option value="">Elige una finca o un catering</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Quién lo firma">
          <Input
            required
            className={fieldClass}
            value={signerName}
            maxLength={200}
            onChange={(e) => setSignerName(e.target.value)}
          />
        </Field>
        <Field label="Fecha de la firma">
          <Input
            required
            type="date"
            className={fieldClass}
            value={signedAt}
            onChange={(e) => setSignedAt(e.target.value)}
          />
        </Field>
        <Field label="Documento firmado">
          <Input
            required
            type="file"
            accept="application/pdf,image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={uploading || sign.isPending}>
            {uploading ? 'Subiendo…' : 'Registrar'}
          </Button>
        </DialogFooter>
      </form>
    </LegalDialog>
  );
}

// ── Activar el borrado ───────────────────────────────────────────────────

export function RetentionDialog({
  next,
  data,
  onClose,
}: {
  next: LegalSettings;
  data: LegalOverview;
  onClose: () => void;
}) {
  const save = useSaveLegalSettings();
  const days = next.retentionDays!;
  const when = days === 365 ? 'un año' : `${days} días`;
  const due = data.toErase.filter(
    (w) => (daysUntil(w.date) ?? 0) <= -days,
  ).length;
  return (
    <LegalDialog
      title="¿Activar este plazo de borrado?"
      description={`Los datos de cada boda se borrarán solos ${when} después de celebrarse. No se pueden recuperar.`}
      onClose={onClose}
    >
      <p className="text-body text-sm leading-relaxed">
        {due === 0
          ? 'Ahora mismo ninguna boda ha pasado ese plazo.'
          : `${due === 1 ? 'Hay 1 boda que ya ha pasado' : `Hay ${due} bodas que ya han pasado`} ese plazo. Tienes 7 días para exportar lo que quieras guardar antes de que se borre.`}
      </p>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          disabled={save.isPending}
          onClick={() => save.mutate(next, { onSuccess: onClose })}
        >
          Activar el borrado
        </Button>
      </DialogFooter>
    </LegalDialog>
  );
}
