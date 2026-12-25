import {
  IonButton,
  IonIcon,
  IonTextarea,
  useIonAlert,
  useIonViewWillEnter,
} from '@ionic/react';
import { checkmarkOutline } from 'ionicons/icons';
import { useState, type ReactNode } from 'react';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import { StarPicker } from './Stars';
import {
  canSend,
  deleteReview,
  IMPROVE_QUESTION,
  publishReview,
  sendSurvey,
  shortDay,
  useSurvey,
  VENUE_QUESTION,
  WITHDRAWN,
  type Survey,
  type SurveyAnswers,
  type SurveyQuestion,
} from './survey';
import { Muted, Screen } from './ui';
import { useBackCloses } from './use-back-closes';
import { useMyWedding } from './use-my-wedding';

type Step = 'rate' | 'review' | 'done';
const HOME = '/tabs/home';

/** Tras la boda: las notas, la reseña de la finca y las gracias. */
export default function SurveyPage() {
  const wedding = useMyWedding();
  const weddingId = wedding.status === 'ok' ? wedding.wedding.id : undefined;
  const { data, setData, error, reload } = useSurvey(weddingId);

  useIonViewWillEnter(() => {
    // Con algo a medio escribir no se recarga: `Steps` guarda lo suyo.
    if (weddingId && !data) void reload();
  });

  const shell = (children: ReactNode) => (
    <Screen title="¿Cómo fue todo?" back={HOME}>
      {children}
    </Screen>
  );
  if (wedding.status === 'none')
    return shell(<EmptyState title="No tenéis una boda enlazada" />);
  if (error && !data)
    return shell(<ErrorState onRetry={() => void reload()} />);
  if (!data || !weddingId) return shell(<SkeletonList rows={6} />);
  if (data.state === 'NOT_YET')
    return shell(
      <EmptyState
        title="Todavía es pronto"
        description="Aquí nos contaréis cómo fue, desde el día siguiente a la boda."
      />,
    );
  if (data.state === 'CLOSED' && !data.answers && !data.review)
    return shell(
      <>
        <EmptyState
          title="La encuesta está cerrada"
          description="Se podía contestar hasta 30 días después de la boda."
        />
        <MessagesLink />
      </>,
    );
  return <Steps weddingId={weddingId} data={data} setData={setData} />;
}

const MessagesLink = () => (
  <IonButton fill="outline" routerLink="/tabs/home/mensajes-invitados">
    Leer los mensajes de los invitados
  </IonButton>
);

function Steps({
  weddingId,
  data,
  setData,
}: {
  weddingId: string;
  data: Survey;
  setData: (s: Survey) => void;
}) {
  const isOpen = data.state === 'OPEN';
  const [step, setStep] = useState<Step>(
    isOpen && !data.answers ? 'rate' : 'done',
  );
  const [answers, setAnswers] = useState<SurveyAnswers>(
    (data.answers as SurveyAnswers | null) ?? {},
  );
  const [busy, setBusy] = useState(false);

  async function run(
    action: () => Promise<{ data?: Survey; error?: unknown }>,
    next: Step,
  ): Promise<boolean> {
    setBusy(true);
    try {
      const res = await action();
      if (!res.data) {
        toast.warning(apiMessage(res.error, 'No se pudo guardar'));
        return false;
      }
      setData(res.data);
      setStep(next);
      return true;
    } catch {
      toast.warning('Sin conexión: no se ha guardado');
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (step === 'rate')
    return (
      <Screen
        title="¿Cómo fue todo?"
        back={HOME}
        footer={
          <IonButton
            expand="block"
            disabled={busy || !canSend(data.questions, answers)}
            onClick={() =>
              void run(
                () => sendSurvey(weddingId, answers),
                data.venueName && !data.review ? 'review' : 'done',
              )
            }
          >
            {data.venueName && !data.review ? 'Enviar y seguir' : 'Enviar'}
          </IonButton>
        }
      >
        {data.closesOn && (
          <Muted>Podéis responder hasta el {shortDay(data.closesOn)}</Muted>
        )}
        {data.questions.map((q) => (
          <Question
            key={q.key}
            question={q}
            value={answers[q.key]}
            onChange={(v) => setAnswers((a) => ({ ...a, [q.key]: v }))}
          />
        ))}
      </Screen>
    );
  if (step === 'review')
    return (
      <ReviewForm
        data={data}
        rating={
          typeof answers[VENUE_QUESTION] === 'number'
            ? (answers[VENUE_QUESTION] as number)
            : null
        }
        busy={busy}
        onBack={() => setStep(data.review ? 'done' : 'rate')}
        onSkip={() => setStep('done')}
        onPublish={(body) =>
          void run(() => publishReview(weddingId, body), 'done')
        }
      />
    );
  return (
    <Done
      data={data}
      busy={busy}
      onRate={() => setStep('rate')}
      onReview={() => setStep('review')}
      onDelete={() =>
        void run(() => deleteReview(weddingId), 'done').then(
          (ok) => ok && toast.success('Reseña borrada'),
        )
      }
    />
  );
}

function Question({
  question: q,
  value,
  onChange,
}: {
  question: SurveyQuestion;
  value: string | number | undefined;
  onChange: (v: string | number) => void;
}) {
  if (q.kind === 'TEXT')
    return (
      <div className="bodas-question">
        <strong id={`q-${q.key}`}>{q.label}</strong>
        <IonTextarea
          aria-labelledby={`q-${q.key}`}
          rows={3}
          autoGrow
          maxlength={2000}
          value={String(value ?? '')}
          onIonInput={(e) => onChange(e.detail.value ?? '')}
        />
        <Muted>
          {!q.required && 'Opcional. '}
          {q.key === IMPROVE_QUESTION
            ? 'No se publica: lo leen la finca y Unaly.'
            : 'No se publica: lo lee Unaly.'}
        </Muted>
      </div>
    );
  return (
    <div className="bodas-question">
      <strong>
        {q.label}
        {!q.required && <Muted> (opcional)</Muted>}
      </strong>
      {q.kind === 'STARS' ? (
        <StarPicker
          label={q.label}
          value={typeof value === 'number' ? value : null}
          onPick={onChange}
        />
      ) : (
        <div className="bodas-chips" role="group" aria-label={q.label}>
          <button
            type="button"
            aria-pressed={value === 'yes'}
            onClick={() => onChange('yes')}
          >
            Sí
          </button>
          <button
            type="button"
            aria-pressed={value === 'no'}
            onClick={() => onChange('no')}
          >
            No
          </button>
        </div>
      )}
    </div>
  );
}

function ReviewForm({
  data,
  rating: given,
  busy,
  onBack,
  onSkip,
  onPublish,
}: {
  data: Survey;
  rating: number | null;
  busy: boolean;
  onBack: () => void;
  onSkip: () => void;
  onPublish: (body: {
    rating: number;
    text: string;
    signsWithNames: boolean;
  }) => void;
}) {
  const { review } = data;
  const [rating, setRating] = useState(review?.rating ?? given);
  const [text, setText] = useState(review?.text ?? '');
  const [signsWithNames, setSigns] = useState(review?.signsWithNames ?? true);
  useBackCloses(true, onBack);

  return (
    <Screen
      title="Vuestra reseña"
      onBack={onBack}
      footer={
        <>
          <IonButton
            expand="block"
            disabled={busy || !rating || !text.trim()}
            onClick={() =>
              rating && onPublish({ rating, text: text.trim(), signsWithNames })
            }
          >
            {review ? 'Guardar cambios' : 'Publicar reseña'}
          </IonButton>
          {!review && (
            <IonButton expand="block" fill="clear" onClick={onSkip}>
              Prefiero no publicar nada
            </IonButton>
          )}
        </>
      }
    >
      <Muted>La leerán otras parejas</Muted>
      <div className="bodas-card bodas-question">
        <strong>{data.venueName}</strong>
        <StarPicker
          label={`Nota de ${data.venueName ?? 'la finca'}`}
          value={rating}
          onPick={setRating}
        />
      </div>
      <div className="bodas-question">
        <strong id="review-text">Contadlo con vuestras palabras</strong>
        <IonTextarea
          aria-labelledby="review-text"
          rows={6}
          autoGrow
          maxlength={4000}
          value={text}
          onIonInput={(e) => setText(e.detail.value ?? '')}
        />
      </div>
      {data.signatures && (
        <div className="bodas-question">
          <strong>Cómo firmáis</strong>
          <div className="bodas-choice" role="group" aria-label="Cómo firmáis">
            <button
              type="button"
              aria-pressed={signsWithNames}
              onClick={() => setSigns(true)}
            >
              {data.signatures.names}
            </button>
            <button
              type="button"
              aria-pressed={!signsWithNames}
              onClick={() => setSigns(false)}
            >
              {data.signatures.anonymous}
            </button>
          </div>
        </div>
      )}
      <p className="bodas-small">
        Se publica tal como la escribís, sea buena o mala. La finca puede
        responder, pero no quitarla. Vosotros podéis borrarla cuando queráis.
      </p>
    </Screen>
  );
}

function Done({
  data,
  busy,
  onRate,
  onReview,
  onDelete,
}: {
  data: Survey;
  busy: boolean;
  onRate: () => void;
  onReview: () => void;
  onDelete: () => void;
}) {
  const [alert] = useIonAlert();
  const { review } = data;
  const isOpen = data.state === 'OPEN';
  const isPublished = !!review && !review.isWithdrawn;

  return (
    <Screen title="Vuestra opinión" back={HOME}>
      <span className="bodas-done">
        <IonIcon icon={checkmarkOutline} aria-hidden="true" />
      </span>
      <h2 className="core-title" role="status" style={{ margin: 0 }}>
        Gracias a los dos
      </h2>
      <p style={{ margin: 0, lineHeight: 1.5 }}>
        {review?.isWithdrawn
          ? `Unaly ha retirado vuestra reseña porque ${review.withdrawnReason ? WITHDRAWN[review.withdrawnReason] : 'no cumplía las normas'}.${review.withdrawnNote ? ` «${review.withdrawnNote}»` : ''} Si creéis que es un error, escribidnos en Mensajes.`
          : review
            ? `Vuestra reseña ya está publicada en la página de ${data.venueName ?? 'la finca'}.`
            : `Vuestras notas han llegado a ${data.venueName ? 'la finca y a ' : ''}Unaly. No se ha publicado nada.`}
      </p>
      {review?.reply && (
        <div className="bodas-note">
          <strong>Respuesta de la finca</strong>
          <p>{review.reply}</p>
        </div>
      )}
      {isPublished && data.reviewsUrl && (
        <IonButton href={data.reviewsUrl} target="_blank" rel="noreferrer">
          Ver la reseña publicada
        </IonButton>
      )}
      <MessagesLink />
      {isOpen && data.venueName && !review?.isWithdrawn && (
        <IonButton fill="clear" onClick={onReview}>
          {review ? 'Cambiar la reseña' : 'Escribir una reseña'}
        </IonButton>
      )}
      {isOpen && (
        <IonButton fill="clear" onClick={onRate}>
          Cambiar las notas
        </IonButton>
      )}
      {review && (
        <IonButton
          fill="clear"
          color="danger"
          disabled={busy}
          onClick={() =>
            void alert({
              header: '¿Borrar vuestra reseña?',
              message: isOpen
                ? 'Desaparece de la página de la finca. Podéis escribir otra mientras la encuesta esté abierta.'
                : 'Desaparece de la página de la finca y ya no podréis escribir otra.',
              buttons: [
                { text: 'Cancelar', role: 'cancel' },
                { text: 'Borrar', role: 'destructive', handler: onDelete },
              ],
            })
          }
        >
          Borrar la reseña
        </IonButton>
      )}
    </Screen>
  );
}
