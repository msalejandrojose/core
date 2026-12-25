import { useState } from 'react';
import { IonButton, IonContent, IonModal, IonTextarea } from '@ionic/react';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import { apiMessage, parseDay, personName } from './format';
import type { MyWedding } from './use-my-wedding';

const fullDay = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const joined = (w: MyWedding) => `${w.partnerAName} y ${w.partnerBName}`;

/**
 * La primera vez que entran: su boda, con la fecha, el lugar y los invitados
 * que ha puesto la organización, para que digan si está bien.
 */
export function WelcomeModal({
  isOpen,
  wedding,
  onDone,
}: {
  isOpen: boolean;
  wedding: MyWedding;
  /** Los da por confirmados. Devuelve si se ha podido. */
  onDone: () => Promise<boolean>;
}) {
  return (
    <IonModal
      isOpen={isOpen}
      canDismiss={!isOpen}
      className="bodas-legal-gate"
      htmlAttributes={{ 'aria-label': 'Vuestra boda' }}
    >
      <Welcome wedding={wedding} onDone={onDone} />
    </IonModal>
  );
}

function Welcome({
  wedding: w,
  onDone,
}: {
  wedding: MyWedding;
  onDone: () => Promise<boolean>;
}) {
  const [fixing, setFixing] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const who = w.coordinator ? personName(w.coordinator) : null;
  const short = w.coordinator?.firstName?.trim() || who || 'la organización';

  async function finish() {
    setBusy(true);
    await onDone();
    setBusy(false);
  }

  async function tell() {
    if (!text.trim()) {
      toast.warning('Contad qué hay que cambiar');
      return;
    }
    setBusy(true);
    try {
      const { error } = await apiClient.POST('/wedding-threads', {
        body: {
          weddingId: w.id,
          subject: 'Cambios en los datos de la boda',
          includesCouple: true,
          body: text.trim(),
        },
      });
      if (error) {
        toast.warning(apiMessage(error, 'No se pudo enviar'));
        return;
      }
      toast.success(`Se lo hemos dicho a ${short}. Os contestará en Mensajes.`);
      await onDone();
    } catch {
      toast.warning('No se pudo enviar. Revisad la conexión.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <IonContent>
      <main className="bodas-welcome">
        <header>
          <h1>{joined(w)}, ¡enhorabuena!</h1>
          <p>
            Aquí vais a llevar vuestra boda
            {who ? `, con ${who} a vuestro lado` : ''}.
          </p>
        </header>
        <div className="bodas-welcome__body">
          <h2>¿Está todo bien?</h2>
          <dl className="bodas-card">
            <div>
              <dt>Fecha</dt>
              <dd>
                {w.date ? fullDay.format(parseDay(w.date)) : 'Por decidir'}
              </dd>
            </div>
            <div>
              <dt>Lugar</dt>
              <dd>
                {w.venue
                  ? [w.venue.name, w.venue.city].filter(Boolean).join(', ')
                  : 'Por decidir'}
              </dd>
            </div>
            <div>
              <dt>Invitados</dt>
              <dd>
                {w.estimatedGuests
                  ? `Unos ${w.estimatedGuests}`
                  : 'Por decidir'}
              </dd>
            </div>
          </dl>
          {fixing ? (
            <div className="bodas-form bodas-welcome__actions">
              <IonTextarea
                className="core-field"
                label="¿Qué hay que cambiar?"
                labelPlacement="stacked"
                placeholder="Al final seremos unos 160"
                autoGrow
                rows={3}
                maxlength={1000}
                value={text}
                onIonInput={(e) => setText(e.detail.value ?? '')}
              />
              <IonButton
                expand="block"
                disabled={busy}
                onClick={() => void tell()}
              >
                {busy ? 'Enviando…' : `Decírselo a ${short}`}
              </IonButton>
              <IonButton
                expand="block"
                fill="clear"
                disabled={busy}
                onClick={() => setFixing(false)}
              >
                Volver
              </IonButton>
            </div>
          ) : (
            <div className="bodas-welcome__actions">
              <IonButton
                expand="block"
                disabled={busy}
                onClick={() => void finish()}
              >
                Sí, empezamos
              </IonButton>
              <IonButton
                expand="block"
                fill="clear"
                disabled={busy}
                onClick={() => setFixing(true)}
              >
                Hay algo que cambiar
              </IonButton>
            </div>
          )}
        </div>
      </main>
    </IonContent>
  );
}
