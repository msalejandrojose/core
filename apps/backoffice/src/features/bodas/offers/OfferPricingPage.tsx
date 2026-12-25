import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  EmptyState,
  fieldClass,
  PageTitle,
  Panel,
  Segmented,
} from '../components/kit';
import { centsToInput, parseEuros } from '../finance/api';
import { formatEuros } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { Field } from '../pages/NewWeddingPage';
import {
  needsText,
  useOfferPricing,
  useOfferVenue,
  useSavePricing,
  type OfferPricing,
} from './api';
import { Switch } from './OfferFormPage';

/** Lo que cobra la finca y las condiciones de sus presupuestos. */
export function OfferPricingPage() {
  const { ctx } = useOutletContext<BodasOutletContext>();
  const { venueId, canManage } = useOfferVenue(ctx);
  const { data, isLoading } = useOfferPricing(venueId, canManage);
  if (isLoading) return <Skeleton className="h-96 w-full rounded-[18px]" />;
  if (!data)
    return (
      <Panel>
        <EmptyState title="No puedes ver estos precios">
          Los lleva la gerencia de la finca.
        </EmptyState>
      </Panel>
    );
  return <PricingForm key={venueId} venueId={venueId} pricing={data} />;
}

interface Extra {
  key: string;
  id: string | null;
  name: string;
  price: string;
  perGuest: boolean;
}

const extrasOf = (p: OfferPricing): Extra[] =>
  p.extras.map((e) => ({
    key: e.id,
    id: e.id,
    name: e.name,
    price: centsToInput(e.priceCents),
    perGuest: e.perGuest,
  }));

function PricingForm({
  venueId,
  pricing,
}: {
  venueId: string;
  pricing: OfferPricing;
}) {
  const save = useSavePricing(venueId);
  const [error, setError] = useState('');
  const [spaces, setSpaces] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      pricing.spaces.map((s) => [s.id, centsToInput(s.priceCents)]),
    ),
  );
  const [minimums, setMinimums] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      pricing.menus.map((m) => [m.id, String(m.minGuests ?? '')]),
    ),
  );
  const [extras, setExtras] = useState(() => extrasOf(pricing));
  const [days, setDays] = useState(String(pricing.terms.validityDays));
  const [sign, setSign] = useState(pricing.terms.asksSignature);
  const [deposit, setDeposit] = useState(
    centsToInput(pricing.terms.depositCents),
  );
  const [cancellation, setCancellation] = useState(
    pricing.terms.cancellationText ?? '',
  );
  const [payment, setPayment] = useState(pricing.terms.paymentText ?? '');
  const setExtra = (key: string, v: Partial<Extra>) =>
    setExtras((l) => l.map((e) => (e.key === key ? { ...e, ...v } : e)));

  function submit(e: FormEvent) {
    e.preventDefault();
    const money = (s: string) => (s.trim() ? parseEuros(s) : null);
    const wrong = (s: string) => s.trim() !== '' && parseEuros(s) === null;
    if (
      [...Object.values(spaces), deposit, ...extras.map((x) => x.price)].some(
        wrong,
      )
    )
      return setError(
        'Escribe los precios solo con números. Por ejemplo: 2.500',
      );
    if (extras.some((x) => !x.name.trim() || !x.price.trim()))
      return setError('A un extra le falta el nombre o el precio.');
    const validityDays = Number(days);
    if (
      !Number.isInteger(validityDays) ||
      validityDays < 1 ||
      validityDays > 365
    )
      return setError('Los días de validez van de 1 a 365.');
    setError('');
    save.mutate(
      {
        spaces: pricing.spaces.map((s) => ({
          id: s.id,
          priceCents: money(spaces[s.id]),
        })),
        menus: pricing.menus.map((m) => ({
          id: m.id,
          minGuests: Number(minimums[m.id]) || null,
        })),
        extras: extras.map((x) => ({
          id: x.id,
          name: x.name.trim(),
          priceCents: parseEuros(x.price)!,
          perGuest: x.perGuest,
        })),
        terms: {
          validityDays,
          asksSignature: sign,
          depositCents: money(deposit) || null,
          cancellationText: cancellation.trim() || null,
          paymentText: payment.trim() || null,
        },
      },
      // Los extras nuevos vuelven con su id: guardar otra vez no los repite.
      { onSuccess: (p) => setExtras(extrasOf(p)) },
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <PageTitle
        title="Precios y condiciones"
        subtitle="Todos los precios llevan el IVA incluido."
        crumbs={[
          { label: 'Presupuestos', to: `/presupuestos?finca=${venueId}` },
          { label: 'Precios y condiciones' },
        ]}
        actions={
          <Button
            type="submit"
            className="h-11 rounded-xl px-6 font-bold"
            disabled={save.isPending}
          >
            {save.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        }
      />
      {error && (
        <p role="alert" className="text-destructive text-sm font-semibold">
          {error}
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Espacios">
          {pricing.spaces.length ? (
            <>
              {pricing.spaces.map((s) => (
                <label
                  key={s.id}
                  className="flex items-center justify-between gap-4 text-[15px] font-semibold"
                >
                  {s.name}
                  <span className="flex flex-none items-center gap-2">
                    <Input
                      inputMode="decimal"
                      placeholder="Incluido"
                      value={spaces[s.id]}
                      onChange={(e) =>
                        setSpaces((v) => ({ ...v, [s.id]: e.target.value }))
                      }
                      className={`${fieldClass} w-28 text-right`}
                    />
                    €
                  </span>
                </label>
              ))}
              <p className="text-muted-foreground text-sm">
                Sin precio, sale como incluido.
              </p>
            </>
          ) : (
            <Link
              to={`/fincas/${venueId}?tab=espacios`}
              className="text-primary font-bold underline"
            >
              Añade los espacios de la finca
            </Link>
          )}
        </Panel>

        <Panel title="Extras">
          {extras.map((x) => (
            <div
              key={x.key}
              className="flex flex-col gap-2.5 border-b pb-4 last-of-type:border-b-0"
            >
              <Input
                aria-label="Nombre del extra"
                placeholder="Recena"
                maxLength={120}
                value={x.name}
                onChange={(e) => setExtra(x.key, { name: e.target.value })}
                className={fieldClass}
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <Segmented
                  label={`Cómo se cobra ${x.name}`}
                  value={x.perGuest ? 'guest' : 'fixed'}
                  onChange={(v) => setExtra(x.key, { perGuest: v === 'guest' })}
                  options={[
                    { value: 'fixed', label: 'Precio fijo' },
                    { value: 'guest', label: 'Por persona' },
                  ]}
                />
                <span className="flex items-center gap-2 text-[15px] font-semibold">
                  <Input
                    aria-label={`Precio de ${x.name || 'el extra'} en euros`}
                    inputMode="decimal"
                    value={x.price}
                    onChange={(e) => setExtra(x.key, { price: e.target.value })}
                    className={`${fieldClass} w-24 text-right`}
                  />
                  €
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="ml-auto size-11"
                  aria-label={`Quitar ${x.name || 'extra'}`}
                  onClick={() =>
                    setExtras((l) => l.filter((e) => e.key !== x.key))
                  }
                >
                  <Trash2 size={18} />
                </Button>
              </div>
            </div>
          ))}
          <button
            type="button"
            className="text-primary min-h-11 self-start text-[15px] font-bold"
            onClick={() =>
              setExtras((l) => [
                ...l,
                {
                  key: crypto.randomUUID(),
                  id: null,
                  name: '',
                  price: '',
                  perGuest: false,
                },
              ])
            }
          >
            Añadir extra
          </button>
        </Panel>

        <Panel
          title="Menús"
          action={
            <Link
              to={`/fincas/${venueId}?tab=carta`}
              className="text-primary inline-flex min-h-11 items-center text-[15px] font-bold"
            >
              Abrir la carta
            </Link>
          }
        >
          <p className="text-body text-[15px]">
            Se usan los precios de vuestra carta.
          </p>
          {pricing.menus.map((m) => (
            <label
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[15px] font-semibold"
            >
              <span>
                {m.name}
                <span className="text-muted-foreground block text-sm font-normal">
                  {m.priceCents === null
                    ? 'Sin precio en la carta'
                    : `${formatEuros(m.priceCents)} por persona`}
                </span>
              </span>
              <span className="flex flex-none items-center gap-2 text-sm font-normal">
                Desde
                <Input
                  type="number"
                  min={1}
                  max={5000}
                  aria-label={`Mínimo de invitados de ${m.name}`}
                  value={minimums[m.id]}
                  onChange={(e) =>
                    setMinimums((v) => ({ ...v, [m.id]: e.target.value }))
                  }
                  className={`${fieldClass} w-20 text-right`}
                />
                invitados
              </span>
            </label>
          ))}
        </Panel>

        <Panel title="Al crear un presupuesto">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Días de validez">
              <Input
                type="number"
                min={1}
                max={365}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className={fieldClass}
              />
            </Field>
            <Field label="Señal (€)" hint="Opcional">
              <Input
                inputMode="decimal"
                value={deposit}
                onChange={(e) => setDeposit(e.target.value)}
                className={fieldClass}
              />
            </Field>
          </div>
          <Switch
            on={sign}
            title="Pedir firma"
            text="Se puede cambiar en cada presupuesto"
            onChange={setSign}
          />
        </Panel>

        <Panel title="Condiciones" className="lg:col-span-2">
          <Field label="Cancelación y cambios de fecha">
            <Textarea
              rows={5}
              maxLength={5000}
              value={cancellation}
              onChange={(e) => setCancellation(e.target.value)}
              className="bg-card rounded-[10px] text-base md:text-[15px]"
            />
          </Field>
          <Field
            label="Pagos"
            hint="Con la cuenta donde hacer la señal. La pareja lo ve al firmar."
          >
            <Textarea
              rows={5}
              maxLength={5000}
              value={payment}
              onChange={(e) => setPayment(e.target.value)}
              className="bg-card rounded-[10px] text-base md:text-[15px]"
            />
          </Field>
          <p className="text-muted-foreground text-sm">
            {pricing.needs.length
              ? needsText(pricing.needs)
              : 'Hacen falta para poder pedir firma.'}{' '}
            {pricing.needs.includes('VENUE_IDENTITY') && (
              <Link
                to={`/fincas/${venueId}`}
                className="text-primary font-bold underline"
              >
                Abrir la ficha
              </Link>
            )}
          </p>
        </Panel>
      </div>
    </form>
  );
}
