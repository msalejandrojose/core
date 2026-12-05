import { IonButton, IonSpinner } from '@ionic/react';
import { useLocation } from 'react-router-dom';
import { RedirectPage } from '@/app/RedirectPage';
import AuthShell from './AuthShell';
import { useVerifyMagicLink } from './use-magic-link';

/**
 * Destino del enlace de acceso del email (`/acceso?token=…`). Los novios
 * entran así, sin contraseña. Con el token canjeado, va al inicio.
 */
export default function MagicLinkPage() {
  const token = new URLSearchParams(useLocation().search).get('token') ?? '';
  const status = useVerifyMagicLink(token);

  if (status === 'ok') return <RedirectPage to="/tabs/home" />;

  if (status === 'verifying') {
    return (
      <AuthShell title="Entrando…">
        <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
          <IonSpinner name="crescent" />
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="El enlace no es válido">
      <p className="core-subtitle" style={{ marginBottom: 28 }}>
        Puede que haya caducado o que ya se haya usado. Pide uno nuevo y te
        llegará al correo.
      </p>
      <IonButton expand="block" routerLink="/enlace" routerDirection="back">
        Pedir un enlace nuevo
      </IonButton>
    </AuthShell>
  );
}
