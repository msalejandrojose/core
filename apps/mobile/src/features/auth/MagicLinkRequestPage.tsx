import { useState, type FormEvent } from 'react';
import { IonButton, IonInput, IonNote, IonSpinner } from '@ionic/react';
import AuthShell from './AuthShell';
import { useRequestMagicLink } from './use-magic-link';

/** Entrar sin contraseña: pide el email y envía un enlace de acceso. */
export default function MagicLinkRequestPage() {
  const { submit, loading, done, error, reset } = useRequestMagicLink();
  const [email, setEmail] = useState('');

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    void submit(email.trim());
  }

  if (done) {
    return (
      <AuthShell title="Revisa tu correo">
        <p className="core-subtitle" style={{ marginBottom: 28 }}>
          Si {email} tiene una cuenta, le hemos enviado un enlace para entrar.
          Caduca en 30 minutos.
        </p>
        <IonButton expand="block" fill="outline" onClick={reset}>
          Usar otro correo
        </IonButton>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Entrar con un enlace"
      subtitle="Te mandamos un enlace al correo para entrar, sin contraseña."
    >
      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 14 }}>
        <IonInput
          className="core-field"
          label="Email"
          labelPlacement="stacked"
          fill="outline"
          type="email"
          autocomplete="email"
          inputmode="email"
          placeholder="tu@email.com"
          value={email}
          onIonInput={(e) => setEmail(e.detail.value ?? '')}
        />
        {error && (
          <IonNote color="danger" style={{ fontSize: '0.875rem' }}>
            {error}
          </IonNote>
        )}
        <IonButton type="submit" expand="block" disabled={loading}>
          {loading ? <IonSpinner name="crescent" /> : 'Enviarme el enlace'}
        </IonButton>
      </form>
    </AuthShell>
  );
}
