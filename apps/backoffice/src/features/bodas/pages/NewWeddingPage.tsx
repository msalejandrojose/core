import { Check } from 'lucide-react';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getApiErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import {
  useCreateWedding,
  useVenueAvailability,
  useVenues,
  useWeddingPacks,
  useWeddingPlanners,
  type VenueAvailability,
  type WeddingDetail,
} from '../api';
import { fieldClass, PageTitle, Row } from '../components/kit';
import { formatDayLong, formatEuros, personName } from '../format';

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
  estimatedGuests: '150',
  venueId: null,
  packId: null,
  budget: '',
  coordinatorId: null,
  inviteCouple: true,
  requestVenueHold: true,
};

const AVAIL: Record<
  VenueAvailability['status'],
  { label: string; className: string }
> = {
  FREE: { label: 'Fecha libre', className: 'text-success' },
  HOLD: { label: 'Pre-reservada', className: 'text-warning' },
  BOOKED: { label: 'Fecha ocupada', className: 'text-primary' },
};

/** Alta de boda en 4 pasos, como el prototipo (NuevaBoda). */
export function NewWeddingPage() {
  const [step, setStep] = useState(1);
  const [f, setF] = useState<FormState>(INITIAL);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<WeddingDetail | null>(null);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setError('');
  };

  const venues = useVenues({ isActive: true });
  const day = !f.noDateYet && f.date ? f.date : null;
  const availability = useVenueAvailability(day);
  const packs = useWeddingPacks();
  const planners = useWeddingPlanners();
  const create = useCreateWedding();

  const venueCards = useMemo(() => {
    const status = new Map(
      (availability.data ?? []).map((a) => [a.venueId, a.status]),
    );
    return (venues.data ?? []).map((v) => ({
      ...v,
      status: day ? (status.get(v.id) ?? 'FREE') : null,
    }));
  }, [venues.data, availability.data, day]);

  const venue = venueCards.find((v) => v.id === f.venueId) ?? null;
  const pack = packs.data?.find((p) => p.id === f.packId) ?? null;
  const coordinator =
    planners.data?.find((p) => p.id === f.coordinatorId) ?? null;
  const guests = Number(f.estimatedGuests) || 0;
  const budgetCents = f.budget ? Math.round(Number(f.budget) * 100) : null;
  const couple =
    f.partnerAName || f.partnerBName
      ? `${f.partnerAName.trim() || '…'} & ${f.partnerBName.trim() || '…'}`
      : 'Nueva pareja';
  const canHold = Boolean(venue && day);
  const emailOk = /^\S+@\S+\.\S+$/.test(f.contactEmail.trim());

  function validate(): string {
    if (step === 1) {
      if (!f.partnerAName.trim() || !f.partnerBName.trim())
        return 'Escribe los dos nombres.';
      if (f.contactEmail.trim() && !emailOk) return 'Revisa el email.';
    }
    if (step === 2 && !f.noDateYet) {
      if (!f.date) return 'Elige una fecha o marca que aún no la tienen.';
      if (!f.venueId) return 'Elige una finca o marca que aún no la tienen.';
      if (venue?.status && venue.status !== 'FREE') {
        return `Esa fecha no está libre en ${venue.name}.`;
      }
    }
    return '';
  }

  function next(e: FormEvent) {
    e.preventDefault();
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
        requestVenueHold: f.requestVenueHold && canHold,
      },
      {
        onSuccess: (w) => setCreated(w ?? null),
        onError: (err) =>
          setError(getApiErrorMessage(err, 'No se pudo crear la boda.')),
      },
    );
  }

  return (
    <>
      <PageTitle
        title="Nueva boda"
        crumbs={[{ label: 'Bodas', to: '/bodas' }, { label: 'Nueva boda' }]}
      />

      <ol aria-label="Pasos" className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const cur = n === step && !created;
          const past = n < step || Boolean(created);
          return (
            <li key={label}>
              <button
                type="button"
                aria-current={cur ? 'step' : undefined}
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
                    cur && 'bg-primary text-white',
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
          onSubmit={next}
          noValidate
          className="bg-card flex min-w-0 flex-[2_1_480px] flex-col gap-5 rounded-[18px] border p-7"
        >
          {created ? (
            <Done wedding={created} />
          ) : (
            <>
              {step === 1 && (
                <Step title="¿Quiénes se casan?">
                  <Grid>
                    <Field label="Nombre de la primera persona">
                      <Input
                        autoFocus
                        value={f.partnerAName}
                        onChange={(e) => set('partnerAName', e.target.value)}
                        placeholder="Por ejemplo, Irene"
                        className={fieldClass}
                      />
                    </Field>
                    <Field label="Nombre de la segunda persona">
                      <Input
                        value={f.partnerBName}
                        onChange={(e) => set('partnerBName', e.target.value)}
                        placeholder="Por ejemplo, Raúl"
                        className={fieldClass}
                      />
                    </Field>
                    <Field label="Email de contacto">
                      <Input
                        type="email"
                        value={f.contactEmail}
                        onChange={(e) => set('contactEmail', e.target.value)}
                        placeholder="pareja@email.com"
                        className={fieldClass}
                      />
                    </Field>
                    <Field label="Teléfono">
                      <Input
                        type="tel"
                        value={f.contactPhone}
                        onChange={(e) => set('contactPhone', e.target.value)}
                        placeholder="600 000 000"
                        className={fieldClass}
                      />
                    </Field>
                  </Grid>
                  <Field label="¿Cómo nos conocieron?">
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
                  <label className="text-body flex items-center gap-2.5 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={f.noDateYet}
                      onChange={(e) => set('noDateYet', e.target.checked)}
                      className="accent-primary size-4"
                    />
                    Aún no tienen fecha ni finca
                  </label>
                  {!f.noDateYet && (
                    <>
                      <Grid>
                        <Field label="Fecha de la boda">
                          <Input
                            type="date"
                            value={f.date}
                            onChange={(e) => set('date', e.target.value)}
                            className={fieldClass}
                          />
                        </Field>
                        <Field label="Invitados aproximados">
                          <Input
                            type="number"
                            min={1}
                            step={10}
                            value={f.estimatedGuests}
                            onChange={(e) =>
                              set('estimatedGuests', e.target.value)
                            }
                            className={fieldClass}
                          />
                        </Field>
                      </Grid>
                      <div className="text-sm font-semibold">Finca</div>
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
                                onClick={() => set('venueId', v.id)}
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
                    <Field label="Invitados aproximados">
                      <Input
                        type="number"
                        min={1}
                        step={10}
                        value={f.estimatedGuests}
                        onChange={(e) => set('estimatedGuests', e.target.value)}
                        className={cn(fieldClass, 'max-w-[280px]')}
                      />
                    </Field>
                  )}
                </Step>
              )}

              {step === 3 && (
                <Step title="Paquete y presupuesto">
                  {packs.data && packs.data.length === 0 && (
                    <p className="text-muted-foreground text-sm">
                      No hay paquetes configurados. Se cargan con{' '}
                      <code>seed:weddings</code>.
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
                            'flex flex-col items-start gap-1 rounded-[14px] p-4 text-left',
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
                  <Field label="Presupuesto total de la pareja (€)">
                    <Input
                      type="number"
                      min={0}
                      step={500}
                      value={f.budget}
                      onChange={(e) => set('budget', e.target.value)}
                      placeholder="40000"
                      className={cn(fieldClass, 'max-w-[280px]')}
                    />
                  </Field>
                </Step>
              )}

              {step === 4 && (
                <Step title="Equipo y accesos">
                  <div className="text-sm font-semibold">Coordinador</div>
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
                </Step>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setStep(Math.max(1, step - 1));
                    setError('');
                  }}
                  className={cn(
                    'h-11 rounded-[10px] px-4.5 font-semibold',
                    step === 1 && 'invisible',
                  )}
                >
                  Atrás
                </Button>
                {error && (
                  <span
                    role="alert"
                    className="text-primary text-sm font-semibold"
                  >
                    {error}
                  </span>
                )}
                <Button
                  type="submit"
                  disabled={create.isPending}
                  className="h-11 rounded-[10px] px-5.5 text-[15px] font-bold"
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
          className="bg-card flex min-w-0 flex-[1_1_280px] flex-col gap-3.5 rounded-[18px] border p-6"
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

function Done({ wedding }: { wedding: WeddingDetail }) {
  const parts = [
    wedding.couple.length ? 'La pareja recibirá su invitación a la app.' : '',
    wedding.venueHold && wedding.venue
      ? `${wedding.venue.name} ya tiene la reserva provisional en su panel.`
      : '',
  ].filter(Boolean);
  return (
    <div className="flex flex-col items-start gap-3 py-3">
      <div className="bg-success-soft text-success flex size-14 items-center justify-center rounded-full">
        <Check size={26} strokeWidth={2.4} />
      </div>
      <h2 className="text-[22px] font-extrabold tracking-[-0.02em]">
        Boda de {wedding.title} creada
      </h2>
      {parts.length > 0 && (
        <p className="text-body text-[15px] leading-relaxed">
          {parts.join(' ')}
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
      <h2 className="text-xl font-extrabold tracking-[-0.02em]">{title}</h2>
      {children}
    </div>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
      {children}
    </div>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold">
      {label}
      {children}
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
