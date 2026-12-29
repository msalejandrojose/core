import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { dateTime, hour } from './format';
import { Muted, Pill, Screen } from './ui';
import { useDay, type DayItem } from './use-day';

/** El día de la boda, hora a hora y con los cambios del momento. */
export default function TimelinePage() {
  const { day, stale, reload, none } = useDay();
  const items = day?.items ?? [];

  return (
    <Screen title="Horario del día" back="/tabs/home" onRefresh={reload}>
      <div role="status" style={{ display: 'contents' }}>
        {day && stale && (
          <div className="bodas-card" style={{ fontSize: 'var(--fs-sm)' }}>
            <strong>Sin conexión.</strong> Es lo último que sabemos, de{' '}
            {dateTime(day.now)}. Se actualiza solo al volver.
          </div>
        )}
      </div>
      {!day && stale ? (
        <ErrorState onRetry={() => void reload()} />
      ) : !day && !none ? (
        <SkeletonList rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Aún sin horario"
          description="Lo montaremos con vosotros unas semanas antes."
        />
      ) : (
        <ol
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'grid',
            gap: 0,
          }}
        >
          {items.map((i, k) => (
            <li
              key={i.id}
              style={{
                display: 'grid',
                gridTemplateColumns: '3.5rem 16px 1fr',
                gap: 10,
              }}
            >
              <Hour i={i} />
              <span
                style={{
                  position: 'relative',
                  display: 'flex',
                  justifyContent: 'center',
                }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 999,
                    background:
                      i.state === 'DONE'
                        ? 'var(--core-border)'
                        : 'var(--ion-color-primary)',
                    marginTop: 6,
                    zIndex: 1,
                  }}
                />
                {k < items.length - 1 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 16,
                      bottom: -6,
                      width: 2,
                      background: 'var(--core-border)',
                    }}
                  />
                )}
              </span>
              <div style={{ paddingBottom: 18, display: 'grid', gap: 2 }}>
                <span
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '2px 8px',
                  }}
                >
                  <strong>{i.title}</strong>
                  {i.state === 'LIVE' && <Pill tone="plum">Ahora</Pill>}
                  {i.state === 'DONE' && <Pill>Terminado</Pill>}
                </span>
                {(i.space || i.location) && (
                  <Muted>{i.space?.name ?? i.location}</Muted>
                )}
                {i.expectedEndsAt && i.state !== 'DONE' && (
                  <Muted>Hasta las {hour(i.expectedEndsAt)}</Muted>
                )}
                {i.description && (
                  <span style={{ fontSize: 'var(--fs-sm)' }}>
                    {i.description}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Screen>
  );
}

/** Hora prevista; si se ha movido, también la que había en el plan. */
function Hour({ i }: { i: DayItem }) {
  const planned = hour(i.startsAt);
  const expected = hour(i.expectedStartsAt);
  return (
    <span style={{ display: 'grid', alignContent: 'start', paddingTop: 2 }}>
      <strong style={{ fontSize: 'var(--fs-md)' }}>{expected}</strong>
      {i.state !== 'DONE' && planned !== expected && (
        <Muted>
          <span className="sr-only">antes a las </span>
          <s>{planned}</s>
        </Muted>
      )}
    </span>
  );
}
