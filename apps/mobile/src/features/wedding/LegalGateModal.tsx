import { useState } from 'react';
import {
  IonButton,
  IonCheckbox,
  IonContent,
  IonIcon,
  IonModal,
} from '@ionic/react';
import { chevronForward } from 'ionicons/icons';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/auth.store';
import { apiMessage, longDay } from './format';
import { retentionLabel, type LegalGate } from './legal';
import { LegalTextModal, type LegalReading } from './LegalTextModal';
import { useMyWedding, useWeddingStore } from './use-my-wedding';

/**
 * "Antes de continuar": tapa la app hasta que se aceptan las condiciones y la
 * privacidad vigentes. Vuelve a salir si se publica una versión nueva.
 */
export function LegalGateModal() {
  // También arranca la carga del perfil, que es quien dice si falta aceptar.
  useMyWedding();
  const legal = useWeddingStore((s) => s.legal);
  return (
    <IonModal
      isOpen={legal !== null}
      canDismiss={legal === null}
      className="bodas-legal-gate"
      htmlAttributes={{ 'aria-label': 'Antes de continuar' }}
    >
      {legal && (
        <Accept key={legal.pending.map((d) => d.id).join()} legal={legal} />
      )}
    </IonModal>
  );
}

function Accept({ legal }: { legal: LegalGate }) {
  const logout = useAuthStore((s) => s.logout);
  const name = useAuthStore((s) => s.user?.firstName);
  const load = useWeddingStore((s) => s.load);
  const [ok, setOk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState<LegalReading | null>(null);

  async function accept() {
    setSaving(true);
    const { error } = await apiClient.POST('/wedding-legal/accept', {
      body: { documentIds: legal.pending.map((d) => d.id) },
    });
    if (error) toast.error(apiMessage(error, 'No se ha podido guardar'));
    else await load(true);
    setSaving(false);
  }

  return (
    <IonContent>
      <main className="bodas-legal-accept">
        <h1>Antes de continuar</h1>
        <p>
          Hola{name ? `, ${name}` : ''}. Para entrar a la boda necesitamos que
          aceptes cómo funciona Unaly y cómo cuidamos vuestros datos y los de
          vuestros invitados.
        </p>
        {legal.pending.map((d) => (
          <button
            key={d.id}
            type="button"
            className="bodas-card bodas-legal-link"
            onClick={() => setReading(d)}
          >
            <span>
              <strong>{d.title}</strong>
              <small>
                Versión {d.version}.0 · {longDay(d.publishedAt)}
              </small>
            </span>
            <IonIcon icon={chevronForward} aria-hidden="true" />
          </button>
        ))}
        <p className="bodas-legal-note">
          Si añadís alergias, embarazo u otras necesidades de vuestros
          invitados, solo las verán la organización, la finca y el catering,
          para preparar su menú.
          {legal.retentionDays !== null &&
            ` Se borran ${retentionLabel(legal.retentionDays)} después de la boda.`}
        </p>
        <IonCheckbox
          labelPlacement="end"
          justify="start"
          alignment="start"
          checked={ok}
          onIonChange={(e) => setOk(e.detail.checked)}
        >
          <span className="ion-text-wrap">
            {legal.pending.some((d) => d.kind === 'TERMS')
              ? legal.pending.length > 1
                ? 'Acepto las condiciones de uso y he leído la política de privacidad.'
                : 'Acepto las condiciones de uso.'
              : 'He leído la política de privacidad.'}
          </span>
        </IonCheckbox>
        <IonButton
          expand="block"
          disabled={!ok || saving}
          onClick={() => void accept()}
        >
          {saving ? 'Guardando…' : 'Aceptar y continuar'}
        </IonButton>
        <IonButton expand="block" fill="clear" onClick={logout}>
          Salir
        </IonButton>
      </main>
      <LegalTextModal reading={reading} onClose={() => setReading(null)} />
    </IonContent>
  );
}
