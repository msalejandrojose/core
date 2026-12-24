import { IonButton, IonSpinner } from '@ionic/react';
import { daysUntil, parseDay } from './format';
import { useMyWedding } from './use-my-wedding';

const longDate = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/**
 * Tarjeta de inicio de los novios: cuenta atrás, fecha, finca y su
 * coordinadora. Si el usuario no es pareja de ninguna boda, no pinta nada.
 */
export function MyWeddingCard({
  progress,
}: {
  /** Tareas hechas y totales, para la barra de preparación. */
  progress?: { done: number; total: number };
}) {
  const state = useMyWedding();

  if (state.status === 'loading') {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
        <IonSpinner name="crescent" />
      </div>
    );
  }
  if (state.status !== 'ok') return null;

  const w = state.wedding;
  const days = w.date ? daysUntil(w.date) : null;

  return (
    <section
      aria-label="Vuestra boda"
      style={{
        background: 'var(--ion-color-primary)',
        color: 'var(--ion-color-primary-contrast)',
        borderRadius: 22,
        padding: '22px 20px',
        margin: 0,
        display: 'grid',
        gap: 6,
      }}
    >
      <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>
        Vuestra boda
      </span>
      <strong style={{ fontSize: 'var(--fs-xl)', letterSpacing: '-0.02em' }}>
        {w.title}
      </strong>
      {days !== null && days >= 0 && (
        <span
          style={{ fontSize: 'var(--fs-2xl)', fontWeight: 800, letterSpacing: '-0.03em' }}
        >
          {days === 0 ? '¡Es hoy!' : `${days} días`}
        </span>
      )}
      <span style={{ fontSize: 'var(--fs-md)' }}>
        {w.date ? longDate.format(parseDay(w.date)) : 'Fecha por decidir'}
        {w.venue ? ` · ${w.venue.name}` : ''}
      </span>
      {w.coordinator && (
        <span style={{ fontSize: 'var(--fs-sm)' }}>
          Os acompaña{' '}
          {[w.coordinator.firstName, w.coordinator.lastName]
            .filter(Boolean)
            .join(' ') || w.coordinator.email}
        </span>
      )}
      {progress && progress.total > 0 && (
        <div style={{ display: 'grid', gap: 4, marginTop: 6 }}>
          <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>
            Preparación al {Math.round((progress.done / progress.total) * 100)}{' '}
            %
          </span>
          <div
            style={{
              height: 6,
              borderRadius: 999,
              background: 'rgba(127,127,127,.45)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${(progress.done / progress.total) * 100}%`,
                height: '100%',
                background: 'currentColor',
              }}
            />
          </div>
        </div>
      )}
      <IonButton
        routerLink="/tabs/invitados"
        color="light"
        style={{ marginTop: 10, alignSelf: 'start' }}
      >
        Invitados
        {w.guestsTotal ? ` · ${w.guestsAttending} de ${w.guestsTotal}` : ''}
      </IonButton>
    </section>
  );
}
