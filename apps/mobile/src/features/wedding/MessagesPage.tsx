import { useState } from 'react';
import { useHistory } from 'react-router-dom';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonNote,
  IonTextarea,
  IonTitle,
  IonToolbar,
  useIonViewWillEnter,
} from '@ionic/react';
import { createOutline } from 'ionicons/icons';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage, dateTime, personName } from './format';
import { useUnreadMessages, type Thread } from './messages';
import { Screen } from './ui';
import { useLoad } from './use-load';
import { useWeddingId } from './use-my-wedding';

const title = (t: Thread) => t.subject || t.wedding?.title || 'Conversación';

/** Conversaciones de los novios con la organización. */
export default function MessagesPage() {
  const weddingId = useWeddingId();
  const history = useHistory();
  const refreshUnread = useUnreadMessages((s) => s.refresh);
  const { data, error, reload, loading } = useLoad<Thread[]>(weddingId, () =>
    apiClient.GET('/wedding-threads', { params: { query: { weddingId } } }),
  );
  const [composing, setComposing] = useState(false);

  useIonViewWillEnter(() => {
    void reload();
    void refreshUnread();
  });

  return (
    <Screen
      title="Mensajes"
      onRefresh={() => Promise.all([reload(), refreshUnread()])}
      end={
        <IonButton
          aria-label="Nueva conversación"
          onClick={() => setComposing(true)}
          disabled={!weddingId}
        >
          <IonIcon slot="icon-only" icon={createOutline} />
        </IonButton>
      }
    >
      {error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : loading || !data ? (
        <SkeletonList rows={4} />
      ) : data.length === 0 ? (
        <EmptyState
          title="Sin mensajes todavía"
          description="Escribid a vuestra coordinadora cuando queráis: todo queda aquí, sin perderse entre chats."
          actionLabel="Escribir"
          onAction={() => setComposing(true)}
        />
      ) : (
        <IonList inset style={{ margin: 0 }}>
          {data.map((t) => (
            <IonItem
              key={t.id}
              button
              routerLink={`/tabs/mensajes/${t.id}`}
              detail={false}
            >
              <IonLabel className="ion-text-wrap">
                <div style={{ fontWeight: t.unread ? 800 : 600 }}>
                  {title(t)}
                </div>
                {t.lastMessage && (
                  <p>
                    {t.lastMessage.author
                      ? `${t.lastMessage.author.firstName ?? personName(t.lastMessage.author)}: `
                      : ''}
                    {t.lastMessage.body}
                  </p>
                )}
              </IonLabel>
              <IonNote
                slot="end"
                style={{
                  display: 'grid',
                  gap: 4,
                  justifyItems: 'end',
                  fontSize: 'var(--fs-xs)',
                }}
              >
                {dateTime(t.lastMessageAt)}
                {t.unread > 0 && (
                  <span
                    style={{
                      background: 'var(--ion-color-primary)',
                      color: '#fff',
                      borderRadius: 999,
                      padding: '0 7px',
                      fontWeight: 700,
                    }}
                  >
                    {t.unread}
                  </span>
                )}
              </IonNote>
            </IonItem>
          ))}
        </IonList>
      )}
      <NewThreadModal
        open={composing}
        weddingId={weddingId}
        onClose={() => setComposing(false)}
        onCreated={(id) => {
          setComposing(false);
          void reload();
          history.push(`/tabs/mensajes/${id}`);
        }}
      />
    </Screen>
  );
}

function NewThreadModal({
  open,
  weddingId,
  onClose,
  onCreated,
}: {
  open: boolean;
  weddingId: string | undefined;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  async function send() {
    if (!weddingId || !body.trim()) return;
    setSending(true);
    const { data, error } = await apiClient.POST('/wedding-threads', {
      body: {
        weddingId,
        subject: subject.trim() || null,
        includesCouple: true,
        body: body.trim(),
      },
    });
    setSending(false);
    if (error || !data) {
      toast.warning(apiMessage(error, 'No se pudo enviar'));
      return;
    }
    setSubject('');
    setBody('');
    onCreated(data.thread.id);
  }

  return (
    <IonModal isOpen={open} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>Cancelar</IonButton>
          </IonButtons>
          <IonTitle>Nuevo mensaje</IonTitle>
          <IonButtons slot="end">
            <IonButton
              strong
              disabled={!body.trim() || sending}
              onClick={() => void send()}
            >
              Enviar
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <p style={{ color: 'var(--core-muted)', marginTop: 0 }}>
          Le llega a la organización de vuestra boda.
        </p>
        <IonInput
          label="Asunto (opcional)"
          labelPlacement="stacked"
          fill="outline"
          value={subject}
          onIonInput={(e) => setSubject(e.detail.value ?? '')}
          placeholder="Canción del primer baile"
        />
        <div style={{ height: 12 }} />
        <IonTextarea
          label="Mensaje"
          labelPlacement="stacked"
          fill="outline"
          autoGrow
          rows={5}
          value={body}
          onIonInput={(e) => setBody(e.detail.value ?? '')}
        />
      </IonContent>
    </IonModal>
  );
}
