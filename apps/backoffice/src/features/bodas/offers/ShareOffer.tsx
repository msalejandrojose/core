import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/lib/toast';
import { fieldClass } from '../components/kit';
import { Field } from '../pages/NewWeddingPage';
import { useEmailOffer, useOfferPdf, type Offer } from './api';

export const wide = 'h-12 w-full rounded-xl text-[15px] font-bold';

/** Mandar el enlace: WhatsApp lo abre la persona, el correo sale de aquí. */
export function ShareOffer({ offer }: { offer: Offer }) {
  const [mailing, setMailing] = useState(false);
  const [email, setEmail] = useState(offer.contactEmail ?? '');
  const send = useEmailOffer(offer.id);
  const pdf = useOfferPdf(offer);
  const text = `Hola, ${offer.coupleNames}. Este es vuestro presupuesto de ${offer.venue.name}: ${offer.url}`;

  function submit(e: FormEvent) {
    e.preventDefault();
    send.mutate(email.trim(), { onSuccess: () => setMailing(false) });
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(offer.url);
      toast.success('Enlace copiado');
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <Button asChild className={wide}>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Enviar por WhatsApp
        </a>
      </Button>
      {mailing ? (
        <form
          onSubmit={submit}
          className="flex flex-col gap-2.5 rounded-xl border p-4"
        >
          <Field label="Correo de la pareja">
            <Input
              type="email"
              required
              autoFocus
              maxLength={255}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={fieldClass}
            />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" className="h-11" disabled={send.isPending}>
              {send.isPending ? 'Enviando…' : 'Enviar'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              onClick={() => setMailing(false)}
            >
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <Button
          variant="outline"
          className={wide}
          onClick={() => setMailing(true)}
        >
          Enviar por correo
        </Button>
      )}
      <Button variant="outline" className={wide} onClick={() => void copy()}>
        Copiar enlace
      </Button>
      <Button
        variant="outline"
        className={wide}
        disabled={pdf.isPending}
        onClick={() => pdf.mutate()}
      >
        {pdf.isPending ? 'Preparando…' : 'Descargar PDF'}
      </Button>
    </div>
  );
}
