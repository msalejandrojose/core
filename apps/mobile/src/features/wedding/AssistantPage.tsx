import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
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
import { useAgents, type Agent, type Placement } from './agents';
import { DraftCard, type Draft } from './DraftCard';
import { apiMessage } from './format';

type AiMessage = components['schemas']['AiMessageDto'];

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid';
const CHIPS: Record<Placement, string[]> = {
  assistant: [
    '¿Qué nos queda por hacer?',
    '¿Quién no ha confirmado?',
    '¿Cuánto nos queda por pagar?',
    '¿A qué hora empieza cada cosa el día de la boda?',
  ],
  budget: [
    '¿Cuánto nos cuestan las flores?',
    'Queremos hacer la prueba de menú',
    'Queremos ver la finca otra vez',
  ],
};

/** "Pregunta a Unaly": el asistente de la pareja, o los que haya en su sitio. */
export default function AssistantPage() {
  const agents = useAgents('assistant');
  const [chosen, setChosen] = useState<string | null>(null);
  const list = agents.data ?? [];
  const agent = list.find((a) => a.code === chosen) ?? list[0];
  return (
    <AgentChat
      key={agent?.code ?? ''}
      code={agent?.code ?? null}
      off={!!agents.data && !agent}
      failed={agents.error && !agents.data}
      title={list.length > 1 ? agent.name : 'Pregunta a Unaly'}
      placement="assistant"
      back="/tabs/home"
      others={list.length > 1 ? list : []}
      onChoose={setChosen}
    />
  );
}

/** Un agente abierto desde Presupuesto. */
export function BudgetAgentPage() {
  const { code } = useParams<{ code: string }>();
  const agents = useAgents('budget');
  const agent = agents.data?.find((a) => a.code === code);
  return (
    <AgentChat
      key={agent?.code ?? ''}
      code={agent?.code ?? null}
      off={!!agents.data && !agent}
      failed={agents.error && !agents.data}
      title={agent?.name ?? 'Presupuesto'}
      placement="budget"
      back="/tabs/pagos"
    />
  );
}

/**
 * Chat a pantalla completa con un agente. Lo que propone enviar, guardar o
 * reservar sale como tarjeta y no se hace hasta que pulsáis el botón.
 */
function AgentChat({
  code,
  off: unavailable,
  failed,
  title,
  placement,
  back,
  others = [],
  onChoose,
}: {
  code: string | null;
  /** No hay ninguno encendido en este sitio. */
  off: boolean;
  failed: boolean;
  title: string;
  placement: Placement;
  back: string;
  others?: Agent[];
  onChoose?: (code: string) => void;
}) {
  const user = useAuthStore((s) => s.user);
  const [convId, setConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const content = useRef<HTMLIonContentElement>(null);

  // Retoma la última conversación.
  useEffect(() => {
    if (!code) return;
    void (async () => {
      const res = await apiClient.GET('/ai/agents/{code}/conversations', {
        params: { path: { code } },
      });
      const last = res.data?.[0];
      if (last) await load(last.id);
    })();
    // Cada agente monta su propia pantalla (key): solo al abrirla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void content.current?.scrollToBottom(200);
  }, [messages.length, drafts.length, busy]);

  async function load(id: string) {
    const [m, d] = await Promise.all([
      apiClient.GET('/ai/agents/{code}/conversations/{id}/messages', {
        params: { path: { code: code!, id } },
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
    if (!message || busy || !code) return;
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
      params: { path: { code } },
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
            <IonBackButton defaultHref={back} text="" aria-label="Volver" />
          </IonButtons>
          <IonTitle>{title}</IonTitle>
          <IonButtons slot="end">
            <IonButton aria-label="Nueva conversación" onClick={newChat}>
              <IonIcon slot="icon-only" icon={addOutline} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent ref={content}>
        <div
          style={{
            padding: 16,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr)',
            gap: 14,
          }}
        >
          {others.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {others.map((a) => (
                <button
                  key={a.code}
                  type="button"
                  aria-pressed={a.code === code}
                  onClick={() => onChoose?.(a.code)}
                  className={`bodas-pill${a.code === code ? ' bodas-pill--plum' : ''}`}
                  style={{
                    border: '1px solid var(--core-border)',
                    font: 'inherit',
                    fontSize: 'var(--fs-sm)',
                    fontWeight: 700,
                    minHeight: 44,
                    padding: '0 14px',
                    cursor: 'pointer',
                  }}
                >
                  {a.name}
                </button>
              ))}
            </div>
          )}
          <p
            style={{
              margin: 0,
              color: 'var(--core-muted)',
              fontSize: 'var(--fs-sm)',
            }}
          >
            Os contesta una inteligencia artificial, no una persona. Puede
            equivocarse.
          </p>
          {failed ? (
            <Empty
              title="No hemos podido abrirlo"
              text="Comprobad la conexión y volved a entrar."
            />
          ) : unavailable ? (
            <Empty
              title="Ahora no está disponible"
              text="Podéis escribir a la organización en Mensajes."
            />
          ) : !code ? (
            <IonSpinner style={{ margin: '40px auto' }} />
          ) : items.length === 0 ? (
            <div style={{ display: 'grid', gap: 12, paddingTop: 24 }}>
              <Empty
                title={`Hola, ${user?.firstName?.trim() || 'pareja'}`}
                text={
                  placement === 'budget'
                    ? 'Os ayudo con los precios de vuestra boda y con las citas para probar el menú o ver la finca.'
                    : 'Preguntadme lo que queráis sobre vuestra boda: invitados, pagos, tareas o el día.'
                }
              />
              {CHIPS[placement].map((c) => (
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
              {CHIPS[placement].map((c) => (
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
              disabled={!code}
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
              disabled={!text.trim() || busy || !code}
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
      <h2
        className="core-title"
        style={{ margin: 0, fontSize: 'var(--fs-xl)' }}
      >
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
