import { useState } from 'react';
import {
  IonButton,
  IonItem,
  IonLabel,
  IonList,
  IonSpinner,
  IonToggle,
  useIonViewWillEnter,
} from '@ionic/react';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { useUnreadStore } from '@/features/notifications/notifications.store';
import { apiMessage } from './format';
import {
  isOn,
  LEAD_TEXT,
  noticeWhen,
  useNoticePreferences,
  useUnreadNotices,
  useVenueNote,
  withSwitch,
  type Notice,
  type NoticeSwitch,
} from './notices';
import { Muted, Screen, SectionTitle } from './ui';
import { useLoad } from './use-load';
import { useMyWedding } from './use-my-wedding';

type Page = { items: Notice[]; nextCursor?: string | null };

/** Lo que ha pasado en la boda, el aviso fijado de la finca y cómo enterarse. */
export default function NoticesPage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const note = useVenueNote(weddingId);
  const list = useLoad<Page>('avisos', () => apiClient.GET('/wedding-notices'));
  const refreshUnread = useUnreadNotices((s) => s.refresh);
  const general = useUnreadStore((s) => s.unread);
  const [loadingMore, setLoadingMore] = useState(false);

  const reload = () =>
    Promise.all([list.reload(), note.reload(), refreshUnread()]);
  useIonViewWillEnter(() => void reload());

  const items = list.data?.items ?? [];
  const next = list.data?.nextCursor;

  async function markRead(id?: string) {
    const before = list.data;
    if (!before) return;
    list.setData({
      ...before,
      items: before.items.map((n) =>
        !id || n.id === id ? { ...n, read: true } : n,
      ),
    });
    try {
      const { error } = id
        ? await apiClient.POST('/wedding-notices/{id}/read', {
            params: { path: { id } },
          })
        : await apiClient.POST('/wedding-notices/read-all');
      if (error) throw error;
    } catch {
      list.setData(before);
      if (!id) toast.error('No se pudieron marcar como leídos');
    }
    void refreshUnread();
  }

  async function more() {
    if (!list.data || !next) return;
    setLoadingMore(true);
    try {
      const { data, error } = await apiClient.GET('/wedding-notices', {
        params: { query: { cursor: next } },
      });
      if (error || !data) throw error;
      list.setData({ ...data, items: [...items, ...data.items] });
    } catch (err) {
      toast.error(apiMessage(err, 'No se pudieron cargar más avisos'));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <Screen title="Avisos" back="/tabs/home" onRefresh={reload}>
      {note.data?.body && (
        <section
          aria-label={`Aviso de ${note.data.venueName ?? 'la finca'}`}
          className="bodas-note"
        >
          <strong>Aviso de {note.data.venueName ?? 'la finca'}</strong>
          <p>{note.data.body}</p>
        </section>
      )}

      {list.error && !list.data ? (
        <ErrorState onRetry={() => void reload()} />
      ) : !list.data ? (
        <SkeletonList rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Aún no tenéis avisos"
          description="Aquí saldrá lo que vaya pasando: respuestas de invitados, mensajes, cambios y plazos."
        />
      ) : (
        <>
          {items.some((n) => !n.read) && (
            <IonButton
              fill="clear"
              size="small"
              style={{ justifySelf: 'end', margin: '-8px 0' }}
              onClick={() => void markRead()}
            >
              Marcar todos como leídos
            </IonButton>
          )}
          <IonList inset style={{ margin: 0 }}>
            {items.map((n) => (
              <NoticeItem
                key={n.id}
                n={n}
                onOpen={() => !n.read && void markRead(n.id)}
              />
            ))}
          </IonList>
          {next && (
            <IonButton
              fill="outline"
              disabled={loadingMore}
              onClick={() => void more()}
            >
              {loadingMore ? (
                <IonSpinner name="crescent" />
              ) : (
                'Ver más antiguos'
              )}
            </IonButton>
          )}
        </>
      )}

      {general > 0 && (
        <IonButton fill="clear" routerLink="/tabs/notifications">
          Ver {general === 1 ? 'una notificación' : `${general} notificaciones`}{' '}
          de la app
        </IonButton>
      )}

      <Preferences />
    </Screen>
  );
}

function NoticeItem({ n, onOpen }: { n: Notice; onOpen: () => void }) {
  // Quien además trabaja en el sector tiene avisos que se abren en el panel, y
  // los que llevan a esta misma pantalla no abren nada.
  const opens = n.path.startsWith('/tabs/') && n.path !== '/tabs/home/avisos';
  return (
    <IonItem
      button
      detail={false}
      lines="inset"
      routerLink={opens ? n.path : undefined}
      onClick={onOpen}
    >
      <IonLabel className="ion-text-wrap">
        <div style={{ fontWeight: 700 }}>{n.title}</div>
        <p style={{ color: 'var(--ion-text-color)' }}>{n.body}</p>
        <Muted>{noticeWhen(n.happenedAt)}</Muted>
      </IonLabel>
      {!n.read && (
        <span
          slot="end"
          role="img"
          aria-label="Sin leer"
          className="bodas-dot"
        />
      )}
    </IonItem>
  );
}

function Preferences() {
  const { data, setData } = useNoticePreferences();
  if (!data) return null;

  async function toggle(sw: NoticeSwitch, on: boolean) {
    const before = data!;
    const next = withSwitch(before, sw, on);
    setData(next);
    try {
      const { error } = await apiClient.PUT('/wedding-notices/preferences', {
        body: next,
      });
      if (error) throw error;
    } catch (err) {
      setData(before);
      toast.error(apiMessage(err, 'No se pudo guardar'));
    }
  }

  const rows: { sw: NoticeSwitch; title: string; hint: string }[] = [
    {
      sw: 'app',
      title: 'Avisos en la app',
      hint: 'Entregas, mensajes, respuestas y cambios',
    },
    {
      sw: 'email',
      title: 'Email si es importante',
      hint: 'Sin detalles: solo que hay algo nuevo',
    },
    {
      sw: 'deadlines',
      title: 'Recordatorios de plazos',
      hint: LEAD_TEXT[data.deadlineLead],
    },
  ];
  return (
    <>
      <SectionTitle>Cómo quieres enterarte</SectionTitle>
      <IonList inset style={{ margin: 0 }}>
        {rows.map(({ sw, title, hint }) => (
          <IonItem key={sw} lines="inset">
            <IonToggle
              className="ion-text-wrap"
              checked={isOn(data, sw)}
              onIonChange={(e) => void toggle(sw, e.detail.checked)}
            >
              <div
                style={{
                  display: 'grid',
                  gap: 2,
                  padding: '10px 0',
                  whiteSpace: 'normal',
                }}
              >
                <span style={{ fontWeight: 600 }}>{title}</span>
                <Muted>{hint}</Muted>
              </div>
            </IonToggle>
          </IonItem>
        ))}
      </IonList>
      <Muted>Cada uno elige lo suyo: esto solo cambia tus avisos.</Muted>
    </>
  );
}
