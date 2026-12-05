import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { hour } from './format';
import { Muted, Screen } from './ui';
import { useLoad } from './use-load';
import { useWeddingId } from './use-my-wedding';

type Timeline = components['schemas']['TimelineDto'];

/** El día de la boda, hora a hora. */
export default function TimelinePage() {
  const weddingId = useWeddingId();
  const { data, error, reload, loading } = useLoad<Timeline>(weddingId, () =>
    apiClient.GET('/weddings/{id}/timeline', {
      params: { path: { id: weddingId! } },
    }),
  );
  const items = [...(data?.items ?? [])].sort((a, b) =>
    a.startsAt.localeCompare(b.startsAt),
  );

  return (
    <Screen title="Cronograma" back="/tabs/home" onRefresh={reload}>
      {error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : loading || !data ? (
        <SkeletonList rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Aún sin cronograma"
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
                gridTemplateColumns: '56px 16px 1fr',
                gap: 10,
              }}
            >
              <strong style={{ fontSize: 15, paddingTop: 2 }}>
                {hour(i.startsAt)}
              </strong>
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
                    background: 'var(--ion-color-primary)',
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
                <strong>{i.title}</strong>
                {(i.space || i.location) && (
                  <Muted>{i.space?.name ?? i.location}</Muted>
                )}
                {i.endsAt && <Muted>Hasta las {hour(i.endsAt)}</Muted>}
                {i.description && (
                  <span style={{ fontSize: 14 }}>{i.description}</span>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Screen>
  );
}
