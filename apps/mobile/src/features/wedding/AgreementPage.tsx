import { useState } from 'react';
import { IonButton, IonIcon, IonSpinner, useIonRouter } from '@ionic/react';
import {
  checkmarkCircle,
  copyOutline,
  documentTextOutline,
  logoWhatsapp,
} from 'ionicons/icons';
import { useParams } from 'react-router-dom';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import {
  itemDetails,
  messageFor,
  SECTIONS,
  sendAgreement,
  STATE,
  useAgreement,
  whatsappUrl,
  type Agreement,
  type AgreementItem,
  type Section,
} from './agreements';
import AgreementDataModal from './AgreementDataModal';
import AgreementItemModal from './AgreementItemModal';
import { openQuoteFile } from './files';
import { apiMessage, dateTime, euros } from './format';
import { useMoney } from './money';
import { Muted, Pill, Screen, SectionTitle } from './ui';
import { useWeddingId } from './use-my-wedding';

/** Lo acordado con uno: qué dice, si ya ha dicho que sí y qué ha cambiado. */
export default function AgreementPage() {
  const { id } = useParams<{ id: string }>();
  const { data: a, setData, error, reload } = useAgreement(id);
  const { data: money } = useMoney(useWeddingId());
  const [editing, setEditing] = useState<AgreementItem | Section | null>(null);
  const [changing, setChanging] = useState(false);
  const router = useIonRouter();
  const quote = money?.budget.items
    .flatMap((i) => i.quotes)
    .find((q) => q.id === a?.quoteId);
  const title = a?.name ?? 'Acuerdo';
  return (
    <Screen
      title={title}
      back="/tabs/pagos/acuerdos"
      onRefresh={reload}
      end={
        a && <IonButton onClick={() => setChanging(true)}>Cambiar</IonButton>
      }
    >
      {!a ? (
        error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : (
          <SkeletonList rows={6} />
        )
      ) : (
        <>
          <section className="bodas-card" style={{ display: 'grid', gap: 8 }}>
            <div className="bodas-gift-head">
              <span>
                <Muted>Total, con IVA</Muted>
                <br />
                <span className="bodas-big">
                  {a.totalCents === null ? 'Sin poner' : euros(a.totalCents)}
                </span>
              </span>
              <Pill tone={STATE[a.state].tone}>{STATE[a.state].label}</Pill>
            </div>
            <Summary a={a} />
            {quote?.file && (
              <IonButton
                size="small"
                fill="clear"
                onClick={() => void openQuoteFile(quote.id)}
              >
                <IonIcon
                  slot="start"
                  icon={documentTextOutline}
                  aria-hidden="true"
                />
                Ver el presupuesto original
              </IonButton>
            )}
          </section>
          {a.items.length === 0 && (
            <EmptyState
              title="Aún no hay nada apuntado"
              description="Empezad por lo que os dijo que incluye el precio."
            />
          )}
          {SECTIONS.map((s) => {
            const items = a.items.filter((i) => i.section === s.id);
            return (
              <div key={s.id} style={{ display: 'grid', gap: 12 }}>
                <SectionTitle
                  action={
                    <IonButton
                      size="small"
                      fill="clear"
                      aria-label={`Añadir en «${s.title}»`}
                      onClick={() => setEditing(s.id)}
                    >
                      Añadir
                    </IonButton>
                  }
                >
                  {s.title}
                </SectionTitle>
                {items.length > 0 && (
                  <div className="bodas-card bodas-money-rows">
                    {items.map((i) => (
                      <Item
                        key={i.id}
                        item={i}
                        state={a.state}
                        onClick={() => setEditing(i)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {a.items.length > 0 && <Send a={a} onSent={setData} />}
          <Trail a={a} />
          <AgreementItemModal
            agreement={a}
            item={editing}
            onClose={() => setEditing(null)}
            onSaved={setData}
          />
          <AgreementDataModal
            agreement={changing ? a : null}
            onClose={() => setChanging(false)}
            onSaved={setData}
            onRemoved={() => router.push('/tabs/pagos/acuerdos', 'back', 'pop')}
          />
        </>
      )}
    </Screen>
  );
}

function Summary({ a }: { a: Agreement }) {
  if (a.state === 'AGREED')
    return (
      <Muted>
        Lo confirmó {a.confirmedBy} el {dateTime(a.confirmedAt)}. Si cambiáis
        algo, tendrá que decir que sí otra vez.
      </Muted>
    );
  if (a.state === 'ASKED')
    return (
      <>
        <Muted>
          Cambiad lo que os parezca bien, o dejadlo igual, y mandádselo otra
          vez.
        </Muted>
        {a.supplierNote && (
          <p className="bodas-ask">Os dice: «{a.supplierNote}»</p>
        )}
      </>
    );
  if (a.state === 'CHANGED')
    return (
      <Muted>
        Habéis cambiado algo después de mandárselo. Hasta que se lo mandéis, ve
        lo anterior.
      </Muted>
    );
  if (a.state === 'SENT')
    return (
      <Muted>
        {a.openedAt
          ? `Lo abrió el ${dateTime(a.openedAt)}, pero aún no ha contestado.`
          : 'Aún no lo ha abierto.'}
      </Muted>
    );
  return <Muted>Solo lo veis vosotros hasta que se lo mandéis.</Muted>;
}

function Item({
  item: i,
  state,
  onClick,
}: {
  item: AgreementItem;
  state: Agreement['state'];
  onClick: () => void;
}) {
  const details = itemDetails(i);
  return (
    <button type="button" onClick={onClick}>
      <span>
        <strong style={{ whiteSpace: 'pre-line' }}>{i.text}</strong>
        {details && <span>{details}</span>}
        {i.source && <Muted>{i.source}</Muted>}
        {i.unclear && <Pill tone="amber">Hablado, sin confirmar</Pill>}
        {i.answer === 'CHANGE' && (
          <span className="bodas-ask">Pide: «{i.answerNote}»</span>
        )}
      </span>
      {(state === 'AGREED' || i.answer === 'OK') && (
        <IonIcon
          icon={checkmarkCircle}
          color="success"
          role="img"
          aria-label="Ha dicho que sí"
        />
      )}
    </button>
  );
}

/** Mandárselo es decir que sí por su parte. */
function Send({ a, onSent }: { a: Agreement; onSent: (a: Agreement) => void }) {
  const [busy, setBusy] = useState(false);
  const text = messageFor(a);

  async function mark(): Promise<boolean> {
    setBusy(true);
    const { data, error } = await sendAgreement(a).catch(() => ({
      data: undefined,
      error: {},
    }));
    setBusy(false);
    if (!data) {
      toast.warning(apiMessage(error, 'No se pudo preparar el enlace'));
      return false;
    }
    onSent(data);
    return true;
  }

  async function whatsapp() {
    // Se abre antes de guardar para que el navegador no lo bloquee.
    const win = window.open('', '_blank');
    if (!(await mark())) return win?.close();
    const url = whatsappUrl(a.phone, text);
    if (win) win.location.href = url;
    else window.location.href = url;
  }

  async function copy() {
    if (!(await mark())) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Mensaje copiado');
    } catch {
      toast.warning('No se pudo copiar. Probad por WhatsApp.');
    }
  }

  const agreed = a.state === 'AGREED';
  return (
    <section className="bodas-card" style={{ display: 'grid', gap: 10 }}>
      <strong>
        {agreed
          ? 'Volver a pasarle el enlace'
          : a.state === 'DRAFT'
            ? '¿Está bien por vuestra parte?'
            : a.state === 'SENT'
              ? 'Recordárselo'
              : 'Mandárselo otra vez'}
      </strong>
      <Muted>
        {agreed
          ? 'Ve lo mismo que vosotros, ya confirmado.'
          : 'Al mandarlo decís que sí a lo que pone. Lo abre sin cuenta, y confirma o pide cambios.'}
      </Muted>
      <IonButton
        expand="block"
        fill={agreed ? 'outline' : 'solid'}
        disabled={busy}
        onClick={() => void whatsapp()}
      >
        {busy ? (
          <IonSpinner name="crescent" />
        ) : (
          <>
            <IonIcon slot="start" icon={logoWhatsapp} aria-hidden="true" />
            Mandar por WhatsApp
          </>
        )}
      </IonButton>
      <IonButton
        expand="block"
        fill="clear"
        disabled={busy}
        onClick={() => void copy()}
      >
        <IonIcon slot="start" icon={copyOutline} aria-hidden="true" />
        Copiar el mensaje
      </IonButton>
    </section>
  );
}

const WHAT: Record<Agreement['events'][number]['kind'], string> = {
  SENT: 'lo dio por bueno y lo mandó',
  CONFIRMED: 'lo confirmó',
  ASKED: 'pidió cambios',
  CHANGED: 'cambió algo',
};

function Trail({ a }: { a: Agreement }) {
  if (!a.events.length) return null;
  return (
    <>
      <SectionTitle>Qué ha pasado</SectionTitle>
      <div className="bodas-card bodas-money-rows">
        {a.events.map((e) => (
          <div key={e.id}>
            <span>
              <strong>
                {e.who} {WHAT[e.kind]}
              </strong>
              {e.detail && (
                <span style={{ whiteSpace: 'pre-line' }}>{e.detail}</span>
              )}
              <Muted>{dateTime(e.at)}</Muted>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
