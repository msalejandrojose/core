import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  EmptyState,
  fieldClass,
  PageTitle,
  Panel,
  Pill,
  Row,
} from '../components/kit';
import { centsToInput, parseEuros } from '../finance/api';
import {
  formatDateTime,
  formatDay,
  formatDayLong,
  formatEuros,
  parseDay,
} from '../format';
import { Field } from '../pages/NewWeddingPage';
import {
  eventLabel,
  lineMath,
  LIVE,
  needsText,
  previewUrl,
  STATE,
  useAskSignature,
  useCancelOffer,
  useOffer,
  useOfferDeposit,
  useOfferPdf,
  useOfferPricing,
  useRemoveOffer,
  useTellOrganization,
  type Offer,
} from './api';
import { ShareOffer } from './ShareOffer';

const action = 'h-11 rounded-xl px-4 text-[15px] font-bold';

/** Un presupuesto: qué han dicho, qué lleva y qué falta. */
export function OfferPage() {
  const { id } = useParams<{ id: string }>();
  const { data: o, isLoading } = useOffer(id);

  if (isLoading) return <Skeleton className="h-96 w-full rounded-[18px]" />;
  if (!o)
    return (
      <Panel>
        <EmptyState title="No encontramos este presupuesto">
          Puede que se haya borrado o que no lo lleves tú.
        </EmptyState>
      </Panel>
    );

  const subtotal = o.lines.reduce((t, l) => t + l.totalCents, 0);
  return (
    <>
      <PageTitle
        title={
          <span className="flex flex-wrap items-center gap-3">
            {o.coupleNames}
            <Pill
              tone={STATE[o.state].tone}
              className="text-sm tracking-normal"
            >
              {STATE[o.state].label}
            </Pill>
          </span>
        }
        subtitle={`${formatDayLong(o.date)} · ${o.guests} invitados`}
        crumbs={[
          { label: 'Presupuestos', to: `/presupuestos?finca=${o.venue.id}` },
          { label: o.coupleNames },
        ]}
      />
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[3_1_320px] flex-col gap-4">
          {o.signature && o.state === 'SIGNED' ? (
            <Signed offer={o} />
          ) : (
            <>
              {o.state !== 'CANCELLED' &&
                (o.weddingId || o.canCreateWedding || o.toldAt) && (
                  <Unsigned offer={o} />
                )}
              {o.canManage && !o.weddingId && (
                <Answer key={o.revision} offer={o} />
              )}
            </>
          )}
          <Panel padded={false} className="gap-0 overflow-hidden">
            <table className="w-full text-[15px]">
              <thead className="text-muted-foreground text-left text-[13px]">
                <tr>
                  <th className="px-6 py-3.5 font-bold">Concepto</th>
                  <th className="px-3 py-3.5 font-bold max-sm:hidden">
                    Cálculo
                  </th>
                  <th className="px-6 py-3.5 text-right font-bold">Importe</th>
                </tr>
              </thead>
              <tbody>
                {o.lines.map((l, i) => (
                  <tr key={i} className="border-t">
                    <td className="px-6 py-3 font-bold">
                      {l.name}
                      <span className="text-muted-foreground block text-[13px] font-normal sm:hidden">
                        {lineMath(l)}
                      </span>
                      {l.kind === 'FREE' && l.detail && (
                        <span className="text-body mt-1 block text-sm font-normal break-words whitespace-pre-line">
                          {l.detail}
                        </span>
                      )}
                    </td>
                    <td className="text-body px-3 max-sm:hidden">
                      {lineMath(l)}
                    </td>
                    <td className="px-6 text-right font-bold whitespace-nowrap">
                      {l.totalCents ? formatEuros(l.totalCents) : 'Incluido'}
                    </td>
                  </tr>
                ))}
                {o.discountCents > 0 && (
                  <tr className="border-t">
                    <td className="px-6 py-3 font-bold" colSpan={1}>
                      Descuento
                    </td>
                    <td className="max-sm:hidden" />
                    <td className="px-6 text-right font-bold whitespace-nowrap">
                      {formatEuros(o.totalCents - subtotal)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <div className="bg-background flex flex-wrap items-center justify-between gap-2 border-t px-6 py-4">
              <span>
                <span className="block font-extrabold">
                  Total, IVA incluido
                </span>
                <span className="text-muted-foreground text-sm">
                  {formatEuros(Math.round(o.totalCents / o.guests))} por
                  invitado
                </span>
              </span>
              <span className="text-2xl font-extrabold tracking-[-0.02em]">
                {formatEuros(o.totalCents)}
              </span>
            </div>
          </Panel>
        </div>

        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          {o.canManage && !o.weddingId && LIVE.includes(o.state) && (
            <Panel title="Mandar el enlace">
              <ShareOffer offer={o} />
            </Panel>
          )}
          {o.signature && <Signature offer={o} />}
          <Panel title="Movimientos">
            <ul className="flex flex-col">
              {o.events.map((e, i) => (
                <li
                  key={i}
                  className="flex flex-col gap-1 border-t py-2.5 text-sm first:border-t-0"
                >
                  <span className="flex justify-between gap-4">
                    <span className="font-semibold">{eventLabel(e)}</span>
                    <span className="text-muted-foreground whitespace-nowrap">
                      {formatDateTime(e.at)}
                    </span>
                  </span>
                  {e.kind === 'MESSAGE' && (
                    <span className="text-body break-words whitespace-pre-line">
                      {e.text}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
          {!o.signature && (
            <Panel title="Validez">
              <div>
                <Row label="Caduca">{formatDay(o.validUntil)}</Row>
                <Row label="Fecha guardada">
                  {o.holdsDate && o.state !== 'DRAFT' && o.state !== 'EXPIRED'
                    ? 'Sí'
                    : 'No'}
                </Row>
                <Row label="Firma">
                  {o.asksSignature ? 'Pedida' : 'Sin pedir'}
                </Row>
              </div>
            </Panel>
          )}
          {o.canManage && !o.signature && !o.weddingId && <Remove offer={o} />}
          {o.canManage && o.state === 'SIGNED' && !o.weddingId && (
            <Cancel offer={o} />
          )}
        </aside>
      </div>
    </>
  );
}

const TITLE: Partial<Record<Offer['state'], string>> = {
  DRAFT: 'Aún no lo has enviado',
  SENT: 'Aún no lo han abierto',
  VIEWED: 'Lo han abierto y no han contestado',
  INTERESTED: 'Les interesa',
  ACCEPTED: 'Lo han aceptado',
  DECLINED: 'Han dicho que no siguen',
  EXPIRED: 'Ha caducado',
};

/** Lo último que han dicho y qué se puede hacer. */
function Answer({ offer: o }: { offer: Offer }) {
  const [asking, setAsking] = useState(false);
  const pricing = useOfferPricing(o.venue.id).data;
  const [deposit, setDeposit] = useState<string | null>(null);
  const ask = useAskSignature();
  const tell = useTellOrganization(o.id);
  const message = o.events.find((e) => e.kind === 'MESSAGE');
  const live = LIVE.includes(o.state) && o.state !== 'DECLINED';
  const wanted = o.state === 'INTERESTED' || o.state === 'ACCEPTED';
  const value = deposit ?? centsToInput(pricing?.terms.depositCents);
  const cents = value.trim() ? parseEuros(value) : null;
  const needs = pricing?.needs ?? [];
  const change =
    o.state === 'DRAFT'
      ? 'Seguir con él'
      : o.state === 'EXPIRED'
        ? 'Renovar y reenviar'
        : 'Cambiar y reenviar';

  if (o.state === 'CANCELLED')
    return (
      <Panel title="Anulado">
        <p className="text-body text-[15px]">La fecha quedó libre.</p>
      </Panel>
    );
  return (
    <Panel
      className={cn(wanted && 'border-primary border-2')}
      title={TITLE[o.state]}
    >
      {message && (
        <figure className="m-0">
          <blockquote className="m-0 text-lg leading-snug font-semibold break-words whitespace-pre-line">
            «{message.text}»
          </blockquote>
          <figcaption className="text-muted-foreground mt-1 text-sm">
            {formatDateTime(message.at)}
          </figcaption>
        </figure>
      )}
      {asking ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            ask.mutate({ offer: o, depositCents: cents });
          }}
        >
          {needs.length > 0 && (
            <p className="bg-warning-soft text-warning rounded-xl px-3.5 py-2.5 text-sm font-semibold">
              {needsText(needs)}{' '}
              <Link
                className="underline"
                to={
                  needs.includes('VENUE_IDENTITY')
                    ? `/fincas/${o.venue.id}`
                    : `/presupuestos/precios?finca=${o.venue.id}`
                }
              >
                Completar
              </Link>
            </p>
          )}
          <div className="max-w-[280px]">
            <Field label="Señal para reservar (€)" hint="Opcional">
              <Input
                inputMode="decimal"
                value={value}
                onChange={(e) => setDeposit(e.target.value)}
                className={fieldClass}
              />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button
              type="submit"
              className={action}
              disabled={
                ask.isPending ||
                needs.length > 0 ||
                (value.trim() !== '' && !cents)
              }
            >
              {ask.isPending ? 'Enviando…' : 'Enviar para firmar'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className={action}
              onClick={() => setAsking(false)}
            >
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2.5">
          {live && !o.asksSignature && (
            <Button className={action} onClick={() => setAsking(true)}>
              Pedir firma
            </Button>
          )}
          {wanted &&
            !o.asksSignature &&
            o.date &&
            !o.toldAt &&
            !o.canCreateWedding && (
              <Button
                variant="outline"
                className={action}
                disabled={tell.isPending}
                onClick={() => tell.mutate()}
              >
                Avisar a la organización
              </Button>
            )}
          <Button
            asChild
            variant={live && !o.asksSignature ? 'outline' : 'default'}
            className={action}
          >
            <Link to={`/presupuestos/${o.id}/editar`}>{change}</Link>
          </Button>
          {message && o.contactEmail && (
            <Button asChild variant="outline" className={action}>
              <a
                href={`mailto:${o.contactEmail}?subject=${encodeURIComponent(`Vuestro presupuesto de ${o.venue.name}`)}`}
              >
                Responder
              </a>
            </Button>
          )}
          <Button asChild variant="outline" className={action}>
            <a href={previewUrl(o)} target="_blank" rel="noopener noreferrer">
              Ver como la pareja
            </a>
          </Button>
        </div>
      )}
      {live && o.asksSignature && !asking && (
        <p className="text-body text-[15px]">
          Ya pueden firmarlo desde el enlace
          {o.depositCents
            ? `, con una señal de ${formatEuros(o.depositCents)}`
            : ''}
          .
        </p>
      )}
      {message && !o.contactEmail && (
        <p className="text-muted-foreground text-sm">
          Contéstales por donde les mandaste el presupuesto.
        </p>
      )}
    </Panel>
  );
}

/** Sin firma y ya en manos de la organización, o con la boda creada. */
function Unsigned({ offer: o }: { offer: Offer }) {
  return (
    <Panel title={o.weddingId ? 'La boda está creada' : 'Falta crear la boda'}>
      {!o.weddingId && (
        <p className="text-body text-[15px]">
          Les interesa el presupuesto, pero no lo han firmado.{' '}
          {o.toldAt && !o.canManage
            ? 'La finca os ha avisado para crear la boda.'
            : o.toldAt && 'La organización ya está avisada para crear la boda.'}
        </p>
      )}
      {(o.weddingId || o.canCreateWedding) && (
        <div className="flex flex-wrap gap-2.5">
          <Button asChild className={action}>
            {o.weddingId ? (
              <Link to={`/bodas/${o.weddingId}`}>Abrir la boda</Link>
            ) : (
              <Link to={`/bodas/nueva?presupuesto=${o.id}`}>Crear la boda</Link>
            )}
          </Button>
        </div>
      )}
    </Panel>
  );
}

function Signed({ offer: o }: { offer: Offer }) {
  const deposit = useOfferDeposit(o.id);
  const tell = useTellOrganization(o.id);
  const paid = Boolean(o.depositPaidAt);
  const day = o.date
    ? parseDay(o.date).toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'long',
      })
    : '';
  return (
    <Panel
      className={cn(o.depositCents && !paid && 'border-warning border-2')}
      title={
        !o.depositCents
          ? 'Firmado'
          : paid
            ? `Señal de ${formatEuros(o.depositCents)} recibida`
            : `Falta la señal de ${formatEuros(o.depositCents)}`
      }
    >
      <p className="text-body text-[15px]">
        El {day} ya está reservado.
        {!o.weddingId &&
          o.toldAt &&
          (o.canCreateWedding
            ? ' La finca os ha avisado para crear la boda.'
            : ' La organización ya está avisada para crear la boda.')}
        {!o.weddingId &&
          !o.toldAt &&
          !o.canCreateWedding &&
          ' La boda la crea la organización: avísala cuando quieras.'}
      </p>
      <div className="flex flex-wrap gap-2.5">
        {o.canManage && o.depositCents && (
          <Button
            variant={paid ? 'outline' : 'default'}
            className={action}
            disabled={deposit.isPending}
            onClick={() => deposit.mutate(!paid)}
          >
            {paid ? 'Aún no ha llegado' : 'Marcar como recibida'}
          </Button>
        )}
        {o.weddingId ? (
          <Button asChild variant="outline" className={action}>
            <Link to={`/bodas/${o.weddingId}`}>Abrir la boda</Link>
          </Button>
        ) : o.canCreateWedding ? (
          <Button
            asChild
            variant={o.canManage ? 'outline' : 'default'}
            className={action}
          >
            <Link to={`/bodas/nueva?presupuesto=${o.id}`}>Crear la boda</Link>
          </Button>
        ) : (
          o.canManage &&
          !o.toldAt && (
            <Button
              variant="outline"
              className={action}
              disabled={tell.isPending}
              onClick={() => tell.mutate()}
            >
              Avisar a la organización
            </Button>
          )
        )}
      </div>
    </Panel>
  );
}

function Signature({ offer: o }: { offer: Offer }) {
  const pdf = useOfferPdf(o);
  const s = o.signature!;
  return (
    <Panel title="Firma">
      <div>
        <Row label="Firmante">{s.name}</Row>
        <Row label="DNI">{s.idNumber}</Row>
        <Row label="Correo confirmado">
          <span className="break-all">{s.email}</span>
        </Row>
        <Row label="Fecha y hora">{formatDateTime(s.at)}</Row>
      </div>
      <Button
        variant="outline"
        className={action}
        disabled={pdf.isPending}
        onClick={() => pdf.mutate()}
      >
        {pdf.isPending ? 'Preparando…' : 'Descargar PDF firmado'}
      </Button>
    </Panel>
  );
}

function Remove({ offer: o }: { offer: Offer }) {
  const navigate = useNavigate();
  const remove = useRemoveOffer(o.id);
  return (
    <ConfirmDialog
      title="¿Borrar este presupuesto?"
      description="El enlace de la pareja dejará de funcionar. No se puede deshacer."
      destructiveLabel="Borrar"
      isPending={remove.isPending}
      onConfirm={() =>
        remove.mutate(undefined, {
          onSuccess: () => void navigate(`/presupuestos?finca=${o.venue.id}`),
        })
      }
      trigger={
        <Button variant="ghost" className={`${action} text-destructive`}>
          Borrar presupuesto
        </Button>
      }
    />
  );
}

function Cancel({ offer: o }: { offer: Offer }) {
  const cancel = useCancelOffer(o.id);
  return (
    <ConfirmDialog
      title="¿Anular el presupuesto firmado?"
      description="La fecha queda libre para otra pareja. A ellos no les avisamos: habladlo antes. No se puede deshacer."
      destructiveLabel="Anular"
      isPending={cancel.isPending}
      onConfirm={() => cancel.mutate()}
      trigger={
        <Button variant="ghost" className={`${action} text-destructive`}>
          Anular
        </Button>
      }
    />
  );
}
