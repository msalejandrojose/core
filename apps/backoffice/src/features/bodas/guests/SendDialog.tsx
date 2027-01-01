import { Check, ExternalLink, Mail, Pencil } from 'lucide-react';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { MAX_MESSAGE } from '../components/message';
import {
  usePreparedMessages,
  useSendInvitations,
  type GuestGroup,
  type GuestList,
  type SendResult,
} from './api';
import { channelFor, type Channel, type SendKind } from './model';

const COPY: Record<SendKind, { title: string; left: string }> = {
  invite: { title: 'Enviar invitaciones', left: 'siguen sin enviar' },
  remind: { title: 'Pedir confirmación', left: 'se quedan sin recordatorio' },
  details: { title: 'Enviar los detalles', left: 'se quedan sin recibirlos' },
  diets: { title: 'Pedir que confirmen', left: 'se quedan sin recibirlo' },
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
  const via = sees.canSeeContacts && sees.canSeeDiets ? 'WHATSAPP' : 'EMAIL';
  // A quien va solo se le habla de tú; a los demás, de vosotros.
  const base = usePreparedMessages(weddingId, kind, via, [
    { ids: [...whatsapp, ...email].map((g) => g.id) },
  ]);
  /** El mensaje cambiado a mano, por cada uno de los originales. */
  const [changed, setChanged] = useState<Record<string, string>>({});
  const drafts = [
    ...new Set((base.data ?? []).flatMap((m) => m.template ?? [])),
  ].map((template) => {
    const own = base.data!.filter((m) => m.template === template);
    const first = groups.find((g) => g.id === own[0].groupId);
    return {
      template,
      ids: own.map((m) => m.groupId),
      message: changed[template],
      example: own[0].text ?? '',
      alone: first?.guests.filter((x) => !x.isPlusOne).length === 1,
    };
  });
  const isChanged = Object.keys(changed).length > 0;
  const rewritten = usePreparedMessages(
    weddingId,
    kind,
    via,
    drafts.map(({ ids, message }) => ({ ids, message })),
    isChanged,
  );
  const messages = isChanged ? rewritten : base;
  const send = useSendInvitations(weddingId);
  const [opened, setOpened] = useState<string[]>([]);
  const [emails, setEmails] = useState<SendResult[] | null>(null);
  const [sendingEmails, setSendingEmails] = useState(false);

  const body = (channel: Channel, groupIds: string[]) => ({
    channel,
    groupIds,
    reminder: kind === 'remind',
    details: kind === 'details',
    diets: kind === 'diets',
  });

  async function sendEmails() {
    setSendingEmails(true);
    try {
      const byEmail = new Set(email.map((g) => g.id));
      const done: SendResult[] = [];
      for (const { ids, message } of drafts) {
        const to = ids.filter((id) => byEmail.has(id));
        if (!to.length) continue;
        const sent = await send.mutateAsync({ ...body('EMAIL', to), message });
        done.push(...(sent ?? []));
        // Si falla la segunda tanda, lo que ya ha salido no se repite.
        setEmails([...done]);
      }
      // Los que ya habían contestado no llevan mensaje.
      setEmails([
        ...done,
        ...(base.data ?? []).filter(
          (m) => !m.template && byEmail.has(m.groupId),
        ),
      ]);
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

  const byWhatsapp = new Set(whatsapp.map((g) => g.id));
  const chats = messages.data?.filter((m) => byWhatsapp.has(m.groupId));
  const ready = (chats ?? []).filter((l) => l.whatsappUrl);
  const wrong = (chats ?? []).filter((l) => !l.whatsappUrl);
  const started = opened.length > 0 || !!emails;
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

        {(whatsapp.length > 0 || email.length > 0) && (
          <Block
            title="El mensaje"
            text={
              started
                ? 'Así lo has mandado.'
                : 'Léelo antes de mandarlo. El nombre y el enlace cambian en cada uno.'
            }
          >
            {base.isError ? null : !base.data ? (
              <Skeleton className="h-32 w-full rounded-[10px]" />
            ) : (
              drafts.map((d) => (
                <Draft
                  key={d.template}
                  label={
                    drafts.length > 1
                      ? d.alone
                        ? 'Para quien va solo'
                        : 'Para parejas y familias'
                      : null
                  }
                  example={
                    (isChanged &&
                      rewritten.data?.find((m) => m.groupId === d.ids[0])
                        ?.text) ||
                    d.example
                  }
                  value={d.message ?? d.template}
                  canEdit={!started}
                  onSave={(v) =>
                    setChanged((c) => {
                      const next = { ...c };
                      if (v === d.template) delete next[d.template];
                      else next[d.template] = v;
                      return next;
                    })
                  }
                />
              ))
            )}
          </Block>
        )}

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
                disabled={sendingEmails || !messages.data}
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
            {messages.isError ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span role="alert">No hemos podido preparar los mensajes.</span>
                <Button
                  variant="outline"
                  className="h-11"
                  onClick={() => void messages.refetch()}
                >
                  Reintentar
                </Button>
              </div>
            ) : !messages.data ? (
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

/** Uno de los mensajes: un ejemplo ya relleno y, si se quiere, cambiarlo. */
function Draft({
  label,
  example,
  value,
  canEdit,
  onSave,
}: {
  label: string | null;
  example: string;
  /** Con las marcas `{nombres}` y `{enlace}`. */
  value: string;
  canEdit: boolean;
  onSave: (message: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      {label && <h4 className="m-0 text-[13px] font-bold">{label}</h4>}
      {draft !== null && canEdit ? (
        <>
          <Textarea
            aria-label={label ? `Mensaje. ${label}` : 'Mensaje'}
            autoFocus
            value={draft}
            maxLength={MAX_MESSAGE}
            className="bg-card min-h-48 rounded-[10px] text-[15px] leading-relaxed md:text-[15px]"
            onChange={(e) => setDraft(e.target.value)}
          />
          <p className="text-muted-foreground m-0 text-[13px]">
            Deja {'{nombres}'} y {'{enlace}'} donde quieras que salgan.
          </p>
          <div className="flex gap-2">
            <Button
              className="h-11"
              disabled={!draft.trim()}
              onClick={() => {
                onSave(draft.trim());
                setDraft(null);
              }}
            >
              Usar este mensaje
            </Button>
            <Button
              variant="ghost"
              className="h-11"
              onClick={() => setDraft(null)}
            >
              Cancelar
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="bg-background m-0 max-h-60 overflow-y-auto rounded-xl px-4 py-3 text-sm leading-relaxed break-words whitespace-pre-line">
            {example}
          </p>
          {canEdit && (
            <Button
              variant="outline"
              className="h-11 self-start max-md:w-full"
              onClick={() => setDraft(value)}
            >
              <Pencil /> Cambiar el mensaje
            </Button>
          )}
        </>
      )}
    </div>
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
