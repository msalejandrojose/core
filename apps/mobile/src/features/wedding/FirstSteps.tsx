import { useState } from 'react';
import { IonButton, IonIcon, IonInput, useIonRouter } from '@ionic/react';
import { checkmark } from 'ionicons/icons';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import {
  coupleSteps,
  type Guide,
  type GuideCouple,
  type useOnboarding,
} from './onboarding';

/** «Para empezar»: los primeros pasos de los novios en su inicio. */
export function FirstSteps({
  guide,
  weddingId,
  change,
  reload,
}: {
  guide: Guide;
  weddingId: string;
  change: ReturnType<typeof useOnboarding>['change'];
  reload: () => Promise<void>;
}) {
  const router = useIonRouter();
  const next = guide.steps.find((s) => s.status !== 'DONE')?.key;
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  if (!guide.couple) return null;

  if (guide.finished)
    return (
      <section className="bodas-card bodas-steps" role="status">
        <h2>Ya está en marcha</h2>
        <p>Lo demás llega a su tiempo: aquí tendréis siempre lo que os toca.</p>
        <IonButton
          fill="clear"
          className="bodas-steps__close"
          onClick={() => void change({ closed: true })}
        >
          Cerrar
        </IonButton>
      </section>
    );

  const texts = coupleSteps(guide.couple);
  const open = picked ?? next;
  const short = guide.compact && !all;
  const shown = guide.steps
    .map((s, i) => ({ ...s, n: i + 1 }))
    .filter((s) => !short || s.key === next);

  return (
    <section className="bodas-card bodas-steps" aria-label="Primeros pasos">
      <div className="bodas-steps__head">
        <h2>Para empezar</h2>
        <span>
          {guide.done} de {guide.total}
        </span>
      </div>
      <div className="bodas-steps__bars" aria-hidden="true">
        {guide.steps.map((s) => (
          <span key={s.key} data-done={s.status === 'DONE'} />
        ))}
      </div>
      {shown.map((s) => {
        const text = texts[s.key];
        const done = s.status === 'DONE';
        const isOpen = s.key === open;
        return (
          <div key={s.key} className="bodas-steps__step">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setPicked(isOpen ? '' : s.key)}
            >
              <span className="bodas-steps__dot" data-done={done}>
                {done ? <IonIcon icon={checkmark} aria-label="Hecho" /> : s.n}
              </span>
              <span className="bodas-steps__title">{text.title}</span>
            </button>
            {isOpen && (
              <div className="bodas-steps__body">
                {s.key === 'pareja' && guide.couple ? (
                  <Partner
                    key={guide.couple.partnerEmail}
                    couple={guide.couple}
                    text={text.why}
                    cta={text.cta}
                    weddingId={weddingId}
                    onInvited={() => {
                      setPicked(null);
                      void reload();
                    }}
                  />
                ) : (
                  <>
                    <p>{text.why}</p>
                    {!done && (
                      <IonButton
                        expand="block"
                        onClick={() => {
                          if (s.key === 'tareas') void change({ seen: s.key });
                          setPicked(null);
                          router.push(text.to!);
                        }}
                      >
                        {text.cta}
                      </IonButton>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
      {short && (
        <IonButton
          fill="clear"
          className="bodas-steps__close"
          onClick={() => setAll(true)}
        >
          Ver todos
        </IonButton>
      )}
    </section>
  );
}

/** Invitar a la otra persona, reenviarle el enlace o corregir su email. */
function Partner({
  couple,
  text,
  cta,
  weddingId,
  onInvited,
}: {
  couple: GuideCouple;
  text: string;
  cta: string;
  weddingId: string;
  onInvited: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [email, setEmail] = useState(couple.partnerEmail ?? '');
  const [sending, setSending] = useState(false);

  async function send() {
    const to = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(to)) {
      toast.warning('Revisad el email: parece que falta algo');
      return;
    }
    setSending(true);
    try {
      const { error } = await apiClient.POST('/weddings/{id}/invite-partner', {
        params: { path: { id: weddingId } },
        body: { email: to },
      });
      if (error) {
        const conflict =
          (error as { code?: string }).code === 'WEDDING_USER_TYPE_CONFLICT';
        toast.warning(
          conflict
            ? 'Ese email ya se usa en Unaly con otro tipo de cuenta. Probad con otro.'
            : apiMessage(error, 'No se pudo enviar la invitación'),
        );
        return;
      }
      toast.success(`Invitación enviada a ${to}`);
      onInvited();
    } catch {
      toast.warning('No se pudo enviar. Revisad la conexión.');
    } finally {
      setSending(false);
    }
  }

  if (couple.partnerEntered)
    return <p>{couple.partnerName} ya entra con su cuenta.</p>;

  if (!asking)
    return (
      <>
        <p>
          {couple.partnerEmail
            ? `Le mandamos el enlace a ${couple.partnerEmail}. Aún no ha entrado.`
            : text}
        </p>
        <IonButton
          expand="block"
          fill={couple.partnerEmail ? 'outline' : 'solid'}
          onClick={() => setAsking(true)}
        >
          {couple.partnerEmail ? 'Reenviar o cambiar el email' : cta}
        </IonButton>
      </>
    );

  return (
    <form
      className="bodas-form"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <IonInput
        className="core-field"
        type="email"
        inputmode="email"
        autocapitalize="off"
        label={`Email de ${couple.partnerName}`}
        labelPlacement="stacked"
        value={email}
        onIonInput={(e) => setEmail(e.detail.value ?? '')}
      />
      <IonButton expand="block" type="submit" disabled={sending}>
        {sending ? 'Enviando…' : 'Enviar invitación'}
      </IonButton>
    </form>
  );
}
