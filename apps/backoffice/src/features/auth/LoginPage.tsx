import { ArrowLeft, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useLogin } from './hooks/use-login';
import { useRequestMagicLink } from './hooks/use-magic-link';

type Role = 'planner' | 'venue' | 'couple';

const ROLES: { value: Role; label: string; hint: string }[] = [
  {
    value: 'planner',
    label: 'Organizador',
    hint: 'Gestiona todas las bodas y las fincas.',
  },
  {
    value: 'venue',
    label: 'Finca',
    hint: 'Consulta las bodas de tu finca, espacios y fechas.',
  },
  {
    value: 'couple',
    label: 'Novios',
    hint: 'Te enviamos un enlace al correo para entrar, sin contraseña.',
  },
];

const fieldClass =
  'h-12 rounded-[10px] bg-card px-3.5 text-[15px] md:text-[15px]';

/**
 * Acceso por perfil, como en el prototipo. Organizador y finca entran con
 * contraseña o con enlace por email; los novios solo con enlace. El perfil
 * elegido no cambia los permisos: la API decide qué ve cada usuario.
 */
export function LoginPage() {
  const [role, setRole] = useState<Role>('planner');
  const [useLink, setUseLink] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useLogin();
  const magic = useRequestMagicLink();
  const linkMode = role === 'couple' || useLink;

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
          ¿Cómo quieres entrar?
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label="Perfil"
        className="bg-secondary grid grid-cols-3 gap-1 rounded-xl p-1"
      >
        {ROLES.map((r) => (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={role === r.value}
            onClick={() => {
              setRole(r.value);
              setUseLink(false);
              login.reset();
            }}
            className={cn(
              'min-h-10 rounded-[9px] text-sm transition-colors',
              role === r.value
                ? 'bg-card text-foreground font-semibold shadow-[0_1px_2px_rgba(31,27,26,.08)]'
                : 'text-body font-medium',
            )}
          >
            {r.label}
          </button>
        ))}
      </div>
      <p className="text-muted-foreground -mt-4 text-sm">
        {ROLES.find((r) => r.value === role)?.hint}
      </p>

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
        {role !== 'couple' && (
          <button
            type="button"
            onClick={() => setUseLink((v) => !v)}
            className="text-primary text-sm font-semibold hover:underline"
          >
            {useLink
              ? 'Entrar con contraseña'
              : 'Prefiero entrar con un enlace por email'}
          </button>
        )}
      </form>
    </div>
  );
}
