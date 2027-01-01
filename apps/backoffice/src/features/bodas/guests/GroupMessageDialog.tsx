import { Link } from 'react-router-dom';
import { toast } from '@/lib/toast';
import { MessageDialog } from '../components/MessageDialog';
import { openWhatsapp } from '../components/message';
import {
  usePreparedMessages,
  useSendInvitations,
  type GuestGroup,
  type GuestList,
} from './api';
import type { Channel, SendKind } from './model';

const TITLE: Record<SendKind, string> = {
  invite: 'Invitación para',
  remind: 'Pedir confirmación a',
  details: 'Los detalles para',
  diets: 'Confirmar las alergias de',
};

/** El mensaje de un grupo, para verlo y cambiarlo antes de mandarlo. */
export function GroupMessageDialog({
  weddingId,
  group: g,
  kind,
  prefer = 'WHATSAPP',
  sees,
  onClose,
}: {
  weddingId: string;
  group: GuestGroup;
  kind: SendKind;
  prefer?: Channel;
  sees: Pick<GuestList, 'canSeeContacts' | 'canSeeDiets'>;
  onClose: () => void;
}) {
  // El enlace abre la página del grupo, con sus alergias.
  const seesLink = sees.canSeeContacts && sees.canSeeDiets;
  const prepared = usePreparedMessages(
    weddingId,
    kind,
    seesLink ? 'WHATSAPP' : 'EMAIL',
    [{ ids: [g.id] }],
  );
  const send = useSendInvitations(weddingId);
  const message = prepared.data?.[0];
  const phone = message?.whatsappUrl
    ? new URL(message.whatsappUrl).pathname.slice(1)
    : null;
  const canEmail = !sees.canSeeContacts || !!g.contactEmail;
  const body = {
    groupIds: [g.id],
    reminder: kind === 'remind',
    details: kind === 'details',
    diets: kind === 'diets',
  };
  const note = (copied: boolean) =>
    send.mutate({ ...body, channel: 'WHATSAPP', copied });

  return (
    <MessageDialog
      title={`${TITLE[kind]} ${g.name}`}
      text={
        message && !message.text
          ? '' // Ya ha contestado mientras tanto.
          : (message?.text ?? undefined)
      }
      link={(seesLink ? g.rsvpUrl : '{enlace}') ?? undefined}
      isError={prepared.isError}
      onRetry={() => void prepared.refetch()}
      canCopy={seesLink}
      emailFirst={prefer === 'EMAIL' && canEmail}
      whatsapp={
        phone
          ? [
              {
                label: 'Abrir en WhatsApp',
                onClick: (text) => {
                  openWhatsapp(phone, text);
                  note(false);
                  onClose();
                },
              },
            ]
          : []
      }
      email={
        canEmail
          ? {
              label: 'Enviar por email',
              pending: send.isPending,
              onClick: (text) =>
                send.mutate(
                  { ...body, channel: 'EMAIL', message: text },
                  {
                    onSuccess(res) {
                      const r = res?.[0];
                      if (r?.result === 'SENT') {
                        toast.success('Email enviado');
                        onClose();
                      } else
                        toast.warning(`No se ha enviado a ${g.name}`, {
                          description: r?.reason ?? undefined,
                        });
                    },
                  },
                ),
            }
          : undefined
      }
      onSentByHand={() => {
        note(true);
        // Esto no cambia el estado de la invitación.
        if (kind !== 'diets') toast.success('Apuntado como enviado');
        onClose();
      }}
      note={
        message?.result === 'SKIPPED' && !message.text ? (
          <p role="alert" className="m-0 text-sm">
            {message.reason}.
          </p>
        ) : !phone && !canEmail && message ? (
          <p className="text-muted-foreground m-0 text-[13px]">
            {message.reason && g.contactPhone
              ? `${message.reason}. `
              : 'No tenemos su móvil ni su email. '}
            Puedes copiar el mensaje o{' '}
            <Link
              to={`/bodas/${weddingId}/invitados`}
              className="text-primary underline"
              onClick={onClose}
            >
              añadir su contacto
            </Link>
            .
          </p>
        ) : !seesLink ? (
          <p className="text-muted-foreground m-0 text-[13px]">
            Donde pone {'{enlace}'} saldrá el enlace del grupo.
          </p>
        ) : undefined
      }
      onClose={onClose}
    />
  );
}
