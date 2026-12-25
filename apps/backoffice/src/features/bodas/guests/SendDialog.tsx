import { Check, ExternalLink, Mail } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import {
  useSendInvitations,
  useWhatsappLinks,
  type GuestGroup,
  type GuestList,
  type SendResult,
} from './api';
import { channelFor, type Channel, type SendKind } from './model';

const COPY: Record<SendKind, { title: string; left: string }> = {
  invite: { title: 'Enviar invitaciones', left: 'siguen sin enviar' },
  remind: { title: 'Enviar recordatorios', left: 'se quedan sin recordatorio' },
  details: { title: 'Enviar los detalles', left: 'se quedan sin recibirlos' },
};

const groupsText = (n: number) => (n === 1 ? '1 grupo' : `${n} grupos`);

/**
 * Envío a varios grupos, cada uno por su canal. Nada sale al abrirlo: los
 * emails, al pulsar su botón; los WhatsApp, de uno en uno, y cada uno consta
 * como enviado cuando se abre.
 */
export function SendDialog({
  weddingId,
  kind,
  groups,
  prefer,
  sees,
  onClose,
}: {
  weddingId: string;
  kind: SendKind;
  /** Los del momento de abrir: al enviar cambian de estado, no de lista. */
  groups: GuestGroup[];
  prefer: Channel;
  sees: Pick<GuestList, 'canSeeContacts' | 'canSeeDiets'>;
  onClose: () => void;
}) {
  const by = (c: Channel | null) =>
    groups.filter((g) => channelFor(g, prefer, sees) === c);
  const whatsapp = by('WHATSAPP');
  const email = by('EMAIL');
  const none = by(null);
  const links = useWhatsappLinks(
    weddingId,
    kind,
    whatsapp.map((g) => g.id),
  );
  const send = useSendInvitations(weddingId);
  const [opened, setOpened] = useState<string[]>([]);
  const [emails, setEmails] = useState<SendResult[] | null>(null);
  const [sendingEmails, setSendingEmails] = useState(false);

  const body = (channel: Channel, groupIds: string[]) => ({
    channel,
    groupIds,
    reminder: kind === 'remind',
    details: kind === 'details',
  });

  async function sendEmails() {
    setSendingEmails(true);
    try {
      const ids = email.map((g) => g.id);
      setEmails((await send.mutateAsync(body('EMAIL', ids))) ?? []);
    } catch {
      // El aviso lo da `useSendInvitations`; el botón sigue ahí.
    } finally {
      setSendingEmails(false);
    }
  }

  function open(id: string) {
    if (opened.includes(id)) return;
    setOpened((o) => [...o, id]);
    send
      .mutateAsync(body('WHATSAPP', [id]))
      .catch(() => setOpened((o) => o.filter((x) => x !== id)));
  }

  const ready = (links.data ?? []).filter((l) => l.whatsappUrl);
  const wrong = (links.data ?? []).filter((l) => !l.whatsappUrl);
  const left =
    whatsapp.length -
    wrong.length -
    opened.length +
    (emails ? 0 : email.length);
  const again =
    kind === 'details' ? groups.filter((g) => g.detailsSentAt).length : 0;
  const summary = [
    whatsapp.length && `${whatsapp.length} por WhatsApp`,
    email.length && `${email.length} por email`,
    none.length &&
      `${none.length} sin ${sees.canSeeDiets ? 'móvil ni email' : 'email'}`,
  ].filter(Boolean);

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {COPY[kind].title} a {groupsText(groups.length)}
          </DialogTitle>
          <DialogDescription>
            {summary.join(' · ')}.
            {again > 0 &&
              ` Ojo: ${again === 1 ? '1 ya los recibió' : `${again} ya los recibieron`}.`}
          </DialogDescription>
        </DialogHeader>

        {email.length > 0 && (
          <Block title="Por email" text="Salen desde la plataforma.">
            <ul className="m-0 list-none p-0">
              {email.map((g) => {
                const r = emails?.find((x) => x.groupId === g.id);
                return (
                  <Item key={g.id} name={g.name} note={g.contactEmail}>
                    {r && <Result r={r} />}
                  </Item>
                );
              })}
            </ul>
            {!emails && (
              <Button
                className="h-11 self-start max-md:w-full"
                disabled={sendingEmails}
                onClick={() => void sendEmails()}
              >
                <Mail />{' '}
                {sendingEmails
                  ? 'Enviando…'
                  : email.length === 1
                    ? 'Enviar 1 email'
                    : `Enviar ${email.length} emails`}
              </Button>
            )}
          </Block>
        )}

        {whatsapp.length > 0 && (
          <Block
            title="Por WhatsApp"
            text="Abre cada conversación y pulsa enviar: el mensaje ya va escrito."
          >
            {links.isError ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span role="alert">No hemos podido preparar los mensajes.</span>
                <Button
                  variant="outline"
                  className="h-11"
                  onClick={() => void links.refetch()}
                >
                  Reintentar
                </Button>
              </div>
            ) : !links.data ? (
              <p role="status" className="text-muted-foreground m-0 text-sm">
                Preparando los mensajes…
              </p>
            ) : (
              <ul className="m-0 list-none p-0">
                {ready.map((l) => {
                  const done = opened.includes(l.groupId);
                  return (
                    <Item key={l.groupId} name={l.groupName}>
                      <Button
                        variant={done ? 'ghost' : 'outline'}
                        className="h-11"
                        asChild
                      >
                        <a
                          href={l.whatsappUrl!}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`${done ? 'Volver a abrir' : 'Abrir'} el WhatsApp de ${l.groupName}`}
                          onClick={() => open(l.groupId)}
                        >
                          {done ? <Check /> : <ExternalLink />}{' '}
                          {done ? 'Abierto' : 'Abrir'}
                        </a>
                      </Button>
                    </Item>
                  );
                })}
                {wrong.map((l) => (
                  <Item key={l.groupId} name={l.groupName}>
                    <Result r={l} />
                  </Item>
                ))}
              </ul>
            )}
          </Block>
        )}

        {none.length > 0 && (
          <Block
            title={sees.canSeeDiets ? 'Sin móvil ni email' : 'Sin email'}
            text={
              sees.canSeeDiets
                ? 'No se les puede enviar aún.'
                : 'Tu rol solo permite enviar por email.'
            }
          >
            <ul className="m-0 list-none p-0">
              {none.map((g) => (
                <Item key={g.id} name={g.name} />
              ))}
            </ul>
            <Button
              variant="outline"
              className="h-11 self-start max-md:w-full"
              asChild
            >
              <Link to={`/bodas/${weddingId}/invitados`}>
                Añadir {sees.canSeeDiets ? 'móvil o email' : 'email'}
              </Link>
            </Button>
          </Block>
        )}

        <DialogFooter className="flex-col items-center gap-3 sm:justify-between">
          <span role="status" className="text-muted-foreground text-sm">
            {left > 0 &&
              `Falta${left === 1 ? '' : 'n'} ${left}. Si cierras, ${left === 1 ? COPY[kind].left.replace('siguen', 'sigue').replace('se quedan', 'se queda') : COPY[kind].left}.`}
          </span>
          <Button
            variant={left > 0 ? 'outline' : 'default'}
            className="h-11 max-sm:w-full"
            onClick={onClose}
          >
            {left > 0 ? 'Cerrar' : 'Hecho'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Block({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 border-t pt-4">
      <div>
        <h3 className="m-0 text-sm font-bold">{title}</h3>
        <p className="text-muted-foreground m-0 text-[13px]">{text}</p>
      </div>
      {children}
    </section>
  );
}

function Item({
  name,
  note,
  children,
}: {
  name: string;
  note?: string | null;
  children?: ReactNode;
}) {
  return (
    <li className="flex min-h-11 items-center justify-between gap-3 border-b py-1.5 last:border-b-0">
      <span className="min-w-0 text-sm font-semibold break-words">
        {name}
        {note && (
          <span className="text-muted-foreground block text-[13px] font-normal break-all">
            {note}
          </span>
        )}
      </span>
      {children}
    </li>
  );
}

function Result({ r }: { r: SendResult }) {
  const ok = r.result === 'SENT';
  return (
    <span
      className={cn(
        'text-right text-[13px] font-semibold',
        ok ? 'text-success' : 'text-destructive',
      )}
    >
      {ok ? 'Enviado' : (r.reason ?? 'No se ha enviado')}
    </span>
  );
}
