import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonModal,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import type { components } from '@core/api-client';
import { apiClient } from '@/api/client';
import { ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage } from './format';
import { Muted } from './ui';
import { useBackCloses } from './use-back-closes';
import type { GuestGroup } from './use-guests';

type Prepared = components['schemas']['SendResultDto'];
export type MessageKind = 'invite' | 'remind' | 'details' | 'diets';

const TITLE: Record<MessageKind, string> = {
  invite: 'Enviar invitación',
  remind: 'Pedir confirmación',
  details: 'Enviar los detalles',
  diets: 'Confirmar alergias',
};
/** El mismo tope que en el servidor. */
const MAX_MESSAGE = 1500;

/**
 * El mensaje de un grupo, ya escrito: los novios lo leen, lo cambian si quieren
 * y lo mandan por WhatsApp, por email o copiándolo.
 */
export function GuestMessageModal({
  open,
  weddingId,
  onClose,
  onSent,
}: {
  open: { group: GuestGroup; kind: MessageKind } | null;
  weddingId: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const modal = useRef<HTMLIonModalElement>(null);
  const dismiss = useCallback(() => void modal.current?.dismiss(), []);
  useBackCloses(!!open, dismiss);
  return (
    <IonModal ref={modal} isOpen={!!open} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={dismiss}>Cerrar</IonButton>
          </IonButtons>
          <IonTitle>{open && TITLE[open.kind]}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {open && (
          <Message
            key={`${open.group.id}-${open.kind}`}
            {...open}
            weddingId={weddingId}
            onDone={() => {
              dismiss();
              onSent();
            }}
          />
        )}
      </IonContent>
    </IonModal>
  );
}

function Message({
  group,
  kind,
  weddingId,
  onDone,
}: {
  group: GuestGroup;
  kind: MessageKind;
  weddingId: string;
  onDone: () => void;
}) {
  const [ready, setReady] = useState<Prepared | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const groupId = group.id;

  const post = useCallback(
    (
      body: Partial<components['schemas']['SendInvitationsDto']> & {
        channel: 'EMAIL' | 'WHATSAPP';
      },
    ) =>
      apiClient.POST('/weddings/{id}/invitations/send', {
        params: { path: { id: weddingId } },
        body: {
          groupIds: [groupId],
          reminder: kind === 'remind',
          details: kind === 'details',
          diets: kind === 'diets',
          ...body,
        },
      }),
    [weddingId, groupId, kind],
  );

  const prepare = useCallback(async () => {
    setFailed(false);
    const { data } = await post({ channel: 'WHATSAPP', prepare: true });
    if (!data?.[0]) {
      setFailed(true);
      return;
    }
    setReady(data[0]);
    setText(data[0].text ?? '');
  }, [post]);
  useEffect(() => {
    void prepare();
  }, [prepare]);

  if (failed) return <ErrorState onRetry={() => void prepare()} />;
  if (!ready) return <SkeletonList rows={4} />;
  if (!ready.text)
    return (
      <p role="alert">
        {ready.reason ?? 'No hay nada que mandar a este grupo'}.
      </p>
    );

  const link = group.rsvpUrl;
  const missing = !!link && !text.includes(link);
  const final = missing ? `${text.trim()}\n\n${link}` : text.trim();
  const empty = !text.trim();
  const phone = ready.whatsappUrl
    ? new URL(ready.whatsappUrl).pathname.slice(1)
    : null;

  /** Queda apuntado como enviado, para saber a quién le falta. */
  async function note(byHand: boolean) {
    const { error } = await post({ channel: 'WHATSAPP', copied: byHand });
    if (error)
      toast.error(apiMessage(error, 'No hemos podido apuntarlo como enviado'));
    else if (byHand && kind !== 'diets') toast.success('Apuntado como enviado');
    onDone();
  }

  async function email() {
    setSending(true);
    const { data, error } = await post({ channel: 'EMAIL', message: final });
    setSending(false);
    const r = data?.[0];
    if (r?.result !== 'SENT') {
      toast.warning(r?.reason ?? apiMessage(error, 'No se pudo enviar'));
      return;
    }
    toast.success('Email enviado');
    onDone();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(final);
      setCopied(true);
      toast.success('Mensaje copiado');
    } catch {
      toast.error('No se ha podido copiar. Seleccionad el texto y copiadlo.');
    }
  }

  return (
    <div className="bodas-form" style={{ display: 'grid', gap: 12 }}>
      <Muted>
        Para {group.name}. Leedlo y cambiad lo que queráis antes de mandarlo.
      </Muted>
      <IonTextarea
        className="core-field"
        label="Mensaje"
        labelPlacement="stacked"
        fill="outline"
        autoGrow
        rows={8}
        maxlength={MAX_MESSAGE}
        value={text}
        onIonInput={(e) => {
          setText(e.detail.value ?? '');
          setCopied(false);
        }}
      />
      {missing && (
        <Muted>
          Habéis quitado el enlace. Lo pondremos al final, porque sin él no
          pueden contestar.
        </Muted>
      )}
      {phone && (
        <IonButton
          expand="block"
          disabled={empty}
          onClick={() => {
            window.open(
              `https://wa.me/${phone}?text=${encodeURIComponent(final)}`,
              '_blank',
            );
            void note(false);
          }}
        >
          Abrir en WhatsApp
        </IonButton>
      )}
      {group.contactEmail && (
        <IonButton
          expand="block"
          fill={phone ? 'outline' : 'solid'}
          disabled={empty || sending}
          onClick={() => void email()}
        >
          {sending ? <IonSpinner name="crescent" /> : 'Enviar por email'}
        </IonButton>
      )}
      <IonButton
        expand="block"
        fill={phone || group.contactEmail ? 'clear' : 'solid'}
        disabled={empty}
        onClick={() => void copy()}
      >
        Copiar mensaje
      </IonButton>
      {copied && (
        <div role="status" style={{ display: 'grid', gap: 4 }}>
          <Muted>Cuando lo hayáis mandado, apuntadlo aquí.</Muted>
          <IonButton
            expand="block"
            fill="outline"
            onClick={() => void note(true)}
          >
            Ya lo hemos mandado
          </IonButton>
        </div>
      )}
    </div>
  );
}
