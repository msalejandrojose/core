import { Check } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth.store';
import {
  useCreateWedding,
  useVenueAvailability,
  useVenues,
  useWeddingPacks,
  useWeddingPlanners,
  type Venue,
  type VenueAvailability,
  type WeddingDetail,
} from '../api';
import {
  EmptyState,
  fieldClass,
  PageTitle,
  Panel,
  Row,
} from '../components/kit';
import { parseEuros } from '../finance/api';
import { useOffer, type Offer } from '../offers/api';
import { formatDay, formatDayLong, formatEuros, personName } from '../format';

const STEPS = ['Pareja', 'Fecha y finca', 'Paquete', 'Equipo'] as const;

interface FormState {
  partnerAName: string;
  partnerBName: string;
  contactEmail: string;
  contactPhone: string;
  leadSource: string;
  noDateYet: boolean;
  date: string;
  estimatedGuests: string;
  venueId: string | null;
  packId: string | null;
  budget: string;
  coordinatorId: string | null;
  inviteCouple: boolean;
  requestVenueHold: boolean;
}

const INITIAL: FormState = {
  partnerAName: '',
  partnerBName: '',
  contactEmail: '',
  contactPhone: '',
  leadSource: '',
  noDateYet: false,
  date: '',
  estimatedGuests: '',
  venueId: null,
  packId: null,
  budget: '',
  coordinatorId: null,
  inviteCouple: true,
  requestVenueHold: true,
};

type Errors = Partial<
  Record<
    | 'partnerAName'
    | 'partnerBName'
    | 'contactEmail'
    | 'contactPhone'
    | 'date'
    | 'budget',
    string
  >
>;

const today = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
};

/** Lo escrito se guarda en esta pestaña: recargar o salir no lo borra. */
function readDraft(key: string): { step: number; f: FormState } | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(key) ?? 'null') as {
      step: number;
      f: FormState;
    } | null;
    return d && { step: d.step, f: { ...INITIAL, ...d.f } };
  } catch {
    return null;
  }
}

const AVAIL: Record<
  VenueAvailability['status'] | 'CHECKING' | 'UNKNOWN',
  { label: string; className: string }
> = {
  FREE: { label: 'Fecha libre', className: 'text-success' },
  HOLD: { label: 'Pre-reservada', className: 'text-warning' },
  BOOKED: { label: 'Fecha ocupada', className: 'text-primary' },
  CHECKING: { label: 'Comprobando fecha…', className: 'text-muted-foreground' },
  UNKNOWN: { label: 'Sin comprobar', className: 'text-warning' },
};

/** Alta de boda en 4 pasos, como el prototipo (NuevaBoda). */
export function NewWeddingPage() {
  const [params] = useSearchParams();
  const offerId = params.get('presupuesto') ?? undefined;
  const offer = useOffer(offerId);
  // Al crearla, el presupuesto deja de poder usarse: aquí se sigue viendo.
  const [usable, setUsable] = useState<Offer | null>(null);
  if (offer.data?.canCreateWedding && usable?.id !== offerId)
    setUsable(offer.data);
  if (!offerId || usable?.id === offerId)
    return <NewWedding key={offerId} offer={offerId ? usable : null} />;
  if (offer.isLoading)
    return <Skeleton className="h-96 w-full rounded-[18px]" />;
  const weddingId = offer.data?.weddingId;
  return (
    <Panel>
      <EmptyState
        title={
          weddingId
            ? 'La boda de este presupuesto ya está creada'
            : 'No podemos crear la boda de este presupuesto'
        }
        action={
          weddingId && (
            <Button asChild>
              <Link to={`/bodas/${weddingId}`}>Abrir la boda</Link>
            </Button>
          )
        }
      />
    </Panel>
  );
}

/** Lo que ya se sabe por el presupuesto. */
function fromOffer(o: Offer): FormState {
  const [a, ...rest] = o.coupleNames.split(/\s+(?:y|e|&|\+)\s+/i);
  return {
    ...INITIAL,
    partnerAName: a.trim(),
    partnerBName: rest.join(' y ').trim(),
    contactEmail: o.contactEmail ?? '',
    date: o.date ?? '',
    estimatedGuests: String(o.guests),
    venueId: o.venue.id,
    // Al firmar quedó reservada; sin firma hay que pedírsela a la finca.
    requestVenueHold: !o.signature,
  };
}

function NewWedding({ offer }: { offer: Offer | null }) {
  const userId = useAuthStore((s) => s.user?.id);
  const draftKey = `nueva-boda:${userId ?? ''}${offer ? `:${offer.id}` : ''}`;
  const [initial] = useState(() => (offer ? fromOffer(offer) : INITIAL));
  const [draft] = useState(() => readDraft(draftKey));
  const [recovered, setRecovered] = useState(Boolean(draft));
  const [step, setStep] = useState(draft?.step ?? 1);
  const [f, setF] = useState<FormState>(draft?.f ?? initial);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const form = useRef<HTMLFormElement>(null);
  const [created, setCreated] = useState<WeddingDetail | null>(null);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setError('');
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  useEffect(() => {
    if (created || JSON.stringify(f) === JSON.stringify(initial))
      sessionStorage.removeItem(draftKey);
    else sessionStorage.setItem(draftKey, JSON.stringify({ step, f }));
  }, [draftKey, step, f, created, initial]);

  // Cada paso empieza por arriba, con el foco en su título.
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step && !created) return;
    shown.current = step;
    const title = form.current?.querySelector<HTMLElement>('h2');
    title?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step, created]);

  const venues = useVenues({ isActive: true });
  const day = !f.noDateYet && f.date ? f.date : null;
  // De una fecha pasada no se dice si está libre: no se puede elegir.
  const availability = useVenueAvailability(day && day >= today() ? day : null);
  const packs = useWeddingPacks();
  const planners = useWeddingPlanners();
  const create = useCreateWedding();

  const venueCards = useMemo<
    (Venue & { status: keyof typeof AVAIL | null })[]
  >(() => {
    const status = new Map(
      (availability.data ?? []).map((a) => [a.venueId, a.status]),
    );
    return (venues.data ?? []).map((v) => ({
      ...v,
      // Sin respuesta no se da por libre: se dice que no lo sabemos.
      status:
        !day || day < today()
          ? null
          : availability.isError
            ? 'UNKNOWN'
            : !availability.data
              ? 'CHECKING'
              : (status.get(v.id) ?? 'FREE'),
    }));
  }, [venues.data, availability.data, availability.isError, day]);

  const venue = venueCards.find((v) => v.id === f.venueId) ?? null;
  const pack = packs.data?.find((p) => p.id === f.packId) ?? null;
  const coordinator =
    planners.data?.find((p) => p.id === f.coordinatorId) ?? null;
  const guests = Number(f.estimatedGuests) || 0;
  const budgetCents = parseEuros(f.budget);
  const couple =
    f.partnerAName || f.partnerBName
      ? `${f.partnerAName.trim() || '…'} & ${f.partnerBName.trim() || '…'}`
      : 'Nueva pareja';
  const canHold = Boolean(venue && day);
  const emailOk = /^\S+@\S+\.\S+$/.test(f.contactEmail.trim());

  function fieldErrors(): Errors {
    if (step === 1) {
      const phone = f.contactPhone.replace(/\D/g, '');
      return {
        ...(!f.partnerAName.trim() && { partnerAName: 'Escribe el nombre.' }),
        ...(!f.partnerBName.trim() && { partnerBName: 'Escribe el nombre.' }),
        ...(f.contactEmail.trim() &&
          !emailOk && {
            contactEmail:
              'Falta algo en el email. Por ejemplo: pareja@email.com',
          }),
        ...(f.contactPhone.trim() &&
          phone.length < 9 && {
            contactPhone: 'Faltan números: son al menos 9.',
          }),
      };
    }
    if (step === 2 && !f.noDateYet) {
      if (!f.date)
        return { date: 'Elige una fecha o marca que aún no la tienen.' };
      if (f.date < today())
        return { date: 'Esa fecha ya ha pasado. Elige otra.' };
    }
    if (step === 3 && f.budget.trim() && budgetCents === null)
      return { budget: 'Escribe solo la cantidad. Por ejemplo: 35.000' };
    return {};
  }

  function validate(): string {
    // La finca puede faltar: muchas parejas eligen antes la fecha.
    // La de un presupuesto se comprueba al crearla: puede guardarla él mismo.
    if (step === 2 && !offer && !f.noDateYet && f.venueId) {
      if (venue?.status === 'CHECKING')
        return 'Estamos comprobando la fecha. Prueba en un momento.';
      if (venue?.status === 'UNKNOWN')
        return 'No hemos podido comprobar si la fecha está libre.';
      if (venue?.status && venue.status !== 'FREE') {
        return `Esa fecha no está libre en ${venue.name}.`;
      }
    }
    return '';
  }

  function next(e: FormEvent) {
    e.preventDefault();
    const wrong = fieldErrors();
    setErrors(wrong);
    const first = Object.keys(wrong)[0];
    if (first) {
      setError('');
      form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const err = validate();
    if (err) return setError(err);
    if (step < 4) return setStep(step + 1);
    create.mutate(
      {
        partnerAName: f.partnerAName.trim(),
        partnerBName: f.partnerBName.trim(),
        contactEmail: f.contactEmail.trim() || null,
        contactPhone: f.contactPhone.trim() || null,
        leadSource: f.leadSource.trim() || null,
        date: day,
        estimatedGuests: guests || null,
        venueId: f.noDateYet ? null : f.venueId,
        packId: f.packId,
        budgetTargetCents: budgetCents,
        coordinatorId: f.coordinatorId,
        inviteCouple: f.inviteCouple && emailOk,
        requestVenueHold: !offer?.signature && f.requestVenueHold && canHold,
        offerId: offer?.id ?? null,
      },
      {
        onSuccess: (w) => setCreated(w ?? null),
        onError: (err) =>
          setError(
            err instanceof TypeError
              ? 'No hay conexión. No se ha creado la boda; lo que has escrito sigue aquí.'
              : getApiErrorMessage(err, 'No se pudo crear la boda.'),
          ),
      },
    );
  }

  return (
    <>
      <PageTitle
        title="Nueva boda"
        crumbs={[{ label: 'Bodas', to: '/bodas' }, { label: 'Nueva boda' }]}
      />

      {recovered && !created && (
        <div
          role="status"
          className="bg-info-soft text-info flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl px-4 py-1.5 text-sm font-medium"
        >
          Seguimos donde lo dejaste.
          <button
            type="button"
            className="min-h-11 font-bold underline"
            onClick={() => {
              setF(initial);
              setStep(1);
              setErrors({});
              setError('');
              setRecovered(false);
            }}
          >
            Empezar de cero
          </button>
        </div>
      )}

      <ol
        aria-label="Pasos"
        className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2 md:grid-cols-4"
      >
        {STEPS.map((label, i) => {
          const n = i + 1;
          const cur = n === step && !created;
          const past = n < step || Boolean(created);
          return (
            <li key={label}>
              <button
                type="button"
                aria-current={cur ? 'step' : undefined}
                disabled={!cur && (n > step || Boolean(created))}
                onClick={() => {
                  if (n < step && !created) {
                    setStep(n);
                    setError('');
                  }
                }}
                className={cn(
                  'flex min-h-[52px] w-full items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left',
                  cur && 'bg-card border-primary',
                  past && 'bg-card',
                  !cur && !past && 'text-muted-foreground bg-transparent',
                )}
              >
                <span
                  className={cn(
                    'flex size-7 flex-none items-center justify-center rounded-full text-[13px] font-extrabold',
                    cur && 'bg-primary text-primary-foreground',
                    past && 'bg-success-soft text-success',
                    !cur && !past && 'bg-secondary text-muted-foreground',
                  )}
                >
                  {past ? <Check size={14} strokeWidth={3} /> : n}
                </span>
                <span className="text-sm font-semibold">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-start gap-5">
        <form
          ref={form}
          onSubmit={next}
          noValidate
          className="bg-card flex min-w-0 flex-[2_1_480px] flex-col gap-5 rounded-[18px] border p-5 max-md:basis-full md:p-6"
        >
          {created ? (
            <Done wedding={created} wanted={f} />
          ) : (
            <>
              {step === 1 && (
                <Step title="¿Quiénes se casan?">
                  <Grid>
                    <Field
                      label="Nombre de la primera persona"
                      error={errors.partnerAName}
                    >
                      <Input
                        name="partnerAName"
                        aria-invalid={Boolean(errors.partnerAName)}
                        autoFocus
                        value={f.partnerAName}
                        onChange={(e) => set('partnerAName', e.target.value)}
                        placeholder="Por ejemplo, Irene"
                        className={fieldClass}
                      />
                    </Field>
                    <Field
                      label="Nombre de la segunda persona"
                      error={errors.partnerBName}
                    >
                      <Input
                        name="partnerBName"
                        aria-invalid={Boolean(errors.partnerBName)}
                        value={f.partnerBName}
                        onChange={(e) => set('partnerBName', e.target.value)}
                        placeholder="Por ejemplo, Raúl"
                        className={fieldClass}
                      />
                    </Field>
                    <Field
                      label="Email de contacto"
                      hint="Opcional. Hace falta para invitarlos a su app."
                      error={errors.contactEmail}
                    >
                      <Input
                        name="contactEmail"
                        aria-invalid={Boolean(errors.contactEmail)}
                        type="email"
                        value={f.contactEmail}
                        onChange={(e) => set('contactEmail', e.target.value)}
                        placeholder="pareja@email.com"
                        className={fieldClass}
                      />
                    </Field>
                    <Field
                      label="Teléfono"
                      hint="Opcional"
                      error={errors.contactPhone}
                    >
                      <Input
                        name="contactPhone"
                        aria-invalid={Boolean(errors.contactPhone)}
                        type="tel"
                        value={f.contactPhone}
                        onChange={(e) => set('contactPhone', e.target.value)}
                        placeholder="600 000 000"
                        className={fieldClass}
                      />
                    </Field>
                  </Grid>
                  <Field label="¿Cómo nos conocieron?" hint="Opcional">
                    <Input
                      value={f.leadSource}
                      onChange={(e) => set('leadSource', e.target.value)}
                      placeholder="Recomendación, Instagram, feria de bodas…"
                      className={fieldClass}
                    />
                  </Field>
                </Step>
              )}

              {step === 2 && (
                <Step title="Fecha y finca">
                  {offer ? (
                    <>
                      <p className="bg-success-soft text-success rounded-xl px-4 py-3 text-[15px] font-semibold">
                        {offer.venue.name}, {formatDay(offer.date)}.{' '}
                        {offer.signature
                          ? 'La fecha quedó reservada al firmar el presupuesto.'
                          : 'Les interesa el presupuesto, pero no lo han firmado.'}
                      </p>
                      <GuestsField
                        value={f.estimatedGuests}
                        onChange={(v) => set('estimatedGuests', v)}
                      />
                    </>
                  ) : (
                    <>
                      <label className="text-body flex min-h-11 items-center gap-2.5 text-sm font-medium">
                        <input
                          type="checkbox"
                          checked={f.noDateYet}
                          onChange={(e) => set('noDateYet', e.target.checked)}
                          className="accent-primary size-[22px]"
                        />
                        Aún no tienen fecha
                      </label>
                      {!f.noDateYet && (
                        <>
                          <Grid>
                            <Field label="Fecha de la boda" error={errors.date}>
                              <Input
                                name="date"
                                aria-invalid={Boolean(errors.date)}
                                type="date"
                                min={today()}
                                value={f.date}
                                onChange={(e) => set('date', e.target.value)}
                                className={fieldClass}
                              />
                            </Field>
                            <Field
                              label="Invitados aproximados"
                              hint="Opcional"
                            >
                              <Input
                                type="number"
                                min={1}
                                step={1}
                                inputMode="numeric"
                                placeholder="Por ejemplo, 150"
                                value={f.estimatedGuests}
                                onChange={(e) =>
                                  set('estimatedGuests', e.target.value)
                                }
                                className={fieldClass}
                              />
                            </Field>
                          </Grid>
                          <div className="flex flex-col gap-0.5">
                            <div className="text-sm font-semibold">Finca</div>
                            <div className="text-muted-foreground text-[13px]">
                              Opcional. Si aún no la tienen, sigue sin elegir
                              ninguna.
                            </div>
                          </div>
                          {availability.isError && (
                            <div
                              role="alert"
                              className="bg-warning-soft text-warning flex flex-wrap items-center justify-between gap-x-4 rounded-xl px-4 py-1.5 text-sm font-medium"
                            >
                              No hemos podido comprobar qué fincas están libres.
                              <button
                                type="button"
                                className="min-h-11 font-bold underline"
                                onClick={() => void availability.refetch()}
                              >
                                Reintentar
                              </button>
                            </div>
                          )}
                          {venueCards.length === 0 && !venues.isLoading ? (
                            <p className="text-muted-foreground text-sm">
                              Aún no hay fincas activas.{' '}
                              <Link
                                to="/fincas"
                                className="text-primary font-semibold hover:underline"
                              >
                                Da de alta la primera
                              </Link>
                              .
                            </p>
                          ) : (
                            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5">
                              {venueCards.map((v) => {
                                const on = v.id === f.venueId;
                                return (
                                  <button
                                    key={v.id}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() =>
                                      set('venueId', on ? null : v.id)
                                    }
                                    className={cn(
                                      'flex flex-col items-start gap-0.5 rounded-xl px-4 py-3.5 text-left',
                                      on
                                        ? 'bg-primary-soft border-primary border-2'
                                        : 'bg-card border',
                                    )}
                                  >
                                    <span className="text-[15px] font-bold">
                                      {v.name}
                                    </span>
                                    <span className="text-muted-foreground text-[13px]">
                                      {[
                                        v.city,
                                        v.maxCapacity
                                          ? `hasta ${v.maxCapacity}`
                                          : null,
                                      ]
                                        .filter(Boolean)
                                        .join(' · ') || 'Sin aforo indicado'}
                                    </span>
                                    <span
                                      className={cn(
                                        'mt-1 text-xs font-semibold',
                                        v.status
                                          ? AVAIL[v.status].className
                                          : 'text-muted-foreground',
                                      )}
                                    >
                                      {v.status
                                        ? AVAIL[v.status].label
                                        : 'Elige fecha para ver disponibilidad'}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}
                      {f.noDateYet && (
                        <GuestsField
                          value={f.estimatedGuests}
                          onChange={(v) => set('estimatedGuests', v)}
                        />
                      )}
                    </>
                  )}
                </Step>
              )}

              {step === 3 && (
                <Step title="Paquete y presupuesto">
                  {packs.data && packs.data.length === 0 && (
                    <p className="text-muted-foreground text-sm">
                      Aún no hay paquetes. Puedes seguir sin elegir uno.
                    </p>
                  )}
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
                    {(packs.data ?? []).map((p) => {
                      const on = p.id === f.packId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => set('packId', on ? null : p.id)}
                          className={cn(
                            'flex flex-col items-start gap-1 rounded-xl p-4 text-left',
                            on
                              ? 'bg-primary-soft border-primary border-2'
                              : 'bg-card border',
                          )}
                        >
                          <span className="text-base font-extrabold">
                            {p.name}
                          </span>
                          {p.description && (
                            <span className="text-muted-foreground text-[13px] leading-snug">
                              {p.description}
                            </span>
                          )}
                          <span className="mt-1.5 text-sm font-bold">
                            {p.priceCents
                              ? `Desde ${formatEuros(p.priceCents)}`
                              : 'Según proyecto'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <Field
                    label="Presupuesto total de la pareja (€)"
                    hint="Opcional"
                    error={errors.budget}
                  >
                    <Input
                      name="budget"
                      aria-invalid={Boolean(errors.budget)}
                      inputMode="decimal"
                      value={f.budget}
                      onChange={(e) => set('budget', e.target.value)}
                      placeholder="Por ejemplo, 35.000"
                      className={cn(fieldClass, 'max-w-[280px]')}
                    />
                  </Field>
                </Step>
              )}

              {step === 4 && (
                <Step title="Equipo y accesos">
                  <div className="flex flex-col gap-0.5">
                    <div className="text-sm font-semibold">
                      ¿Quién coordina la boda?
                    </div>
                    <div className="text-muted-foreground text-[13px]">
                      Si no eliges a nadie, se queda sin coordinador.
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(planners.data ?? []).map((p) => {
                      const on = p.id === f.coordinatorId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => set('coordinatorId', on ? null : p.id)}
                          className={cn(
                            'min-h-11 rounded-full border px-4 text-sm font-semibold',
                            on
                              ? 'border-foreground bg-foreground text-background'
                              : 'bg-card text-body',
                          )}
                        >
                          {personName(p)}
                        </button>
                      );
                    })}
                  </div>
                  <Toggle
                    title="Invitar a la pareja a su app"
                    text={
                      emailOk
                        ? 'Recibirán un email para entrar y empezar con su lista de invitados.'
                        : 'Hace falta el email de la pareja (paso 1).'
                    }
                    checked={f.inviteCouple && emailOk}
                    disabled={!emailOk}
                    onChange={(v) => set('inviteCouple', v)}
                  />
                  {!offer?.signature && (
                    <Toggle
                      title="Pedir la fecha a la finca"
                      text={
                        canHold
                          ? 'Le llegará como reserva provisional (14 días) a su panel.'
                          : 'Hace falta elegir fecha y finca (paso 2).'
                      }
                      checked={f.requestVenueHold && canHold}
                      disabled={!canHold}
                      onChange={(v) => set('requestVenueHold', v)}
                    />
                  )}
                </Step>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4.5">
                {error && (
                  <p
                    role="alert"
                    className="text-destructive m-0 w-full text-sm font-semibold"
                  >
                    {error}
                  </p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setStep(Math.max(1, step - 1));
                    setError('');
                    setErrors({});
                  }}
                  className={cn(
                    'h-[52px] rounded-[10px] px-4.5 font-semibold md:h-11',
                    step === 1 && 'hidden',
                  )}
                >
                  Atrás
                </Button>
                <Button
                  type="submit"
                  disabled={create.isPending}
                  className="ml-auto h-[52px] rounded-[10px] px-5.5 text-[15px] font-bold max-md:flex-1 md:h-11"
                >
                  {step < 4
                    ? 'Continuar'
                    : create.isPending
                      ? 'Creando…'
                      : 'Crear boda'}
                </Button>
              </div>
            </>
          )}
        </form>

        <aside
          aria-label="Resumen"
          className="bg-card flex min-w-0 flex-[1_1_280px] flex-col gap-3.5 rounded-[18px] border p-5 md:p-6"
        >
          <div className="text-muted-foreground text-[13px] font-bold">
            Resumen
          </div>
          <div className="text-2xl leading-tight font-extrabold tracking-[-0.025em]">
            {couple}
          </div>
          <div className="flex flex-col">
            <Row label="Fecha">{day ? formatDayLong(day) : 'Sin fecha'}</Row>
            <Row label="Finca">
              {f.noDateYet ? 'Sin elegir' : (venue?.name ?? 'Sin elegir')}
            </Row>
            <Row label="Invitados">{guests || '—'}</Row>
            <Row label="Paquete">{pack?.name ?? 'Sin elegir'}</Row>
            <Row label="Presupuesto">
              {budgetCents ? formatEuros(budgetCents) : '—'}
            </Row>
            <Row label="Coordina">
              {coordinator ? personName(coordinator) : '—'}
            </Row>
          </div>
          {venue?.maxCapacity && guests > venue.maxCapacity && !f.noDateYet && (
            <div
              role="status"
              className="bg-warning-soft text-warning rounded-[10px] px-3 py-2.5 text-[13px] leading-snug"
            >
              {venue.name} admite hasta {venue.maxCapacity} invitados.
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

const list = (items: string[]) =>
  new Intl.ListFormat('es', { type: 'conjunction' }).format(items);

function Done({
  wedding,
  wanted,
}: {
  wedding: WeddingDetail;
  wanted: FormState;
}) {
  const missing = [
    !wedding.contactEmail && 'el email de la pareja',
    !wedding.date && 'la fecha',
    !wedding.venue && 'la finca',
    !wedding.coordinator && 'quién la coordina',
  ].filter((x) => typeof x === 'string');
  const parts = [
    wedding.couple.length
      ? 'La pareja recibirá su invitación a la app.'
      : wanted.inviteCouple && !wedding.contactEmail
        ? 'No hemos invitado a la pareja a su app porque falta su email.'
        : '',
    wedding.venueHold && wedding.venue
      ? `${wedding.venue.name} ya tiene la reserva provisional en su panel.`
      : '',
  ].filter(Boolean);
  return (
    <div className="flex flex-col items-start gap-3 py-3">
      <div className="bg-success-soft text-success flex size-14 items-center justify-center rounded-full">
        <Check size={26} strokeWidth={2.4} />
      </div>
      <h2
        tabIndex={-1}
        className="text-[22px] font-extrabold tracking-[-0.02em] outline-none"
      >
        Boda de {wedding.title} creada
      </h2>
      {parts.length > 0 && (
        <p className="text-body text-[15px] leading-relaxed">
          {parts.join(' ')}
        </p>
      )}
      {missing.length > 0 && (
        <p className="text-body text-[15px] leading-relaxed">
          Falta por saber: {list(missing)}. Añádelo cuando quieras en su ficha,
          con «Editar datos».
        </p>
      )}
      <Button
        asChild
        className="mt-1.5 h-11 rounded-[10px] px-4.5 font-semibold"
      >
        <Link to={`/bodas/${wedding.id}`}>Ir a la ficha de la boda</Link>
      </Button>
    </div>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4.5">
      <h2
        tabIndex={-1}
        className="text-xl font-extrabold tracking-[-0.02em] outline-none"
      >
        {title}
      </h2>
      {children}
    </div>
  );
}

function GuestsField({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Field label="Invitados aproximados" hint="Opcional">
      <Input
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        placeholder="Por ejemplo, 150"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(fieldClass, 'max-w-[280px]')}
      />
    </Field>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-4">
      {children}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
      {label}
      {children}
      {error ? (
        <span role="alert" className="text-destructive text-[13px]">
          {error}
        </span>
      ) : (
        hint && (
          <span className="text-muted-foreground text-[13px] font-normal">
            {hint}
          </span>
        )
      )}
    </label>
  );
}

function Toggle({
  title,
  text,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  text: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className={cn(
        'flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5',
        disabled ? 'opacity-60' : 'cursor-pointer',
      )}
    >
      <span>
        <span className="block text-[15px] font-bold">{title}</span>
        <span className="text-muted-foreground text-[13px]">{text}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-primary size-[22px] flex-none"
      />
    </label>
  );
}
