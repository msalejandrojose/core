import { Copy } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { getApiErrorMessage } from '@/lib/api-error';
import { toast } from '@/lib/toast';
import { fieldClass } from '../components/kit';
import { Field } from '../pages/NewWeddingPage';
import { useConnect, useDisconnect, type Account } from './api';

const WEBHOOK = `${import.meta.env.VITE_API_URL}/v1/webhooks/instagram`;

/** Conectar la cuenta, con lo que hay que pegar en Meta y lo que da Meta. */
export function ConnectDialog({
  account,
  onClose,
}: {
  account: Account;
  onClose: () => void;
}) {
  const connect = useConnect();
  const disconnect = useDisconnect();
  const [accessToken, setToken] = useState('');
  const [appSecret, setSecret] = useState('');
  const ready =
    accessToken.trim().length >= 20 && appSecret.trim().length >= 16;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (ready)
      connect.mutate({ accessToken, appSecret }, { onSuccess: onClose });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-5">
          <DialogHeader>
            <DialogTitle>
              {account.username
                ? `Conexión de @${account.username}`
                : 'Conectar Instagram'}
            </DialogTitle>
            <DialogDescription>
              La cuenta tiene que ser profesional y pública. Los datos salen de
              tu aplicación en developers.facebook.com, en la configuración de
              Instagram con inicio de sesión unificado.
            </DialogDescription>
          </DialogHeader>
          <Step n={1} title="Pega esto en Meta, en Webhooks">
            <Copyable label="URL de devolución de llamada" value={WEBHOOK} />
            <Copyable
              label="Token de verificación"
              value={account.verifyToken}
            />
          </Step>
          <Step n={2} title="Pega aquí lo que te da Meta">
            <Field label="Token de acceso de la cuenta">
              <Input
                className={fieldClass}
                type="password"
                autoComplete="off"
                value={accessToken}
                maxLength={1000}
                onChange={(e) => setToken(e.target.value)}
              />
            </Field>
            <Field label="Clave secreta de la aplicación">
              <Input
                className={fieldClass}
                type="password"
                autoComplete="off"
                value={appSecret}
                maxLength={200}
                onChange={(e) => setSecret(e.target.value)}
              />
            </Field>
            <p className="text-muted-foreground text-sm">
              La clave secreta está en Configuración de la aplicación, en
              Información básica. Se guardan cifrados y, si el token caduca, se
              renueva solo.
            </p>
          </Step>
          {connect.isError && (
            <p role="alert" className="text-destructive text-sm font-semibold">
              {getApiErrorMessage(connect.error, 'No se ha podido conectar.')}
            </p>
          )}
          <DialogFooter className="gap-2">
            {account.username && (
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-[10px] sm:mr-auto"
                disabled={disconnect.isPending}
                onClick={() =>
                  disconnect.mutate(undefined, { onSuccess: onClose })
                }
              >
                Desconectar
              </Button>
            )}
            <Button
              type="submit"
              className="h-11 rounded-[10px]"
              disabled={!ready || connect.isPending}
            >
              {connect.isPending
                ? 'Comprobando…'
                : account.username
                  ? 'Cambiar la conexión'
                  : 'Conectar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h3 className="font-extrabold">
        {n}. {title}
      </h3>
      {children}
    </section>
  );
}

function Copyable({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-sm">
      <span className="font-semibold">{label}</span>
      <span className="bg-secondary flex min-w-0 items-center gap-2 rounded-[10px] pl-3.5">
        <span className="min-w-0 flex-1 truncate">{value}</span>
        <button
          type="button"
          aria-label={`Copiar ${label.toLowerCase()}`}
          className="text-primary flex size-11 flex-none items-center justify-center"
          onClick={() =>
            void navigator.clipboard.writeText(value).then(
              () => toast.success('Copiado'),
              () => toast.error('No se ha podido copiar.'),
            )
          }
        >
          <Copy size={17} />
        </button>
      </span>
    </div>
  );
}
