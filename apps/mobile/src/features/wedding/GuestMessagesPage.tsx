import { IonButton, IonList, useIonViewWillEnter } from '@ionic/react';
import { useRef, useState, type ReactNode } from 'react';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import {
  feedbackSummary,
  isSurveyPending,
  mailsText,
  saveFeedback,
  useFeedback,
  useSurvey,
  type FeedbackPatch,
} from './survey';
import { SurveyCard } from './SurveyCard';
import { Muted, Screen, SectionTitle, Switch } from './ui';
import { useMyWedding } from './use-my-wedding';

/** Sin tocar «Ver más». */
const FIRST = 3;

/** Lo que han escrito los invitados a los novios. No lo lee nadie más. */
export default function GuestMessagesPage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const { data, setData, error, reload } = useFeedback(weddingId);
  const survey = useSurvey(weddingId);
  const [all, setAll] = useState(false);
  // Con dos toques seguidos, la respuesta del primero no deshace el segundo.
  const last = useRef(0);

  const reloadAll = () => Promise.all([reload(), survey.reload()]);
  useIonViewWillEnter(() => {
    if (weddingId) void reloadAll();
  });

  async function change(body: FeedbackPatch) {
    if (!data || !weddingId) return;
    const turn = ++last.current;
    setData({ ...data, ...body });
    let problem: unknown;
    try {
      const res = await saveFeedback(weddingId, body);
      if (res.data) {
        if (turn === last.current) setData(res.data);
        return;
      }
      problem = res.error;
    } catch {
      problem = { message: 'Sin conexión: no se ha guardado' };
    }
    toast.warning(apiMessage(problem, 'No se pudo guardar'));
    setData(data);
  }

  const shell = (children: ReactNode) => (
    <Screen title="Mensajes de la boda" back="/tabs/home" onRefresh={reloadAll}>
      {children}
    </Screen>
  );
  if (wedding.status === 'none')
    return shell(<EmptyState title="No tenéis una boda enlazada" />);
  if ((error && !data) || (survey.error && !survey.data))
    return shell(<ErrorState onRetry={() => void reloadAll()} />);
  if (!data || !survey.data) return shell(<SkeletonList rows={6} />);

  const { messages } = data;
  const { state } = survey.data;
  return shell(
    <>
      <Muted>{feedbackSummary(data, state)}</Muted>
      {isSurveyPending(survey.data) && <SurveyCard survey={survey.data} />}
      {messages.slice(0, all ? undefined : FIRST).map((m) => (
        <figure key={m.id} className="bodas-card bodas-quote">
          <blockquote>{m.text}</blockquote>
          <figcaption>{m.name}</figcaption>
        </figure>
      ))}
      {messages.length > FIRST && (
        <IonButton fill="outline" onClick={() => setAll(!all)}>
          {all ? 'Ver menos' : 'Ver más mensajes'}
        </IonButton>
      )}

      <SectionTitle>La encuesta a los invitados</SectionTitle>
      {state === 'CLOSED' ? (
        <Muted>Ya está cerrada: no se pregunta a nadie más.</Muted>
      ) : (
        <IonList inset style={{ margin: 0 }}>
          <Switch
            title="Preguntar a los invitados"
            note={mailsText(data)}
            checked={data.askGuests}
            disabled={false}
            onChange={(askGuests) => {
              if (askGuests !== data.askGuests)
                void change(
                  askGuests ? { askGuests } : { askGuests, askMessage: false },
                );
            }}
          />
          <Switch
            title="Pedirles un mensaje"
            note="Solo lo leéis vosotros"
            checked={data.askGuests && data.askMessage}
            disabled={!data.askGuests}
            onChange={(askMessage) => {
              if (askMessage !== data.askMessage) void change({ askMessage });
            }}
          />
        </IonList>
      )}
    </>,
  );
}
