import { ArrowLeft, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLogin } from './hooks/use-login';
import { useRequestMagicLink } from './hooks/use-magic-link';

const fieldClass =
  'h-12 rounded-[10px] bg-card px-3.5 text-[15px] md:text-[15px]';

/**
 * Acceso único para todos: con contraseña o con un enlace por email (los
 * novios no tienen contraseña). No se pregunta el perfil: qué ve cada usuario
 * lo deciden sus permisos en la API.
 */
export function LoginPage() {
  const [linkMode, setLinkMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useLogin();
  const magic = useRequestMagicLink();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (linkMode) magic.mutate(email.trim());
    else login.mutate({ email: email.trim(), password });
  }

  if (magic.isSuccess) {
    return (
      <div className="flex w-full max-w-[400px] flex-col gap-5 text-center">
        <span className="bg-primary-soft text-primary mx-auto flex size-14 items-center justify-center rounded-full">
          <Mail size={26} />
        </span>
        <div className="space-y-2">
          <h1 className="text-[28px] font-extrabold tracking-[-0.025em]">
            Revisa tu correo
          </h1>
          <p className="text-body text-[15px] leading-relaxed">
            Si <strong>{email}</strong> tiene una cuenta, le hemos enviado un
            enlace para entrar. Caduca en 30 minutos.
          </p>
        </div>
        <Button
          variant="ghost"
          onClick={() => magic.reset()}
          className="mx-auto"
        >
          <ArrowLeft /> Usar otro correo
        </Button>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-[400px] flex-col gap-7">
      <div className="space-y-2">
        <h1 className="text-[32px] leading-tight font-extrabold tracking-[-0.025em]">
          Hola de nuevo
        </h1>
        <p className="text-muted-foreground text-[15px]">
          {linkMode
            ? 'Te enviamos un enlace al correo para entrar, sin contraseña.'
            : 'Entra con tu email y tu contraseña.'}
        </p>
      </div>

      {login.isError && !linkMode && (
        <div
          role="alert"
          className="bg-primary-soft text-primary rounded-[10px] px-3.5 py-2.5 text-sm font-medium"
        >
          Email o contraseña incorrectos. Inténtalo de nuevo.
        </div>
      )}
      {magic.isError && (
        <div
          role="alert"
          className="bg-primary-soft text-primary rounded-[10px] px-3.5 py-2.5 text-sm font-medium"
        >
          No hemos podido enviar el enlace. Inténtalo en unos minutos.
        </div>
      )}

      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Email</span>
          <Input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={fieldClass}
          />
        </label>
        {!linkMode && (
          <label className="flex flex-col gap-1.5">
            <span className="flex items-center justify-between text-sm font-semibold">
              Contraseña
              <Link
                to="/forgot-password"
                className="text-primary text-[13px] font-semibold hover:underline"
              >
                ¿La has olvidado?
              </Link>
            </span>
            <Input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={fieldClass}
            />
          </label>
        )}
        <Button
          type="submit"
          size="lg"
          className="h-12 rounded-[10px] text-[15px] font-semibold"
          disabled={login.isPending || magic.isPending}
        >
          {linkMode
            ? magic.isPending
              ? 'Enviando…'
              : 'Enviarme un enlace'
            : login.isPending
              ? 'Entrando…'
              : 'Entrar'}
        </Button>
        <button
          type="button"
          onClick={() => {
            setLinkMode((v) => !v);
            login.reset();
            magic.reset();
          }}
          className="text-primary min-h-11 text-sm font-semibold hover:underline"
        >
          {linkMode
            ? 'Entrar con contraseña'
            : '¿Sin contraseña? Entra con un enlace por email'}
        </button>
      </form>
    </div>
  );
}
