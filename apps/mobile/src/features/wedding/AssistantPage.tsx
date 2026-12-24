import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonPage,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { addOutline, arrowUp, sparklesOutline } from 'ionicons/icons';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/auth.store';
import { toast } from '@/lib/toast';
import { apiMessage, dateTime } from './format';

type AiMessage = components['schemas']['AiMessageDto'];
type Draft = components['schemas']['AssistantDraftDto'];

/** Agente de los novios (lo crea el seed de bodas). */
const AGENT = 'unaly-novios';
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid';
const CHIPS = [
  '¿Qué nos queda por hacer?',
  '¿Quién no ha confirmado?',
  '¿Cuánto nos queda por pagar?',
  '¿A qué hora empieza cada cosa el día de la boda?',
];

/**
 * "Pregunta a Unaly": chat a pantalla completa con el asistente de la
 * pareja. Lo que propone enviar (un mensaje a la organización) o guardar (un
 * recordatorio) sale como tarjeta y no se hace hasta que pulsáis el botón.
 */
export default function AssistantPage() {
  const user = useAuthStore((s) => s.user);
  const [convId, setConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const content = useRef<HTMLIonContentElement>(null);

  // Retoma la última conversación.
  useEffect(() => {
    void (async () => {
      const res = await apiClient.GET('/ai/agents/{code}/conversations', {
        params: { path: { code: AGENT } },
      });
      if (res.error) {
        setUnavailable(apiMessage(res.error, '') === 'AGENT_NOT_FOUND');
        return;
      }
      const last = res.data?.[0];
      if (last) await load(last.id);
    })();
  }, []);

  useEffect(() => {
    void content.current?.scrollToBottom(200);
  }, [messages.length, drafts.length, busy]);

  async function load(id: string) {
    const [m, d] = await Promise.all([
      apiClient.GET('/ai/agents/{code}/conversations/{id}/messages', {
        params: { path: { code: AGENT, id } },
      }),
      apiClient.GET('/wedding-assistant/drafts', {
        params: { query: { conversationId: id } },
      }),
    ]);
    setConvId(id);
    if (!m.data) {
      toast.warning(apiMessage(m.error, 'No se pudo cargar la conversación'));
      return;
    }
    setMessages(m.data);
    setDrafts(d.data ?? []);
  }

  async function send(raw: string) {
    const message = raw.trim();
    if (!message || busy) return;
    setBusy(true);
    setText('');
    const now = new Date().toISOString();
    setMessages((xs) => [
      ...xs,
      {
        id: `tmp-${now}`,
        role: 'USER',
        content: message,
        toolsUsed: [],
        imageCount: 0,
        createdAt: now,
      },
    ]);
    const res = await apiClient.POST('/ai/agents/{code}/chat', {
      params: { path: { code: AGENT } },
      body: { message, conversationId: convId ?? undefined, timeZone: TZ },
    });
    if (res.error || !res.data) {
      setBusy(false);
      setText(message);
      setMessages((xs) => xs.filter((x) => x.id !== `tmp-${now}`));
      const msg = apiMessage(res.error, '');
      toast.warning(
        msg && msg !== 'AI_PROVIDER_ERROR'
          ? msg
          : 'No hemos podido contestar. Probad otra vez en un momento.',
      );
      return;
    }
    await load(res.data.conversationId);
    setBusy(false);
  }

  function newChat() {
    setConvId(null);
    setMessages([]);
    setDrafts([]);
  }

  const items = interleave(messages, drafts);

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/tabs/home" text="" aria-label="Volver" />
          </IonButtons>
          <IonTitle>Pregunta a Unaly</IonTitle>
          <IonButtons slot="end">
            <IonButton aria-label="Nueva conversación" onClick={newChat}>
              <IonIcon slot="icon-only" icon={addOutline} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent ref={content}>
        <div style={{ padding: 16,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr)',
            gap: 14,
          }}>
          {unavailable ? (
            <Empty
              title="El asistente aún no está activado"
              text="La organización tiene que activarlo. Mientras, podéis escribirles en Mensajes."
            />
          ) : items.length === 0 ? (
            <div style={{ display: 'grid', gap: 12, paddingTop: 24 }}>
              <Empty
                title={`Hola, ${user?.firstName?.trim() || 'pareja'}`}
                text="Preguntadme lo que queráis sobre vuestra boda: invitados, pagos, tareas o el día."
              />
              {CHIPS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => void send(c)}
                  className="bodas-card"
                  style={{
                    textAlign: 'left',
                    font: 'inherit',
                    fontSize: 'var(--fs-md)',
                    fontWeight: 600,
                    color: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
          ) : (
            items.map((it) =>
              it.kind === 'message' ? (
                <Bubble key={it.m.id} m={it.m} />
              ) : (
                <DraftCard
                  key={it.d.id}
                  d={it.d}
                  onChange={(nd) =>
                    setDrafts((xs) => xs.map((x) => (x.id === nd.id ? nd : x)))
                  }
                />
              ),
            )
          )}
          {busy && (
            <div
              style={{
                display: 'flex',
                gap: 8,
                alignItems: 'center',
                color: 'var(--core-muted)',
                fontSize: 'var(--fs-sm)',
              }}
            >
              <IonSpinner name="dots" /> Mirando vuestros datos…
            </div>
          )}
        </div>
      </IonContent>
      <IonFooter>
        <IonToolbar>
          {items.length > 0 && (
            <div
              style={{
                display: 'flex',
                gap: 6,
                overflowX: 'auto',
                padding: '6px 10px 0',
              }}
            >
              {CHIPS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => void send(c)}
                  className="bodas-pill"
                  style={{
                    flex: 'none',
                    border: '1px solid var(--core-border)',
                    font: 'inherit',
                    fontSize: 'var(--fs-sm)',
                    padding: '6px 12px',
                    cursor: 'pointer',
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: 6,
              padding: '6px 8px',
            }}
          >
            <IonTextarea
              aria-label="Pregunta"
              autoGrow
              rows={1}
              placeholder="Preguntad lo que queráis…"
              value={text}
              disabled={unavailable}
              onIonInput={(e) => setText(e.detail.value ?? '')}
              style={{
                background: 'var(--core-surface-inset)',
                borderRadius: 18,
                padding: '0 12px',
                flex: 1,
                maxHeight: 140,
              }}
            />
            <IonButton
              aria-label="Preguntar"
              shape="round"
              disabled={!text.trim() || busy || unavailable}
              onClick={() => void send(text)}
            >
              <IonIcon slot="icon-only" icon={arrowUp} />
            </IonButton>
          </div>
        </IonToolbar>
      </IonFooter>
    </IonPage>
  );
}

type Item = { kind: 'message'; m: AiMessage } | { kind: 'draft'; d: Draft };

function interleave(messages: AiMessage[], drafts: Draft[]): Item[] {
  const out: Item[] = [];
  const rest = [...drafts];
  for (const m of messages) {
    out.push({ kind: 'message', m });
    if (m.role === 'ASSISTANT')
      while (rest.length && rest[0].createdAt <= m.createdAt)
        out.push({ kind: 'draft', d: rest.shift()! });
  }
  for (const d of rest) out.push({ kind: 'draft', d });
  return out;
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div style={{ display: 'grid', justifyItems: 'center', gap: 8 }}>
      <span className="core-tint-icon" style={{ width: 48, height: 48 }}>
        <IonIcon icon={sparklesOutline} style={{ fontSize: 22 }} />
      </span>
      <h2 className="core-title" style={{ margin: 0, fontSize: 'var(--fs-xl)' }}>
        {title}
      </h2>
      <p
        style={{
          margin: 0,
          textAlign: 'center',
          color: 'var(--core-muted)',
          fontSize: 'var(--fs-md)',
        }}
      >
        {text}
      </p>
    </div>
  );
}

function Bubble({ m }: { m: AiMessage }) {
  const mine = m.role === 'USER';
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        justifyItems: mine ? 'end' : 'start',
      }}
    >
      <div
        style={{
          maxWidth: mine ? '82%' : '100%',
          padding: mine ? '9px 13px' : '2px 0',
          borderRadius: 18,
          fontSize: 'var(--fs-md)',
          lineHeight: 1.45,
          background: mine ? 'var(--ion-color-primary)' : 'transparent',
          color: mine
            ? 'var(--ion-color-primary-contrast)'
            : 'var(--ion-text-color)',
          whiteSpace: mine ? 'pre-wrap' : undefined,
          overflowWrap: 'anywhere',
        }}
      >
        {mine ? m.content : <RichText text={m.content} />}
      </div>
    </div>
  );
}

function DraftCard({
  d,
  onChange,
}: {
  d: Draft;
  onChange: (d: Draft) => void;
}) {
  const isMsg = d.kind === 'MESSAGE';
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState((isMsg ? d.body : d.title) ?? '');
  const [busy, setBusy] = useState(false);

  async function act(action: 'confirm' | 'discard') {
    setBusy(true);
    const res =
      action === 'confirm'
        ? await apiClient.POST('/wedding-assistant/drafts/{id}/confirm', {
            params: { path: { id: d.id } },
            body: editing ? (isMsg ? { body: value } : { title: value }) : {},
          })
        : await apiClient.POST('/wedding-assistant/drafts/{id}/discard', {
            params: { path: { id: d.id } },
          });
    setBusy(false);
    if (res.error || !res.data) {
      toast.warning(apiMessage(res.error, 'No se ha podido completar'));
      return;
    }
    onChange(res.data);
    if (res.data.status === 'DONE')
      toast.success(isMsg ? 'Mensaje enviado' : 'Recordatorio guardado');
  }

  return (
    <div
      className="bodas-card"
      style={{
        display: 'grid',
        gap: 10,
        borderColor: 'var(--bodas-plum-soft)',
      }}
    >
      <div
        style={{
          fontSize: 'var(--fs-xs)',
          fontWeight: 800,
          letterSpacing: '.06em',
          textTransform: 'uppercase',
          color: 'var(--ion-color-primary)',
        }}
      >
        {isMsg ? 'Mensaje para revisar' : 'Recordatorio para revisar'}
      </div>
      <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--core-muted)' }}>
        {isMsg
          ? `Para: ${d.to ?? 'Organización'}`
          : `${d.dueAt ? dateTime(d.dueAt) : ''}${d.weddingTitle ? ` · ${d.weddingTitle}` : ''}`}
      </div>
      {editing ? (
        <IonTextarea
          aria-label={isMsg ? 'Mensaje' : 'Recordatorio'}
          autoGrow
          value={value}
          onIonInput={(e) => setValue(e.detail.value ?? '')}
          style={{
            background: 'var(--core-surface-inset)',
            borderRadius: 12,
            padding: '0 10px',
          }}
        />
      ) : (
        <div style={{ fontSize: 'var(--fs-md)', whiteSpace: 'pre-wrap' }}>
          {isMsg ? d.body : d.title}
        </div>
      )}
      {d.status === 'PENDING' ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <IonButton
            size="small"
            disabled={busy || !value.trim()}
            onClick={() => void act('confirm')}
          >
            {isMsg ? 'Enviar' : 'Guardar'}
          </IonButton>
          {!editing && (
            <IonButton
              size="small"
              fill="outline"
              onClick={() => setEditing(true)}
            >
              Editar
            </IonButton>
          )}
          <IonButton
            size="small"
            fill="clear"
            color="medium"
            disabled={busy}
            onClick={() => void act('discard')}
          >
            Descartar
          </IonButton>
        </div>
      ) : (
        <div
          style={{
            fontSize: 'var(--fs-sm)',
            fontWeight: 700,
            color:
              d.status === 'DONE' ? 'var(--bodas-green)' : 'var(--core-muted)',
          }}
        >
          {d.status === 'DONE'
            ? isMsg
              ? 'Enviado'
              : 'Guardado'
            : 'Descartado'}
        </div>
      )}
    </div>
  );
}

/** Párrafos, listas con "-" o "1." y **negritas**. */
function RichText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length)
      blocks.push(
        <p key={blocks.length} style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
          {inline(para.join('\n'))}
        </p>,
      );
    if (list.length)
      blocks.push(
        <ul key={blocks.length} style={{ margin: 0, paddingLeft: 20 }}>
          {list.map((l, i) => (
            <li key={i}>{inline(l)}</li>
          ))}
        </ul>,
      );
    para = [];
    list = [];
  };
  for (const line of text.split('\n')) {
    const item = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (item) {
      if (para.length) flush();
      list.push(item[1]);
    } else if (!line.trim()) flush();
    else {
      if (list.length) flush();
      para.push(line.replace(/^#{1,6}\s+/, ''));
    }
  }
  flush();
  return <div style={{ display: 'grid', gap: 8 }}>{blocks}</div>;
}

function inline(s: string): ReactNode {
  return s
    .split(/(\*\*[^*]+\*\*)/g)
    .map((p, i) =>
      p.startsWith('**') && p.endsWith('**') ? (
        <strong key={i}>{p.slice(2, -2)}</strong>
      ) : (
        <Fragment key={i}>{p}</Fragment>
      ),
    );
}
