import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonPage,
  IonTextarea,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { attachOutline, send } from 'ionicons/icons';
import { apiClient } from '@/api/client';
import { ErrorState, SkeletonList } from '@/components/ux';
import { useAuthStore } from '@/store/auth.store';
import { toast } from '@/lib/toast';
import { openStoredFile } from './files';
import { apiMessage, dateTime, personName } from './format';
import {
  ROLE_LABEL,
  useUnreadMessages,
  type Message,
  type ThreadDetail,
} from './messages';

/** Una conversación: burbujas y caja para escribir. Se refresca cada 15 s. */
export default function ThreadPage() {
  const { id } = useParams<{ id: string }>();
  const me = useAuthStore((s) => s.user?.id);
  const refreshUnread = useUnreadMessages((s) => s.refresh);
  const [data, setData] = useState<ThreadDetail | null>(null);
  const [error, setError] = useState<'offline' | 'missing' | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const content = useRef<HTMLIonContentElement>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const res = await apiClient.GET('/wedding-threads/{threadId}', {
        params: { path: { threadId: id } },
      });
      if (!active) return;
      if (res.data) {
        setData(res.data);
        setError(null);
        void refreshUnread();
      } else setError(res.response.status >= 500 ? 'offline' : 'missing');
    };
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [id, refreshUnread]);

  const count = data?.messages.length ?? 0;
  useEffect(() => {
    void content.current?.scrollToBottom(200);
  }, [count]);

  async function post() {
    if (!body.trim()) return;
    setSending(true);
    const res = await apiClient.POST('/wedding-threads/{threadId}/messages', {
      params: { path: { threadId: id } },
      body: { body: body.trim() },
    });
    setSending(false);
    if (res.error || !res.data)
      toast.warning(apiMessage(res.error, 'No se pudo enviar'));
    else {
      setData(res.data);
      setBody('');
    }
  }

  const t = data?.thread;
  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/tabs/mensajes" text="" aria-label="Volver" />
          </IonButtons>
          <IonTitle>
            {t ? t.subject || t.wedding?.title || 'Conversación' : 'Mensajes'}
          </IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent ref={content}>
        <div style={{ padding: 16,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr)',
            gap: 12,
          }}>
          {error === 'missing' ? (
            <ErrorState message="No encontramos esta conversación." />
          ) : !data && error === 'offline' ? (
            <ErrorState message="No hay conexión. Se cargará sola al volver." />
          ) : !data ? (
            <SkeletonList rows={4} />
          ) : (
            data.messages.map((m) => (
              <Bubble key={m.id} m={m} mine={!!me && m.author?.id === me} />
            ))
          )}
        </div>
      </IonContent>
      <IonFooter>
        <IonToolbar>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: 6,
              padding: '6px 8px',
            }}
          >
            <IonTextarea
              aria-label="Mensaje"
              autoGrow
              rows={1}
              placeholder="Escribid aquí…"
              value={body}
              onIonInput={(e) => setBody(e.detail.value ?? '')}
              style={{
                background: 'var(--core-surface-inset)',
                borderRadius: 18,
                padding: '0 12px',
                flex: 1,
                maxHeight: 140,
              }}
            />
            <IonButton
              aria-label="Enviar"
              shape="round"
              disabled={!body.trim() || sending}
              onClick={() => void post()}
            >
              <IonIcon slot="icon-only" icon={send} />
            </IonButton>
          </div>
        </IonToolbar>
      </IonFooter>
    </IonPage>
  );
}

function Bubble({ m, mine }: { m: Message; mine: boolean }) {
  const name = mine
    ? 'Vosotros'
    : m.author
      ? personName(m.author)
      : ROLE_LABEL[m.authorRole];
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        justifyItems: mine ? 'end' : 'start',
        gap: 3,
      }}
    >
      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--core-muted)' }}>
        {mine ? '' : `${name} · ${ROLE_LABEL[m.authorRole]} · `}
        {dateTime(m.createdAt)}
      </span>
      <div
        style={{
          maxWidth: '82%',
          padding: '9px 13px',
          borderRadius: 18,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
          fontSize: 'var(--fs-md)',
          lineHeight: 1.4,
          background: mine ? 'var(--ion-color-primary)' : 'var(--core-surface)',
          color: mine
            ? 'var(--ion-color-primary-contrast)'
            : 'var(--ion-text-color)',
          border: mine ? undefined : '1px solid var(--core-border)',
        }}
      >
        {m.body}
      </div>
      {m.file && (
        <IonButton
          size="small"
          fill="clear"
          onClick={() => void openStoredFile(m.file!.id)}
        >
          <IonIcon slot="start" icon={attachOutline} />
          {m.file.originalName}
        </IonButton>
      )}
    </div>
  );
}
