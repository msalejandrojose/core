import type { ReactNode } from 'react';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonItem,
  IonPage,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToggle,
  IonToolbar,
  useIonRouter,
} from '@ionic/react';
import { arrowBackOutline, chevronForward } from 'ionicons/icons';

export type Tone = 'plum' | 'green' | 'amber' | 'blue' | 'neutral';

export function Pill({
  tone = 'neutral',
  children,
}: {
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <span
      className={`bodas-pill${tone === 'neutral' ? '' : ` bodas-pill--${tone}`}`}
    >
      {children}
    </span>
  );
}

/** Pantalla de la app de los novios: cabecera, tirar para recargar y contenido. */
export function Screen({
  title,
  back,
  onBack,
  end,
  footer,
  onRefresh,
  wide,
  children,
}: {
  title: string;
  /** Ruta a la que vuelve la flecha; sin ella es raíz de pestaña. */
  back?: string;
  /** La flecha vuelve a un paso de la misma pantalla. */
  onBack?: () => void;
  end?: ReactNode;
  /** Botones fijos abajo. */
  footer?: ReactNode;
  onRefresh?: () => Promise<unknown>;
  /** En el ordenador, más ancha: para tablas. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <IonPage className={wide ? 'bodas-wide' : undefined}>
      <IonHeader>
        <IonToolbar>
          {back && (
            <IonButtons slot="start">
              <IonBackButton defaultHref={back} text="" aria-label="Volver" />
            </IonButtons>
          )}
          {onBack && (
            <IonButtons slot="start">
              <IonButton aria-label="Volver" onClick={onBack}>
                <IonIcon slot="icon-only" icon={arrowBackOutline} />
              </IonButton>
            </IonButtons>
          )}
          <IonTitle>{title}</IonTitle>
          {end && <IonButtons slot="end">{end}</IonButtons>}
        </IonToolbar>
      </IonHeader>
      <IonContent>
        {onRefresh && (
          <IonRefresher
            slot="fixed"
            onIonRefresh={(e) =>
              void onRefresh().finally(() => e.detail.complete())
            }
          >
            <IonRefresherContent />
          </IonRefresher>
        )}
        <div style={{ padding: '12px 16px 32px', display: 'grid', gap: 16 }}>
          {children}
        </div>
      </IonContent>
      {footer && <IonFooter className="bodas-footer">{footer}</IonFooter>}
    </IonPage>
  );
}

export function Card({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <div
      className="bodas-card"
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === 'Enter' && onClick() : undefined}
      style={onClick ? { cursor: 'pointer' } : undefined}
    >
      {children}
    </div>
  );
}

/** Fila que lleva a otra pantalla. */
export function RowLink({ to, children }: { to: string; children: ReactNode }) {
  const router = useIonRouter();
  return (
    <a
      href={to}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        router.push(to);
      }}
    >
      {children}
      <IonIcon icon={chevronForward} aria-hidden="true" />
    </a>
  );
}

export function SectionTitle({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'baseline',
        gap: 8,
        margin: '8px 4px -6px',
      }}
    >
      <h3
        style={{
          margin: 0,
          fontSize: 'var(--fs-lg)',
          fontWeight: 800,
          letterSpacing: '-0.01em',
          flex: 1,
        }}
      >
        {children}
      </h3>
      {action}
    </div>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return (
    <span style={{ color: 'var(--core-muted)', fontSize: 'var(--fs-sm)' }}>
      {children}
    </span>
  );
}

export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <div
      className="bodas-progress"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value * 100)}
    >
      <span style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
    </div>
  );
}

/** Fila con interruptor: lo que hace y, debajo, cómo queda. */
export function Switch({
  title,
  note,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  note: string;
  checked: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <IonItem lines="inset">
      <IonToggle
        className="bodas-switch"
        checked={checked}
        disabled={disabled}
        justify="space-between"
        onIonChange={(e) => onChange(e.detail.checked)}
      >
        <div style={{ padding: '10px 0' }}>
          <div style={{ fontWeight: 700 }}>{title}</div>
          <Muted>{note}</Muted>
        </div>
      </IonToggle>
    </IonItem>
  );
}
