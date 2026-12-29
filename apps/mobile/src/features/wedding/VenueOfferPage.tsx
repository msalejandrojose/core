import { useState, type ReactNode } from 'react';
import { IonButton, useIonAlert } from '@ionic/react';
import { useParams } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { apiMessage, euros, longDay } from './format';
import {
  answerOffer,
  isAnswerable,
  offerPill,
  useMoney,
  type SavedOffer,
} from './money';
import { Muted, Pill, Screen, SectionTitle } from './ui';
import { useWeddingId } from './use-my-wedding';

const hint = (l: SavedOffer['lines'][number]) =>
  l.perGuest
    ? `${l.quantity} × ${euros(l.unitCents)}`
    : l.kind === 'SPACE'
      ? 'Espacio'
      : '';

/** El presupuesto que mandó una finca, y qué le contestan. */
export default function VenueOfferPage() {
  const { quoteId } = useParams<{ quoteId: string }>();
  const { data, setData, error, reload } = useMoney(useWeddingId());
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);
  const [alert] = useIonAlert();
  const offer = data?.offers.find((o) => o.quoteId === quoteId);
  const answered = offer?.state === 'ACCEPTED' || offer?.state === 'DECLINED';

  async function answer(o: SavedOffer, value: 'ACCEPTED' | 'DECLINED') {
    setBusy(true);
    try {
      const res = await answerOffer(o, value);
      if (res.data) {
        setData(res.data);
        setChanging(false);
        toast.success(
          value === 'ACCEPTED'
            ? `${o.venueName} ya sabe que aceptáis`
            : `${o.venueName} ya sabe que no seguís`,
        );
      } else {
        toast.warning(apiMessage(res.error, 'No se pudo enviar'));
        // Puede que la finca lo haya cambiado mientras tanto.
        await reload();
      }
    } catch {
      toast.warning('Sin conexión: no se ha enviado');
    } finally {
      setBusy(false);
    }
  }

  const askMessage = (o: SavedOffer) =>
    void alert({
      header: `Preguntar a ${o.venueName}`,
      inputs: [
        {
          name: 'text',
          type: 'textarea',
          placeholder: '¿La barra libre se puede alargar una hora?',
          attributes: { maxlength: 2000, 'aria-label': 'Vuestra pregunta' },
        },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Enviar',
          handler: (v: { text: string }) => {
            if (!v.text.trim()) return false;
            void send(o, v.text.trim());
          },
        },
      ],
    });
  async function send(o: SavedOffer, text: string) {
    const { error: err } = await apiClient.POST(
      '/wedding-quotes/{quoteId}/offer-message',
      { params: { path: { quoteId: o.quoteId } }, body: { text } },
    );
    if (err) toast.warning(apiMessage(err, 'No se pudo enviar'));
    else toast.success('Enviado. Os contestará la finca.');
  }

  const shell = (children: ReactNode, footer?: ReactNode) => (
    <Screen
      title={offer?.venueName ?? 'Finca'}
      back="/tabs/pagos"
      onRefresh={reload}
      footer={footer}
    >
      {children}
    </Screen>
  );
  if (!data)
    return shell(
      error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : (
        <SkeletonList rows={6} />
      ),
    );
  if (!offer)
    return shell(
      <EmptyState
        title="Este presupuesto ya no está"
        description="La finca lo ha borrado, o lo quitasteis vosotros."
      />,
    );

  const pill = offerPill(offer);
  const others = data.offers.filter(
    (o) =>
      o.quoteId !== offer.quoteId &&
      o.venueName !== offer.venueName &&
      isAnswerable(o),
  );
  const signs = offer.asksSignature && isAnswerable(offer);
  return shell(
    <>
      <div className="bodas-money-total">
        <Pill tone={pill.tone}>{pill.label}</Pill>
        <span className="bodas-big">{euros(offer.totalCents)}</span>
        <Muted>
          IVA incluido
          {offer.guests > 0 &&
            ` · ${euros(Math.round(offer.totalCents / offer.guests))} por invitado`}
        </Muted>
        <Muted>
          {offer.date ? `Para el ${longDay(offer.date)}` : 'Fecha por decidir'}{' '}
          · {offer.guests} invitados
        </Muted>
      </div>
      <div className="bodas-card bodas-money-rows">
        {offer.lines.map((l, i) => (
          <div key={i}>
            <span>
              <strong>{l.name}</strong>
              {hint(l) && <Muted>{hint(l)}</Muted>}
              {l.detail && <Muted>{l.detail}</Muted>}
            </span>
            <strong>{l.totalCents ? euros(l.totalCents) : 'Incluido'}</strong>
          </div>
        ))}
        {offer.discountCents > 0 && (
          <div>
            <span>Descuento</span>
            <strong>{euros(-offer.discountCents)}</strong>
          </div>
        )}
      </div>
      <Muted>
        Válido hasta el {longDay(offer.validUntil)}.
        {offer.depositCents
          ? ` La señal es de ${euros(offer.depositCents)}.`
          : ''}
      </Muted>
      <div className="bodas-actions">
        <IonButton
          size="small"
          fill="clear"
          href={offer.url}
          target="_blank"
          rel="noreferrer"
        >
          Ver condiciones y PDF
        </IonButton>
        {offer.venuePhone && (
          <IonButton
            size="small"
            fill="clear"
            href={`tel:${offer.venuePhone.replace(/[^\d+]/g, '')}`}
          >
            Llamar al {offer.venuePhone}
          </IonButton>
        )}
      </div>
      {(offer.state === 'ACCEPTED' || offer.state === 'SIGNED') &&
        others.length > 0 && (
          <>
            <SectionTitle>¿Se lo decís a las demás?</SectionTitle>
            <Muted>No saben que habéis elegido otra.</Muted>
            <div className="bodas-card bodas-money-rows">
              {others.map((o) => (
                <div key={o.quoteId}>
                  <span>
                    <strong>{o.venueName}</strong>
                    <Muted>{euros(o.totalCents)}</Muted>
                  </span>
                  {o.state === 'DECLINED' ? (
                    <Pill tone="green">Avisada</Pill>
                  ) : (
                    <IonButton
                      size="small"
                      fill="outline"
                      disabled={busy}
                      aria-label={`Decir que no a ${o.venueName}`}
                      onClick={() => void answer(o, 'DECLINED')}
                    >
                      Decir que no
                    </IonButton>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
    </>,
    isAnswerable(offer) ? (
      <div className="bodas-money-foot">
        {answered && !changing && !(signs && offer.state === 'ACCEPTED') ? (
          <>
            <strong role="status">
              {offer.state === 'ACCEPTED'
                ? 'Aceptado. La finca ya lo sabe.'
                : 'Le hemos dicho a la finca que no seguís.'}
            </strong>
            <IonButton
              expand="block"
              fill="outline"
              onClick={() => setChanging(true)}
            >
              Cambiar la respuesta
            </IonButton>
          </>
        ) : (
          <>
            {signs ? (
              <IonButton
                expand="block"
                href={offer.url}
                target="_blank"
                rel="noreferrer"
              >
                Firmar y reservar
              </IonButton>
            ) : (
              offer.state !== 'ACCEPTED' && (
                <IonButton
                  expand="block"
                  disabled={busy}
                  onClick={() => void answer(offer, 'ACCEPTED')}
                >
                  Aceptar este presupuesto
                </IonButton>
              )
            )}
            <div className="bodas-gift-buttons">
              {offer.state !== 'DECLINED' && (
                <IonButton
                  fill="outline"
                  disabled={busy}
                  onClick={() => void answer(offer, 'DECLINED')}
                >
                  No nos encaja
                </IonButton>
              )}
              <IonButton fill="outline" onClick={() => askMessage(offer)}>
                Preguntar
              </IonButton>
            </div>
            <Muted>
              {signs
                ? 'Esta finca pide que lo firméis para reservar la fecha.'
                : 'Aceptar no es firmar. La finca os dirá cómo reservar la fecha.'}
            </Muted>
          </>
        )}
      </div>
    ) : undefined,
  );
}
