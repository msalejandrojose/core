import { useRef, useState, type FormEvent } from 'react';
import { requestData, RsvpError, type DataRequestKind } from '../../lib/rsvp';

const KINDS: { value: DataRequestKind; label: string }[] = [
  { value: 'ACCESS', label: 'Ver los datos guardados' },
  { value: 'RECTIFY', label: 'Corregir un dato' },
  { value: 'ERASE', label: 'Borrar los datos' },
];

const field =
  'min-h-12 w-full rounded-xl border border-[#E7E2DC] bg-white px-3.5 text-base font-medium text-[#1F1B1A] focus:outline-none focus:ring-2 focus:ring-[#8C3B55]/40';

const longDay = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** "Vuestros datos": privacidad y pedir ver, corregir o borrar los datos. */
export default function DataRequestDialog({
  token,
  solo,
  people,
}: {
  token: string;
  /** Una persona sola: de tú. Un grupo: de vosotros. */
  solo: boolean;
  people: { id: string; name: string }[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<DataRequestKind>('ACCESS');
  const [guestId, setGuestId] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [dueDate, setDueDate] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      const sent = await requestData(token, {
        kind,
        guestId: guestId || people[0].id,
        email: email.trim(),
        message: message.trim() || null,
      });
      setDueDate(longDay.format(new Date(sent.dueDate)));
    } catch (err) {
      setError(
        err instanceof RsvpError
          ? err.message
          : 'No se ha podido enviar. Inténtalo de nuevo.',
      );
    } finally {
      setSending(false);
    }
  }

  const title = solo ? 'Tus datos' : 'Vuestros datos';

  return (
    <>
      <p className="m-0 text-center text-sm text-[#6B635E]">
        <a
          href="/legal/privacidad"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center px-2 text-[#6B635E] underline"
        >
          Privacidad
        </a>
        {people.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setDueDate('');
              setError('');
              dialog.current?.showModal();
            }}
            className="min-h-11 px-2 text-[#6B635E] underline"
          >
            {title}
          </button>
        )}
      </p>
      <dialog
        ref={dialog}
        aria-labelledby="datos-titulo"
        className="m-auto max-h-[90svh] w-[min(100%-2.5rem,400px)] overflow-y-auto rounded-2xl border-0 bg-white p-5 text-left text-[#1F1B1A] backdrop:bg-black/50"
      >
        <h2 id="datos-titulo" className="m-0 text-xl font-extrabold">
          {title}
        </h2>
        {dueDate ? (
          <>
            <p
              role="status"
              className="m-0 mt-2 text-base leading-relaxed text-[#3D3734]"
            >
              Petición enviada. {solo ? 'Te' : 'Os'} contestaremos en{' '}
              {email.trim()} antes del {dueDate}.
            </p>
            <button
              type="button"
              autoFocus
              onClick={() => dialog.current?.close()}
              className="mt-4 min-h-[52px] w-full rounded-[14px] bg-[#8C3B55] text-base font-bold text-white"
            >
              Cerrar
            </button>
          </>
        ) : (
          <form onSubmit={submit} className="mt-2 flex flex-col gap-4">
            <p className="m-0 text-base leading-relaxed text-[#3D3734]">
              {solo ? 'Puedes' : 'Podéis'} pedir ver, corregir o borrar lo que
              guardamos de {solo ? 'ti' : 'vosotros'}. Contestamos en un mes como máximo.
            </p>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {solo ? 'Qué necesitas' : 'Qué necesitáis'}
              <select
                className={field}
                value={kind}
                onChange={(e) => setKind(e.target.value as DataRequestKind)}
              >
                {KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </label>
            {people.length > 1 && (
              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                De quién
                <select
                  className={field}
                  value={guestId || people[0].id}
                  onChange={(e) => setGuestId(e.target.value)}
                >
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {solo ? 'Email para contestarte' : 'Email para contestaros'}
              <input
                type="email"
                required
                autoComplete="email"
                className={field}
                value={email}
                maxLength={255}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Algo que debamos saber
              <textarea
                rows={2}
                placeholder="Opcional"
                className={`${field} py-3`}
                value={message}
                maxLength={2000}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <div
              role="alert"
              className="text-base font-semibold text-[#8C3B55] empty:hidden"
            >
              {error}
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={sending}
                className="min-h-[52px] rounded-[14px] bg-[#8C3B55] text-base font-bold text-white disabled:opacity-60"
              >
                {sending ? 'Enviando…' : 'Enviar petición'}
              </button>
              <button
                type="button"
                onClick={() => dialog.current?.close()}
                className="min-h-12 rounded-[14px] text-base font-semibold text-[#8C3B55]"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
