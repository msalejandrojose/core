import { AlertTriangle, Download } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useOutletContext } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { selectClass } from '../catering/dialogs';
import { EmptyState, PageTitle, Panel, Pill } from '../components/kit';
import { daysUntil, formatDay, type Tone } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import {
  openAgreement,
  useDestroyWedding,
  useExportWedding,
  useLegal,
  useRestoreWedding,
  useSaveLegalSettings,
  useSendAgreement,
  versionName,
  type AgreementParty,
  type LegalDocumentStatus,
  type LegalOverview,
  type LegalSettings,
  type RetentionWedding,
} from './api';
import {
  AgreementDialog,
  DocumentDialog,
  RetentionDialog,
  SettingsDialog,
} from './dialogs';
import { canManageLegal } from './model';
import { ErasurePanel } from './ErasurePanel';
import { RequestsPanel } from './RequestsPanel';

const th =
  'text-muted-foreground bg-secondary/40 px-3 py-2.5 text-left text-xs font-semibold first:pl-5';
const td =
  'dark:border-border border-t border-[#F1EEEA] px-3 py-3 align-top first:pl-5';
const link = 'text-primary text-left font-semibold hover:underline';

/** Lo único que no se rellena con los datos del titular, sino más abajo. */
const RETENTION_LABEL = 'Plazo de borrado';

/** Bodas de cada lista antes de "Ver todas". */
const SHOWN = 5;

/**
 * Legal y protección de datos (pantalla del prototipo): textos, quién los ha
 * aceptado, acuerdos con fincas y caterings, borrado, papelera y peticiones.
 */
export function LegalPage() {
  const { ctx, view } = useOutletContext<BodasOutletContext>();
  const allowed = view === 'PLANNER' && canManageLegal(ctx);
  const { data, isLoading } = useLegal(allowed);
  const [editing, setEditing] = useState(false);

  if (!allowed) return <Navigate to="/bodas" replace />;

  const missing = [...new Set(data?.documents.flatMap((d) => d.missing) ?? [])];

  return (
    <>
      <PageTitle
        title="Legal y protección de datos"
        subtitle="Textos legales, aceptaciones, acuerdos con fincas y caterings y cuánto tiempo se guardan los datos."
        actions={
          <Button variant="outline" onClick={() => setEditing(true)}>
            Datos del titular
          </Button>
        }
      />
      {isLoading ? (
        <Skeleton className="h-96 w-full rounded-[18px]" />
      ) : !data ? (
        <Panel>
          <EmptyState title="No se ha podido cargar">
            Prueba a recargar la página.
          </EmptyState>
        </Panel>
      ) : (
        <>
          {missing.length > 0 && (
            <section className="bg-warning-soft text-warning flex flex-wrap items-start gap-3.5 rounded-2xl px-5 py-4">
              <AlertTriangle size={22} className="mt-px flex-none" />
              <p className="min-w-0 flex-[1_1_280px] text-sm leading-relaxed">
                <strong>Hay textos que aún no se pueden publicar.</strong>{' '}
                Falta: {missing.join(', ').toLowerCase().replace('nif', 'NIF')}.
              </p>
              {missing.some((m) => m !== RETENTION_LABEL) && (
                <Button variant="outline" onClick={() => setEditing(true)}>
                  Completar datos
                </Button>
              )}
            </section>
          )}
          <div className="flex flex-wrap items-start gap-5">
            <DocumentsPanel documents={data.documents} />
            <AcceptancesPanel data={data} />
          </div>
          <AgreementsPanel data={data} />
          <div className="flex flex-wrap items-start gap-5">
            <RetentionPanel data={data} />
            <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-5">
              <TrashPanel trash={data.trash} />
              <RequestsPanel requests={data.requests} />
              <ErasurePanel />
            </div>
          </div>
          {editing && (
            <SettingsDialog
              settings={data.settings}
              onClose={() => setEditing(false)}
            />
          )}
        </>
      )}
    </>
  );
}

// ── Textos ───────────────────────────────────────────────────────────────

function documentState(d: LegalDocumentStatus): { label: string; tone: Tone } {
  if (d.draftVersion === null)
    return d.upcoming
      ? {
          label: `Vale desde el ${formatDay(d.upcoming.effectiveAt)}`,
          tone: 'blue',
        }
      : { label: 'Publicada', tone: 'green' };
  if (d.missing.length) return { label: 'Faltan datos', tone: 'amber' };
  return d.publishedVersion === null
    ? { label: 'Borrador', tone: 'amber' }
    : { label: 'Cambios sin publicar', tone: 'amber' };
}

function DocumentsPanel({ documents }: { documents: LegalDocumentStatus[] }) {
  const [open, setOpen] = useState<LegalDocumentStatus | null>(null);
  return (
    <Panel
      padded={false}
      className="min-w-0 flex-[2_1_560px] gap-3 overflow-hidden"
      title="Textos legales"
    >
      <p className="text-muted-foreground -mt-2 px-6 text-[13px]">
        Los textos de partida son borradores: pide a un abogado que los revise
        antes de publicarlos. Un cambio en las condiciones o la privacidad se
        avisa por email un mes antes, y todos lo aceptan al entrar cuando
        empieza a valer.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr>
              <th className={th}>Documento</th>
              <th className={th}>Versión</th>
              <th className={th}>Estado</th>
              <th className={th}>Aceptación</th>
            </tr>
          </thead>
          <tbody>
            {documents.map((d) => {
              const state = documentState(d);
              return (
                <tr key={d.kind}>
                  <td className={td}>
                    <button
                      type="button"
                      className={link}
                      onClick={() => setOpen(d)}
                    >
                      {d.title}
                    </button>
                    {d.kind === 'DPA' && (
                      <div className="text-muted-foreground text-xs">
                        Lo firman las fincas y los caterings
                      </div>
                    )}
                  </td>
                  <td className={td}>
                    {versionName(
                      d.draftVersion ??
                        d.upcoming?.version ??
                        d.publishedVersion ??
                        1,
                    )}
                  </td>
                  <td className={td}>
                    <Pill tone={state.tone}>{state.label}</Pill>
                    {d.upcoming && (
                      <div className="text-muted-foreground mt-1 text-xs">
                        {d.upcoming.notified}{' '}
                        {d.upcoming.notified === 1
                          ? 'persona avisada'
                          : 'personas avisadas'}{' '}
                        por email
                      </div>
                    )}
                  </td>
                  <td className={cn(td, 'text-body')}>
                    {d.mustAccept
                      ? 'Obligatoria al entrar'
                      : d.kind === 'DPA'
                        ? 'Una firma por finca o catering'
                        : 'Informativo'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {open && (
        <DocumentDialog
          key={open.kind}
          document={documents.find((d) => d.kind === open.kind) ?? open}
          onClose={() => setOpen(null)}
        />
      )}
    </Panel>
  );
}

function AcceptancesPanel({ data }: { data: LegalOverview }) {
  const { people, accepted, published } = data.acceptances;
  return (
    <Panel title="Aceptaciones" className="min-w-0 flex-[1_1_300px]">
      <div className="grid grid-cols-2 gap-2.5">
        <Figure value={accepted} label="han aceptado lo vigente" />
        <Figure value={people - accepted} label="lo aceptarán al entrar" />
      </div>
      <p className="text-body text-[13px] leading-relaxed">
        {published
          ? 'Se guarda quién aceptó, qué versión y cuándo. Nadie entra sin aceptar la versión vigente.'
          : 'Hasta que publiques las condiciones o la privacidad, no se pide aceptar nada.'}
      </p>
    </Panel>
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <div className="bg-secondary/40 rounded-xl p-3.5">
      <div className="text-2xl font-extrabold">{value}</div>
      <div className="text-muted-foreground text-xs">{label}</div>
    </div>
  );
}

// ── Acuerdos ─────────────────────────────────────────────────────────────

function agreementState(v: AgreementParty, current: number | null) {
  const signed = v.agreements.find((a) => a.signedAt);
  const sent = v.agreements.find((a) => a.version === current)?.sentAt;
  if (signed && signed.version === current)
    return { signed, tone: 'green' as Tone, label: 'Firmado' };
  if (signed)
    return { signed, tone: 'amber' as Tone, label: 'Firmó una anterior' };
  if (sent)
    return { tone: 'amber' as Tone, label: `Enviado el ${formatDay(sent)}` };
  return { tone: 'plum' as Tone, label: 'Sin acuerdo' };
}

function AgreementsPanel({ data }: { data: LegalOverview }) {
  const send = useSendAgreement();
  const [signing, setSigning] = useState<string | null>(null);
  const published = data.dpaVersion !== null;
  return (
    <Panel
      padded={false}
      className="gap-3 overflow-hidden"
      title="Acuerdos de encargo con fincas y caterings"
      action={
        <Button
          disabled={!published || data.agreements.length === 0}
          onClick={() => setSigning('')}
        >
          Registrar acuerdo firmado
        </Button>
      }
    >
      <p className="text-muted-foreground -mt-2 px-6 text-[13px]">
        {published
          ? 'Ven datos de invitados, alergias incluidas, así que cada finca y cada catering debe firmar el acuerdo antes de recibir entregas. Aquí se lleva la cuenta: no se bloquea nada.'
          : 'Publica antes el acuerdo de encargo de tratamiento para poder enviarlo y registrar las firmas.'}
      </p>
      {data.agreements.length === 0 ? (
        <EmptyState title="Todavía no hay fincas ni caterings" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr>
                <th className={th}>Finca o catering</th>
                <th className={th}>Versión</th>
                <th className={th}>Estado</th>
                <th className={th}>Firmado</th>
                <th className={th}>Documento</th>
              </tr>
            </thead>
            <tbody>
              {data.agreements.map((v) => {
                const s = agreementState(v, data.dpaVersion);
                const version = s.signed?.version ?? data.dpaVersion;
                const upToDate = s.signed?.version === data.dpaVersion;
                return (
                  <tr key={v.id}>
                    <td className={td}>
                      <span className="font-semibold">{v.name}</span>
                      <div className="text-muted-foreground text-xs">
                        {v.type === 'VENUE' ? 'Finca' : 'Catering'}
                      </div>
                    </td>
                    <td className={td}>
                      {version === null ? '—' : versionName(version)}
                    </td>
                    <td className={td}>
                      <Pill tone={s.tone}>{s.label}</Pill>
                    </td>
                    <td className={td}>
                      {s.signed ? (
                        <>
                          {formatDay(s.signed.signedAt)}
                          <div className="text-muted-foreground text-xs">
                            {s.signed.signerName}
                          </div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={td}>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        {s.signed?.file && (
                          <button
                            type="button"
                            className={cn(link, 'break-all')}
                            onClick={() =>
                              void openAgreement(v.id, s.signed!.version)
                            }
                          >
                            {s.signed.file.name}
                          </button>
                        )}
                        {published && !upToDate && (
                          <>
                            <button
                              type="button"
                              className={cn(link, 'disabled:opacity-50')}
                              disabled={!v.email || send.isPending}
                              title={
                                v.email
                                  ? undefined
                                  : 'No tiene email en su ficha'
                              }
                              onClick={() => send.mutate(v.id)}
                            >
                              Enviar para firmar
                            </button>
                            <button
                              type="button"
                              className={link}
                              onClick={() => setSigning(v.id)}
                            >
                              Subir firmado
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {signing !== null && (
        <AgreementDialog
          parties={data.agreements}
          partyId={signing}
          onClose={() => setSigning(null)}
        />
      )}
    </Panel>
  );
}

// ── Borrado y papelera ───────────────────────────────────────────────────

function eraseLabel(day: string | null): { label: string; tone: Tone } {
  if (!day) return { label: 'No se borra sola', tone: 'neutral' };
  const days = daysUntil(day) ?? 0;
  if (days <= 0) return { label: 'Se borra hoy', tone: 'plum' };
  if (days <= 7)
    return {
      label: `Se borra en ${days} ${days === 1 ? 'día' : 'días'}`,
      tone: 'plum',
    };
  return {
    label: `Se borra el ${formatDay(day)}`,
    tone: days <= 30 ? 'amber' : 'neutral',
  };
}

function RetentionPanel({ data }: { data: LegalOverview }) {
  const { settings, toErase } = data;
  const [next, setNext] = useState<LegalSettings | null>(null);
  const [all, setAll] = useState(false);
  const download = useExportWedding();
  const save = useSaveLegalSettings();
  const shown = all ? toErase : toErase.slice(0, SHOWN);

  function change(value: string) {
    const retentionDays = value
      ? (Number(value) as LegalSettings['retentionDays'])
      : null;
    const body = { ...settings, retentionDays };
    // Quitar o alargar el plazo no borra nada: no hace falta confirmarlo.
    const now = settings.retentionDays;
    if (retentionDays === null || (now !== null && retentionDays > now))
      save.mutate(body);
    else setNext(body);
  }

  return (
    <Panel
      title="Borrado automático"
      className="min-w-0 flex-[1.4_1_520px]"
      action={
        <select
          aria-label="Cuándo se borran los datos"
          className={cn(selectClass, 'w-auto max-w-full')}
          value={settings.retentionDays ?? ''}
          disabled={save.isPending}
          onChange={(e) => change(e.target.value)}
        >
          <option value="">No borrar solo</option>
          <option value="30">30 días después de la boda</option>
          <option value="90">90 días después</option>
          <option value="365">1 año después</option>
        </select>
      }
    >
      <p className="text-muted-foreground -mt-2 text-[13px] leading-relaxed">
        Invitados, mensajes, adjuntos, tareas y presupuesto de cada boda se
        borran pasado el plazo, y también las conversaciones con el asistente
        sin usar en ese tiempo. Se quedan la ficha de la boda y las facturas,
        que la ley pide guardar.
      </p>
      {toErase.length === 0 ? (
        <p className="text-muted-foreground border-t pt-4 text-sm">
          No hay bodas celebradas con datos por borrar.
        </p>
      ) : (
        <div>
          <h3 className="text-muted-foreground mb-2 text-[13px] font-bold">
            {settings.retentionDays === null
              ? 'Bodas ya celebradas'
              : 'Próximos borrados'}
          </h3>
          {shown.map((w) => {
            const e = eraseLabel(w.eraseDay);
            return (
              <WeddingRow
                key={w.id}
                wedding={w}
                detail={`Boda el ${formatDay(w.date)}${w.venueName ? ` · ${w.venueName}` : ''}`}
              >
                <Pill tone={e.tone}>{e.label}</Pill>
                <Button
                  variant="outline"
                  disabled={download.isPending}
                  onClick={() => download.mutate(w.id)}
                >
                  <Download /> Exportar antes
                </Button>
              </WeddingRow>
            );
          })}
          {toErase.length > SHOWN && !all && (
            <button
              type="button"
              className={cn(link, 'min-h-10 text-sm')}
              onClick={() => setAll(true)}
            >
              Ver las {toErase.length}
            </button>
          )}
        </div>
      )}
      {next && (
        <RetentionDialog
          next={next}
          data={data}
          onClose={() => setNext(null)}
        />
      )}
    </Panel>
  );
}

function WeddingRow({
  wedding,
  detail,
  children,
}: {
  wedding: RetentionWedding;
  detail: string;
  children: ReactNode;
}) {
  return (
    <div className="dark:border-border flex flex-wrap items-center gap-3 border-t border-[#F1EEEA] py-2.5">
      <div className="min-w-0 flex-[1_1_180px]">
        <div className="text-[15px] font-bold">{wedding.title}</div>
        <div className="text-muted-foreground text-[13px]">{detail}</div>
      </div>
      {children}
    </div>
  );
}

function TrashPanel({ trash }: { trash: RetentionWedding[] }) {
  const restore = useRestoreWedding();
  const [destroying, setDestroying] = useState<RetentionWedding | null>(null);
  return (
    <Panel title="Papelera de bodas">
      <p className="text-muted-foreground -mt-2 text-[13px]">
        Una boda retirada deja de verse para todos. Se puede restaurar hasta que
        se elimina.
      </p>
      {trash.length === 0 ? (
        <p className="text-muted-foreground border-t pt-4 text-sm">
          La papelera está vacía. Las bodas se retiran desde su ficha.
        </p>
      ) : (
        <div>
          {trash.map((w) => (
            <WeddingRow
              key={w.id}
              wedding={w}
              detail={[
                `Retirada el ${formatDay(w.deletedAt)}`,
                w.deletedReason,
                w.eraseDay && eraseLabel(w.eraseDay).label.toLowerCase(),
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              <Button
                variant="outline"
                disabled={restore.isPending}
                onClick={() => restore.mutate(w.id)}
              >
                Restaurar
              </Button>
              <Button
                variant="ghost"
                className="text-destructive"
                onClick={() => setDestroying(w)}
              >
                Eliminar definitivamente
              </Button>
            </WeddingRow>
          ))}
        </div>
      )}
      {destroying && (
        <DestroyForm
          key={destroying.id}
          wedding={destroying}
          onClose={() => setDestroying(null)}
        />
      )}
    </Panel>
  );
}

/** Eliminar no tiene vuelta atrás: se escribe el nombre para confirmarlo. */
function DestroyForm({
  wedding,
  onClose,
}: {
  wedding: RetentionWedding;
  onClose: () => void;
}) {
  const destroy = useDestroyWedding();
  const download = useExportWedding();
  const [name, setName] = useState('');
  const matches = name.trim() === wedding.title.trim();
  function submit(e: FormEvent) {
    e.preventDefault();
    if (matches) destroy.mutate(wedding.id, { onSuccess: onClose });
  }
  return (
    <form
      onSubmit={submit}
      className="border-destructive/40 flex flex-col gap-3 rounded-xl border p-4"
    >
      <p className="text-sm leading-relaxed">
        Se borran la boda, sus invitados, mensajes y documentos, y no se puede
        deshacer. Las facturas se guardan. Escribe{' '}
        <strong>{wedding.title}</strong> para confirmarlo.
      </p>
      <Input
        autoFocus
        aria-label="Nombre de la boda"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant="destructive"
          disabled={!matches || destroy.isPending}
        >
          {destroy.isPending ? 'Eliminando…' : 'Eliminar'}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={download.isPending}
          onClick={() => download.mutate(wedding.id)}
        >
          <Download /> Exportar antes
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
