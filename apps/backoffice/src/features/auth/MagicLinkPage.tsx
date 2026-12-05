import { Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useVerifyMagicLink } from './hooks/use-magic-link';

/** Destino del enlace del email: /acceso?token=… → crea la sesión y entra. */
export function MagicLinkPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const navigate = useNavigate();
  const verify = useVerifyMagicLink();
  const started = useRef(false);

  useEffect(() => {
    // StrictMode monta dos veces: el token es de un solo uso.
    if (!token || started.current) return;
    started.current = true;
    verify.mutate(token, { onSuccess: () => navigate('/', { replace: true }) });
  }, [token, verify, navigate]);

  if (token && !verify.isError) {
    return (
      <div className="text-muted-foreground flex items-center gap-3 text-[15px]">
        <Loader2 className="animate-spin" size={20} /> Entrando…
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-[400px] flex-col gap-4 text-center">
      <h1 className="text-[28px] font-extrabold tracking-[-0.025em]">
        El enlace no es válido
      </h1>
      <p className="text-body text-[15px] leading-relaxed">
        Puede que haya caducado o que ya se haya usado. Pide uno nuevo desde la
        pantalla de acceso.
      </p>
      <Button asChild className="mx-auto h-11 rounded-[10px]">
        <Link to="/login">Volver al acceso</Link>
      </Button>
    </div>
  );
}
