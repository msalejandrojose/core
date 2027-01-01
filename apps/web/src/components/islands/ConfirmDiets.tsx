import { useState } from 'react';
import {
  confirmDiets,
  fetchRsvp,
  RsvpError,
  type RsvpView,
} from '../../lib/rsvp';
import { dietLines } from '../../lib/rsvp-needs';
import { Section } from './GuestPortal';

/**
 * Las alergias o la dieta las apuntó otra persona: la del enlace las ve, dice
 * si están bien y da permiso para guardarlas. Vale aunque el plazo de respuesta
 * haya terminado.
 */
export default function ConfirmDiets({
  token,
  view,
  solo,
  onDone,
  onChange,
}: {
  token: string;
  view: RsvpView;
  solo: boolean;
  onDone: (v: RsvpView) => void;
  /** Abre el formulario, si aún se puede responder. */
  onChange?: () => void;
}) {
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    if (!consent) {
      setError('Marca la casilla para darnos permiso.');
      return;
    }
    setSending(true);
    setError('');
    try {
      onDone(await confirmDiets(token, view.version));
    } catch (e) {
      if (e instanceof RsvpError && e.status === 409) {
        // Ha cambiado mientras lo leía: se enseña lo nuevo.
        setConsent(false);
        setError('Esto acaba de cambiar. Míralo otra vez.');
        await fetchRsvp(token)
          .then(onDone)
          .catch(() => undefined);
      } else setError('No se ha podido guardar. Inténtalo de nuevo.');
    } finally {
      setSending(false);
    }
  }

  return (
    <Section title="¿Está bien lo que han apuntado?">
      <p className="m-0 text-base leading-relaxed text-[#3D3734]">
        Los novios han apuntado esto para la comida. Falta que nos{' '}
        {solo ? 'digas' : 'digáis'} si es correcto.
      </p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-base">
        {view.guests
          .filter((g) => g.healthPending)
          .map((g) => (
            <li key={g.id} className="break-words">
              <span className="font-semibold">
                {g.firstName} {g.lastName ?? ''}
              </span>
              {dietLines(view, g).map((n) => (
                <div key={n} className="text-[#3D3734]">
                  {n}
                </div>
              ))}
            </li>
          ))}
      </ul>
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E7E2DC] bg-white p-4 text-base leading-relaxed">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            setError('');
          }}
          className="m-0 mt-0.5 size-[22px] flex-none accent-[#8C3B55]"
        />
        <span>
          Doy permiso a Unaly para guardar estos datos de salud y dieta y
          enseñárselos a los novios, la organización, la finca y el catering,
          solo para preparar la comida. Si son de un menor de 14 años, soy su
          madre, padre o tutor. Si son de otro adulto, me ha dado su permiso.
          Puedo retirarlo cuando quiera.
        </span>
      </label>
      <div
        role="alert"
        className="text-base font-semibold text-[#8C3B55] empty:hidden"
      >
        {error}
      </div>
      <button
        type="button"
        disabled={sending}
        onClick={() => void confirm()}
        className="min-h-[52px] rounded-[14px] bg-[#8C3B55] px-4 text-base font-bold text-white disabled:opacity-60"
      >
        {sending ? 'Guardando…' : 'Está bien'}
      </button>
      {onChange ? (
        <button
          type="button"
          onClick={onChange}
          className="min-h-12 self-start text-base font-semibold text-[#8C3B55]"
        >
          Hay que cambiarlo
        </button>
      ) : (
        <p className="m-0 text-base leading-relaxed text-[#3D3734]">
          Si hay que cambiarlo, {solo ? 'escribe' : 'escribid'} a los novios. Si
          no {solo ? 'quieres' : 'queréis'} que lo guardemos,{' '}
          {solo ? 'puedes' : 'podéis'} pedir que lo borremos más abajo.
        </p>
      )}
    </Section>
  );
}
