import { Copy, Mail, MessageCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/lib/toast';
import { MAX_MESSAGE } from './message';

/**
 * Un mensaje tal como va a salir, para leerlo y cambiarlo antes de mandarlo
 * por WhatsApp, por email o copiándolo.
 */
export function MessageDialog({
  title,
  description,
  text,
  link,
  isError,
  onRetry,
  whatsapp,
  email,
  emailFirst,
  canCopy = true,
  onSentByHand,
  note,
  onClose,
}: {
  title: string;
  description?: ReactNode;
  /** `undefined` mientras se prepara. */
  text: string | undefined;
  /** El enlace que no puede faltar: si lo borran, va al final. */
  link?: string;
  isError?: boolean;
  onRetry?: () => void;
  whatsapp: { label: string; onClick: (text: string) => void }[];
  email?: {
    label: string;
    pending: boolean;
    onClick: (text: string) => void;
  };
  emailFirst?: boolean;
  canCopy?: boolean;
  /** Lo han copiado y mandado por su cuenta: para apuntarlo. */
  onSentByHand?: () => void;
  note?: ReactNode;
  onClose: () => void;
}) {
  const [edited, setEdited] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const value = edited ?? text ?? '';
  const missing = !!link && !!text && !value.includes(link);
  const final = missing ? `${value.trim()}\n\n${link}` : value.trim();
  const empty = !value.trim();

  async function copy() {
    try {
      await navigator.clipboard.writeText(final);
      setCopied(true);
      toast.success('Mensaje copiado');
    } catch {
      toast.error('No se ha podido copiar. Selecciona el texto y cópialo.');
    }
  }

  const mail = email && (
    <Button
      key="email"
      className="h-11"
      variant={emailFirst || !whatsapp.length ? 'default' : 'outline'}
      disabled={empty || email.pending}
      onClick={() => email.onClick(final)}
    >
      <Mail /> {email.pending ? 'Enviando…' : email.label}
    </Button>
  );
  const chats = whatsapp.map((w, i) => (
    <Button
      key={w.label}
      className="h-11"
      variant={!emailFirst && i === 0 ? 'default' : 'outline'}
      disabled={empty}
      onClick={() => w.onClick(final)}
    >
      <MessageCircle /> {w.label}
    </Button>
  ));

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {description ?? 'Léelo y cambia lo que quieras antes de mandarlo.'}
          </DialogDescription>
        </DialogHeader>
        {isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span role="alert">No hemos podido preparar el mensaje.</span>
            <Button variant="outline" className="h-11" onClick={onRetry}>
              Reintentar
            </Button>
          </div>
        ) : text === undefined ? (
          <Skeleton className="h-56 w-full rounded-[10px]" />
        ) : (
          <>
            <Textarea
              aria-label="Mensaje"
              value={value}
              maxLength={MAX_MESSAGE}
              className="bg-card min-h-56 rounded-[10px] text-[15px] leading-relaxed md:text-[15px]"
              onChange={(e) => {
                setEdited(e.target.value);
                setCopied(false);
              }}
            />
            {missing && (
              <p className="text-muted-foreground m-0 text-[13px]">
                Has quitado el enlace. Lo pondremos al final, porque sin él no
                pueden contestar.
              </p>
            )}
            {note}
            <div className="flex flex-wrap gap-2 max-sm:flex-col">
              {emailFirst ? [mail, ...chats] : [...chats, mail]}
              {canCopy && (
                <Button
                  variant={whatsapp.length || email ? 'ghost' : 'default'}
                  className="h-11"
                  disabled={empty}
                  onClick={() => void copy()}
                >
                  <Copy /> Copiar mensaje
                </Button>
              )}
            </div>
            {copied && onSentByHand && (
              <div
                role="status"
                className="bg-background flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2 text-sm"
              >
                <span>Cuando lo mandes, apúntalo aquí.</span>
                <Button
                  variant="outline"
                  className="h-11"
                  onClick={onSentByHand}
                >
                  Ya lo he mandado
                </Button>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
