import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { WeddingContext } from '../api';
import { formatDay } from '../format';
import { useAcceptLegal, versionName, type LegalKind } from './api';
import { LegalDocumentDialog } from './LegalText';

const EXTRA: { kind: LegalKind; label: string }[] = [
  { kind: 'NOTICE', label: 'Aviso legal' },
  { kind: 'RETENTION', label: 'Conservación' },
];

/**
 * "Antes de continuar": sin aceptar las condiciones y la privacidad vigentes
 * no se entra. Vuelve a salir cuando se publica una versión nueva.
 */
export function AcceptLegal({
  ctx,
  brand,
  onSignOut,
}: {
  ctx: WeddingContext;
  brand: ReactNode;
  onSignOut: () => void;
}) {
  const { pending, retentionDays } = ctx.legal;
  const [ok, setOk] = useState(false);
  const [reading, setReading] = useState<{
    kind: LegalKind;
    title: string;
  } | null>(null);
  const accept = useAcceptLegal();
  // La privacidad se informa, no se acepta: por eso van separadas.
  const sentence = pending.some((d) => d.kind === 'TERMS')
    ? pending.length > 1
      ? 'Acepto las condiciones de uso y he leído la política de privacidad.'
      : 'Acepto las condiciones de uso.'
    : 'He leído la política de privacidad.';

  return (
    <div className="bg-background flex min-h-svh items-center justify-center px-5 py-10">
      <main
        aria-labelledby="legal-title"
        className="bg-card flex w-full max-w-[520px] flex-col gap-4.5 rounded-[22px] border p-6 shadow-[0_10px_30px_rgba(31,27,26,.06)] sm:p-8"
      >
        <div className="flex items-center gap-2.5">{brand}</div>
        <div>
          <h1
            id="legal-title"
            className="text-[26px] font-extrabold tracking-[-0.02em]"
          >
            Antes de continuar
          </h1>
          <p className="text-body mt-2 text-[15px] leading-relaxed">
            Hola{ctx.user.firstName ? `, ${ctx.user.firstName}` : ''}. Para
            entrar necesitamos que aceptes cómo funciona Unaly y cómo cuidamos
            los datos de las parejas y de sus invitados.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          {pending.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setReading(d)}
              className="hover:bg-secondary/50 flex items-center justify-between gap-3 rounded-[14px] border px-4 py-3.5 text-left"
            >
              <span>
                <span className="block text-[15px] font-bold">{d.title}</span>
                <span className="text-muted-foreground block text-xs">
                  Versión {versionName(d.version)} · {formatDay(d.publishedAt)}
                </span>
              </span>
              <ChevronRight size={18} className="text-primary flex-none" />
            </button>
          ))}
        </div>
        <p className="bg-background text-body rounded-[14px] px-4 py-3.5 text-[13px] leading-relaxed">
          Las alergias, el embarazo y otras necesidades de los invitados solo
          las ven la organización, la finca y el catering, para preparar su
          menú.
          {retentionDays !== null &&
            ` Se borran ${retentionDays === 365 ? 'un año' : `${retentionDays} días`} después de la boda.`}
        </p>
        <label className="flex cursor-pointer items-start gap-3 text-sm leading-normal">
          <input
            type="checkbox"
            checked={ok}
            onChange={(e) => setOk(e.target.checked)}
            className="accent-primary mt-px size-5 flex-none"
          />
          <span>{sentence}</span>
        </label>
        <Button
          className="h-[50px] rounded-[14px] text-[15px] font-bold"
          disabled={!ok || accept.isPending}
          onClick={() => accept.mutate(pending.map((d) => d.id))}
        >
          {accept.isPending ? 'Guardando…' : 'Aceptar y continuar'}
        </Button>
        <div className="text-muted-foreground flex flex-wrap justify-center gap-x-4 text-xs">
          {EXTRA.map((e) => (
            <button
              key={e.kind}
              type="button"
              className="min-h-8 underline-offset-2 hover:underline"
              onClick={() => setReading({ kind: e.kind, title: e.label })}
            >
              {e.label}
            </button>
          ))}
          <button
            type="button"
            className="min-h-8 underline-offset-2 hover:underline"
            onClick={onSignOut}
          >
            Salir
          </button>
        </div>
      </main>
      {reading && (
        <LegalDocumentDialog
          kind={reading.kind}
          title={reading.title}
          onClose={() => setReading(null)}
        />
      )}
    </div>
  );
}
