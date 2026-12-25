import { useState, type ReactNode } from 'react';
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import { EmptyState, fieldClass, PageTitle, Panel } from '../components/kit';
import { centsToInput, parseEuros } from '../finance/api';
import { formatEuros } from '../format';
import type { BodasOutletContext } from '../layout/BodasLayout';
import { Field } from '../pages/NewWeddingPage';
import {
  needsText,
  previewUrl,
  useOffer,
  useOfferDate,
  useOfferPricing,
  useOfferVenue,
  useSaveOffer,
  useSendOffer,
  type Offer,
  type OfferInput,
  type OfferLine,
  type OfferPricing,
} from './api';
import { ShareOffer, wide } from './ShareOffer';

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return ymd(d);
};

/** Hacer un presupuesto o cambiar uno sin firmar. */
export function OfferFormPage() {
  const { id } = useParams<{ id: string }>();
  const { ctx } = useOutletContext<BodasOutletContext>();
  const mine = useOfferVenue(ctx);
  const { key: visit } = useLocation();
  const offer = useOffer(id);
  const venueId = id ? (offer.data?.venue.id ?? '') : mine.venueId;
  const canManage = id ? Boolean(offer.data?.canManage) : mine.canManage;
  const pricing = useOfferPricing(venueId, canManage);

  if ((id && offer.isLoading) || pricing.isLoading)
    return <Skeleton className="h-96 w-full rounded-[18px]" />;
  if (offer.data?.signature)
    return <Navigate to={`/presupuestos/${id}`} replace />;
  if (!pricing.data || (id && !offer.data))
    return (
      <Panel>
        <EmptyState title="No podemos abrir este presupuesto">
          Puede que ya no exista o que no lo lleves tú.
        </EmptyState>
      </Panel>
    );
  return (
    <OfferForm
      key={visit}
      venueId={venueId}
      pricing={pricing.data}
      offer={offer.data ?? null}
    />
  );
}

interface FreeLine {
  key: number;
  name: string;
  amount: string;
}

interface Choice {
  id: string;
  name: string;
  unitCents: number | null;
  perGuest: boolean;
  minGuests?: number | null;
}

/** Lo que ya está en el presupuesto sale con su precio de entonces. */
function choices(
  kind: OfferLine['kind'],
  now: Choice[],
  lines: OfferLine[],
): Choice[] {
  const kept = lines.filter((l) => l.kind === kind && l.refId);
  const same = (c: Choice) => kept.find((l) => l.refId === c.id);
  return [
    ...now.map((c) => {
      const l = same(c);
      return l
        ? { ...c, name: l.name, unitCents: l.unitCents, perGuest: l.perGuest }
        : c;
    }),
    ...kept
      .filter((l) => !now.some((c) => c.id === l.refId))
      .map((l) => ({
        id: l.refId!,
        name: l.name,
        unitCents: l.unitCents,
        perGuest: l.perGuest,
      })),
  ];
}

function OfferForm({
  venueId,
  pricing,
  offer,
}: {
  venueId: string;
  pricing: OfferPricing;
  offer: Offer | null;
}) {
  const navigate = useNavigate();
  const { terms } = pricing;
  const justSent = Boolean(
    (useLocation().state as { sent?: boolean } | null)?.sent,
  );
  // Lo último guardado: si el envío falla, no se crea otro al reintentar.
  const [saved, setSaved] = useState(offer);
  const [sharing, setSharing] = useState(justSent);
  const [error, setError] = useState('');
  const lines = offer?.lines ?? [];
  const picked = (kind: OfferLine['kind']) =>
    lines.flatMap((l) => (l.kind === kind && l.refId ? [l.refId] : []));

  const [who, setWho] = useState(offer?.coupleNames ?? '');
  const [date, setDate] = useState(offer?.date ?? '');
  const [guests, setGuests] = useState(String(offer?.guests ?? ''));
  const [spaceIds, setSpaceIds] = useState(() => picked('SPACE'));
  const [menuId, setMenuId] = useState<string | null>(
    () => picked('MENU')[0] ?? null,
  );
  const [extraIds, setExtraIds] = useState(() => picked('EXTRA'));
  // A mano: un precio y qué incluye, sin pasar por la tarifa. Es lo que sale
  // de entrada si la finca aún no ha puesto precios.
  const [byHand, setByHand] = useState(() =>
    lines.length
      ? lines.every((l) => l.kind === 'FREE')
      : !pricing.extras.length &&
        !pricing.menus.some((m) => m.priceCents) &&
        !pricing.spaces.some((s) => s.priceCents),
  );
  const freeSaved = lines.filter((l) => l.kind === 'FREE');
  const main = byHand ? freeSaved[0] : undefined;
  const [price, setPrice] = useState(main ? centsToInput(main.unitCents) : '');
  const [perGuest, setPerGuest] = useState(main?.perGuest ?? false);
  const [includes, setIncludes] = useState(main?.detail ?? '');
  const [free, setFree] = useState<FreeLine[]>(() =>
    freeSaved.slice(main ? 1 : 0).map((l, key) => ({
      key,
      name: l.name,
      amount: centsToInput(l.unitCents),
    })),
  );
  const [discount, setDiscount] = useState(
    offer?.discountCents ? centsToInput(offer.discountCents) : '',
  );
  const [validUntil, setValidUntil] = useState(
    offer?.validUntil ?? inDays(terms.validityDays),
  );
  const [sign, setSign] = useState(
    offer?.asksSignature ?? (terms.asksSignature && !pricing.needs.length),
  );
  const [hold, setHold] = useState(offer?.holdsDate ?? false);
  const [deposit, setDeposit] = useState(
    centsToInput(
      offer?.asksSignature ? offer.depositCents : terms.depositCents,
    ),
  );

  const save = useSaveOffer(venueId);
  const send = useSendOffer();
  const busy = save.isPending || send.isPending;
  const day = useOfferDate(venueId, date, saved?.id);

  const n = Math.max(0, Math.floor(Number(guests)) || 0);
  const spaces = choices(
    'SPACE',
    pricing.spaces.map((s) => ({
      id: s.id,
      name: s.name,
      unitCents: s.priceCents ?? 0,
      perGuest: false,
    })),
    lines,
  );
  const menus = choices(
    'MENU',
    pricing.menus.map((m) => ({
      id: m.id,
      name: m.name,
      unitCents: m.priceCents,
      perGuest: true,
      minGuests: m.minGuests,
    })),
    lines,
  );
  const extras = choices(
    'EXTRA',
    pricing.extras.map((e) => ({
      id: e.id,
      name: e.name,
      unitCents: e.priceCents,
      perGuest: e.perGuest,
    })),
    lines,
  );
  const menu = menus.find((m) => m.id === menuId) ?? null;
  const priceCents = parseEuros(price) ?? 0;
  const handName = main?.name ?? 'Celebración de la boda';
  const chosen: Choice[] = byHand
    ? price.trim()
      ? [{ id: 'a-mano', name: handName, unitCents: priceCents, perGuest }]
      : []
    : [
        ...spaces.filter((s) => spaceIds.includes(s.id)),
        ...(menu ? [menu] : []),
        ...extras.filter((e) => extraIds.includes(e.id)),
      ];
  const freeRows = free.filter((f) => f.name.trim() || f.amount.trim());
  const summary = [
    ...chosen.map((c) => ({
      key: c.id,
      name: c.perGuest
        ? `${c.name}, ${n} × ${formatEuros(c.unitCents)}`
        : c.name,
      cents: (c.unitCents ?? 0) * (c.perGuest ? n : 1),
    })),
    ...freeRows.map((f) => ({
      key: `libre-${f.key}`,
      name: f.name.trim() || 'Otro concepto',
      cents: parseEuros(f.amount) ?? 0,
    })),
  ];
  const discountCents = discount.trim() ? parseEuros(discount) : 0;
  const total =
    summary.reduce((t, l) => t + l.cents, 0) - Math.max(0, discountCents ?? 0);

  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  function read(): OfferInput | string {
    if (!who.trim()) return 'Escribe los nombres de la pareja.';
    if (!n) return 'Escribe cuántos invitados serán.';
    const hand = byHand ? parseEuros(price) : null;
    if (byHand && !hand) return 'Escribe el precio solo con números.';
    if (!validUntil) return 'Elige hasta cuándo es válido.';
    if (discountCents === null || discountCents < 0)
      return 'Escribe el descuento solo con números.';
    const freeLines = freeRows.map((f) => ({
      name: f.name.trim(),
      amountCents: parseEuros(f.amount) ?? -1,
    }));
    if (freeLines.some((f) => !f.name || f.amountCents < 0))
      return 'A lo que has añadido le falta el nombre o el importe.';
    const depositCents = sign && deposit.trim() ? parseEuros(deposit) : null;
    if (sign && deposit.trim() && !depositCents)
      return 'Escribe la señal solo con números.';
    return {
      coupleNames: who.trim(),
      date: date || null,
      guests: n,
      spaceIds: byHand ? [] : spaceIds,
      menuId: byHand ? null : menuId,
      extraIds: byHand ? [] : extraIds,
      freeLines: hand
        ? [
            {
              name: handName,
              amountCents: hand,
              perGuest,
              detail: includes.trim() || null,
            },
            ...freeLines,
          ]
        : freeLines,
      discountCents,
      validUntil,
      asksSignature: sign,
      holdsDate: hold,
      depositCents,
    };
  }

  /** Guarda y, si se pide, envía. Devuelve el presupuesto o `null` si falla. */
  async function store(andSend: boolean): Promise<Offer | null> {
    const input = read();
    if (typeof input === 'string') {
      setError(input);
      return null;
    }
    setError('');
    try {
      let next = await save.mutateAsync({ saved, input });
      setSaved(next);
      if (andSend && next.state === 'DRAFT') {
        next = await send.mutateAsync(next);
        setSaved(next);
      }
      return next;
    } catch (e) {
      setError(getApiErrorMessage(e, 'No se pudo guardar.'));
      return null;
    }
  }

  const go = (o: Offer, sent: boolean) =>
    void navigate(`/presupuestos/${o.id}/editar`, {
      replace: true,
      state: { sent },
    });

  async function onSend() {
    const o = await store(true);
    if (o) go(o, true);
  }

  async function onPreview() {
    // Se abre antes de guardar: después, el navegador lo bloquearía.
    const page = window.open('', '_blank');
    const o = await store(false);
    if (!o) return page?.close();
    if (page) page.location.href = previewUrl(o);
  }

  const draft = !saved || saved.state === 'DRAFT';
  const low =
    !byHand && menu?.minGuests && n < menu.minGuests ? menu.minGuests : null;

  return (
    <>
      <PageTitle
        title={offer ? offer.coupleNames : 'Nuevo presupuesto'}
        crumbs={[
          { label: 'Presupuestos', to: `/presupuestos?finca=${venueId}` },
          ...(offer
            ? [
                { label: offer.coupleNames, to: `/presupuestos/${offer.id}` },
                { label: 'Cambiar' },
              ]
            : [{ label: 'Nuevo' }]),
        ]}
      />
      <div
        onChange={() => setError('')}
        className="flex flex-wrap items-start gap-6"
      >
        <fieldset
          disabled={sharing || busy}
          className="flex min-w-0 flex-[3_1_320px] flex-col gap-4"
        >
          <Panel>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-4">
              <Field label="Pareja">
                <Input
                  value={who}
                  maxLength={160}
                  placeholder="Berta y Gael"
                  onChange={(e) => setWho(e.target.value)}
                  className={fieldClass}
                />
              </Field>
              <Field label="Fecha">
                <Input
                  type="date"
                  min={inDays(0)}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={fieldClass}
                />
                <DayStatus date={date} status={day.data} />
              </Field>
              <Field label="Invitados">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={5000}
                  value={guests}
                  placeholder="120"
                  onChange={(e) => setGuests(e.target.value)}
                  className={fieldClass}
                />
              </Field>
            </div>
          </Panel>

          <Options
            label="Cómo ponéis el precio"
            value={byHand}
            options={[
              { value: false, text: 'Con vuestra tarifa' },
              { value: true, text: 'Precio a mano' },
            ]}
            onChange={setByHand}
          />

          {byHand ? (
            <Panel title="Precio">
              <div className="flex flex-wrap items-end gap-4">
                <div className="min-w-0 flex-[1_1_150px]">
                  <Field label="Cuánto cuesta (€)">
                    <Input
                      inputMode="decimal"
                      value={price}
                      placeholder={perGuest ? '145' : '18.500'}
                      onChange={(e) => setPrice(e.target.value)}
                      className={fieldClass}
                    />
                  </Field>
                </div>
                <div>
                  {' '}
                  <Options
                    label="El precio es"
                    value={perGuest}
                    options={[
                      { value: false, text: 'En total' },
                      { value: true, text: 'Por invitado' },
                    ]}
                    onChange={setPerGuest}
                  />
                </div>
              </div>
              <Field
                label="Qué incluye"
                hint="Opcional. Sale en el presupuesto."
              >
                <Textarea
                  value={includes}
                  maxLength={4000}
                  rows={4}
                  placeholder="La finca, el cóctel, la cena y tres horas de barra"
                  onChange={(e) => setIncludes(e.target.value)}
                  className="bg-card rounded-[10px] text-base md:text-[15px]"
                />
              </Field>
            </Panel>
          ) : (
            <>
              <Panel title="Espacios">
                {spaces.length ? (
                  <Chips label="Espacios">
                    {spaces.map((s) => (
                      <Chip
                        key={s.id}
                        on={spaceIds.includes(s.id)}
                        name={s.name}
                        price={
                          s.unitCents ? formatEuros(s.unitCents) : 'Incluido'
                        }
                        onClick={() => setSpaceIds((l) => toggle(l, s.id))}
                      />
                    ))}
                  </Chips>
                ) : (
                  <Missing to={`/fincas/${venueId}?tab=espacios`}>
                    Añade los espacios de la finca
                  </Missing>
                )}
              </Panel>

              <Panel title="Menú">
                <Chips label="Menú">
                  {menus.map((m) => (
                    <Chip
                      key={m.id}
                      on={menuId === m.id}
                      disabled={m.unitCents === null}
                      name={m.name}
                      price={
                        m.unitCents === null
                          ? 'Sin precio en la carta'
                          : `${formatEuros(m.unitCents)} por persona`
                      }
                      onClick={() => setMenuId(m.id)}
                    />
                  ))}
                  <Chip
                    on={menuId === null}
                    name="Sin menú"
                    price="Traen su catering"
                    onClick={() => setMenuId(null)}
                  />
                </Chips>
                {low && (
                  <p
                    role="status"
                    className="text-warning text-[15px] font-bold"
                  >
                    {menu?.name} es para {low} invitados o más.
                  </p>
                )}
              </Panel>
            </>
          )}

          <Panel title={byHand ? 'Algo más aparte' : 'Extras'}>
            {!byHand && extras.length > 0 && (
              <Chips label="Extras">
                {extras.map((e) => (
                  <Chip
                    key={e.id}
                    on={extraIds.includes(e.id)}
                    name={e.name}
                    price={`${formatEuros(e.unitCents)}${e.perGuest ? ' por persona' : ''}`}
                    onClick={() => setExtraIds((l) => toggle(l, e.id))}
                  />
                ))}
              </Chips>
            )}
            {free.map((f, i) => {
              const set = (v: Partial<FreeLine>) =>
                setFree((l) =>
                  l.map((x) => (x.key === f.key ? { ...x, ...v } : x)),
                );
              return (
                <div key={f.key} className="flex flex-wrap items-end gap-3">
                  <div className="min-w-0 flex-[3_1_200px]">
                    <Field label="Concepto">
                      <Input
                        value={f.name}
                        maxLength={120}
                        onChange={(e) => set({ name: e.target.value })}
                        className={fieldClass}
                      />
                    </Field>
                  </div>
                  <div className="min-w-0 flex-[1_1_110px]">
                    <Field label="Importe (€)">
                      <Input
                        inputMode="decimal"
                        value={f.amount}
                        onChange={(e) => set({ amount: e.target.value })}
                        className={fieldClass}
                      />
                    </Field>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-11"
                    aria-label={`Quitar ${f.name || `concepto ${i + 1}`}`}
                    onClick={() =>
                      setFree((l) => l.filter((x) => x.key !== f.key))
                    }
                  >
                    Quitar
                  </Button>
                </div>
              );
            })}
            {free.length < (byHand ? 19 : 20) && (
              <button
                type="button"
                className="text-primary min-h-11 self-start text-[15px] font-bold"
                onClick={() =>
                  setFree((l) => [
                    ...l,
                    { key: (l.at(-1)?.key ?? -1) + 1, name: '', amount: '' },
                  ])
                }
              >
                Añadir otro concepto
              </button>
            )}
          </Panel>
        </fieldset>

        <aside
          aria-label="Resumen"
          className="bg-card flex min-w-0 flex-[1_1_330px] flex-col gap-3 rounded-[18px] border p-6"
        >
          {sharing && saved ? (
            <>
              <div role="status">
                <h2 className="text-2xl leading-tight font-extrabold tracking-[-0.02em]">
                  Presupuesto de {saved.coupleNames}
                </h2>
                <p className="text-body mt-1.5">
                  {formatEuros(saved.totalCents)} ·{' '}
                  {saved.asksSignature ? 'Con firma' : 'Sin firma'}
                </p>
              </div>
              <ShareOffer offer={saved} />
              <div className="flex flex-wrap justify-between gap-x-4">
                <button
                  type="button"
                  className="text-primary min-h-11 text-[15px] font-bold"
                  onClick={() => setSharing(false)}
                >
                  Seguir editando
                </button>
                <Link
                  to={`/presupuestos/${saved.id}`}
                  className="text-primary inline-flex min-h-11 items-center text-[15px] font-bold"
                >
                  Ver la ficha
                </Link>
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="text-muted-foreground text-[15px] font-bold">
                  Total, IVA incluido
                </div>
                <div
                  role="status"
                  className="text-[44px] leading-tight font-extrabold tracking-[-0.03em]"
                >
                  {formatEuros(total)}
                </div>
                {n > 0 && (
                  <div className="text-muted-foreground text-[15px]">
                    {formatEuros(Math.round(total / n))} por invitado
                  </div>
                )}
              </div>
              <div>
                {summary.map((l) => (
                  <SummaryLine key={l.key} name={l.name} cents={l.cents} />
                ))}
                {Boolean(discountCents) && (
                  <SummaryLine name="Descuento" cents={-discountCents!} />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Descuento (€)">
                  <Input
                    inputMode="decimal"
                    value={discount}
                    placeholder="0"
                    onChange={(e) => setDiscount(e.target.value)}
                    className={fieldClass}
                  />
                </Field>
                <Field label="Válido hasta">
                  <Input
                    type="date"
                    min={inDays(0)}
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className={cn(fieldClass, 'px-2.5')}
                  />
                </Field>
              </div>
              <div className="mt-1 flex flex-col border-t pt-1.5">
                <Switch
                  on={sign}
                  title="Pedir firma"
                  text={
                    sign
                      ? 'Al firmar, la fecha queda reservada'
                      : 'Sin firma, no compromete a nadie'
                  }
                  onChange={setSign}
                />
                {sign && pricing.needs.length > 0 && (
                  <p className="bg-warning-soft text-warning mb-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold">
                    {needsText(pricing.needs)}{' '}
                    <Link
                      className="underline"
                      to={
                        pricing.needs.includes('VENUE_IDENTITY')
                          ? `/fincas/${venueId}`
                          : `/presupuestos/precios?finca=${venueId}`
                      }
                    >
                      Completar
                    </Link>
                  </p>
                )}
                <Switch
                  on={hold}
                  title="Guardar la fecha"
                  text="Nadie más la reserva mientras sea válido"
                  onChange={setHold}
                />
                {sign && (
                  <div className="mt-1.5">
                    <Field label="Señal para reservar (€)" hint="Opcional">
                      <Input
                        inputMode="decimal"
                        value={deposit}
                        onChange={(e) => setDeposit(e.target.value)}
                        className={fieldClass}
                      />
                    </Field>
                  </div>
                )}
              </div>
              {error && (
                <p
                  role="alert"
                  className="text-destructive text-sm font-semibold"
                >
                  {error}
                </p>
              )}
              {!draft && (
                <p className="text-muted-foreground text-sm">
                  La pareja ya tiene el enlace: verá los cambios en cuanto
                  guardes.
                </p>
              )}
              <div className="flex flex-col gap-2.5">
                <Button
                  className={wide}
                  disabled={busy}
                  onClick={() => void onSend()}
                >
                  {busy
                    ? 'Guardando…'
                    : draft
                      ? 'Enviar'
                      : 'Guardar y reenviar'}
                </Button>
                {draft && (
                  <>
                    <Button
                      variant="outline"
                      className={wide}
                      disabled={busy}
                      onClick={() => void onPreview()}
                    >
                      Ver como la pareja
                    </Button>
                    <Button
                      variant="ghost"
                      className={wide}
                      disabled={busy}
                      onClick={() =>
                        void store(false).then(
                          (o) => o && navigate(`/presupuestos/${o.id}`),
                        )
                      }
                    >
                      Guardar borrador
                    </Button>
                  </>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </>
  );
}

const DAY = {
  FREE: { text: 'Libre', className: 'text-success' },
  BOOKED: { text: 'Ya hay una boda', className: 'text-warning' },
  HELD: { text: 'Guardada para otra pareja', className: 'text-warning' },
  BLOCKED: { text: 'Cerrada en el calendario', className: 'text-warning' },
};

function DayStatus({
  date,
  status,
}: {
  date: string;
  status: keyof typeof DAY | undefined;
}) {
  const s = date ? (status ? DAY[status] : null) : null;
  return (
    <span
      role="status"
      className={cn(
        'min-h-5 text-[13px] font-bold',
        s?.className ?? 'text-muted-foreground',
      )}
    >
      {s?.text ?? (date ? '' : 'Sin fecha')}
    </span>
  );
}

function Missing({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-primary text-[15px] font-bold underline">
      {children}
    </Link>
  );
}

/** Dos maneras de hacer lo mismo, una al lado de la otra. */
function Options({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: boolean;
  options: { value: boolean; text: string }[];
  onChange: (v: boolean) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="bg-card flex self-start rounded-xl border p-1"
    >
      {options.map((o) => (
        <button
          key={o.text}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'min-h-11 rounded-lg px-4 text-[15px] font-bold',
            value === o.value ? 'bg-primary-soft text-primary' : 'text-body',
          )}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}

function Chips({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2.5">
      {children}
    </div>
  );
}

function Chip({
  on,
  name,
  price,
  disabled,
  onClick,
}: {
  on: boolean;
  name: string;
  price: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex min-h-[62px] flex-col justify-center gap-0.5 rounded-xl border-2 px-4 py-2 text-left text-[15px]',
        on ? 'border-primary bg-primary-soft' : 'bg-card',
        disabled && 'text-muted-foreground cursor-not-allowed',
      )}
    >
      <span className="font-extrabold">{name}</span>
      <span>{price}</span>
    </button>
  );
}

function SummaryLine({ name, cents }: { name: string; cents: number }) {
  return (
    <div className="flex justify-between gap-3.5 border-t py-2.5 text-[15px]">
      <span className="min-w-0 break-words">{name}</span>
      <span className="font-bold whitespace-nowrap">{formatEuros(cents)}</span>
    </div>
  );
}

export function Switch({
  on,
  title,
  text,
  onChange,
}: {
  on: boolean;
  title: string;
  text: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex min-h-12 w-full items-center justify-between gap-3.5 py-2.5 text-left"
    >
      <span>
        <span className="block text-base font-extrabold">{title}</span>
        <span className="text-muted-foreground block text-sm">{text}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'flex h-7 w-12 flex-none rounded-full p-[3px]',
          on ? 'bg-primary justify-end' : 'justify-start bg-[#8A8079]',
        )}
      >
        <span className="size-[22px] rounded-full bg-white" />
      </span>
    </button>
  );
}
