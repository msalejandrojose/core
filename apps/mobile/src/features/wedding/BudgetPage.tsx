import { useState } from 'react';
import { IonButton, IonIcon, useIonAlert } from '@ionic/react';
import { documentTextOutline, heart, heartOutline } from 'ionicons/icons';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { AgentLinks } from './AgentLinks';
import { useBudget, type BudgetItem, type Quote } from './budget';
import { apiMessage, euros } from './format';
import { openStoredFile } from './files';
import { Muted, Pill, Screen, SectionTitle } from './ui';
import { useWeddingId } from './use-my-wedding';

/**
 * Presupuesto para los novios: lo elegido en cada partida y, donde la
 * organización os pide opinión, los presupuestos lado a lado para votar.
 */
export default function BudgetPage() {
  const weddingId = useWeddingId();
  const { data, setData, error, reload, loading } = useBudget(weddingId);
  const [busy, setBusy] = useState(false);
  const [alert] = useIonAlert();

  async function vote(q: Quote, on: boolean, comment?: string) {
    setBusy(true);
    const res = on
      ? await apiClient.PUT('/wedding-quotes/{quoteId}/vote', {
          params: { path: { quoteId: q.id } },
          body: { comment: comment?.trim() || null },
        })
      : await apiClient.DELETE('/wedding-quotes/{quoteId}/vote', {
          params: { path: { quoteId: q.id } },
        });
    setBusy(false);
    if (res.error || !res.data)
      toast.warning(apiMessage(res.error, 'No se pudo guardar el voto'));
    else {
      setData(res.data);
      if (on) toast.success('Voto guardado');
    }
  }

  function askComment(q: Quote) {
    void alert({
      header: `Votar ${q.supplier?.name ?? q.title}`,
      message: '¿Queréis dejar un comentario para la organización? (opcional)',
      inputs: [
        { name: 'comment', type: 'textarea', placeholder: 'Nos gusta porque…' },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Votar',
          handler: (v: { comment?: string }) => void vote(q, true, v.comment),
        },
      ],
    });
  }

  const items = data?.items ?? [];
  const voting = items.filter((i) => i.votingOpen && i.quotes.length > 0);
  const rest = items.filter((i) => !i.votingOpen);

  return (
    <Screen title="Presupuesto" back="/tabs/pagos" onRefresh={reload}>
      {error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : loading || !data ? (
        <SkeletonList rows={5} />
      ) : items.length === 0 ? (
        <>
          <EmptyState
            title="Aún no hay partidas"
            description="La organización irá añadiendo aquí cada partida y sus presupuestos."
          />
          <AgentLinks placement="budget" to="/tabs/pagos/presupuesto/agente" />
        </>
      ) : (
        <>
          <div className="bodas-card" style={{ display: 'grid', gap: 6 }}>
            <Muted>Comprometido</Muted>
            <span className="bodas-big">
              {euros(data.totals.committedCents)}
            </span>
            {data.targetCents != null && (
              <Muted>Vuestro objetivo: {euros(data.targetCents)}</Muted>
            )}
          </div>

          <AgentLinks placement="budget" to="/tabs/pagos/presupuesto/agente" />

          {voting.map((i) => (
            <VotingItem
              key={i.id}
              item={i}
              busy={busy}
              onVote={askComment}
              onUnvote={(q) => void vote(q, false)}
            />
          ))}

          {rest.length > 0 && <SectionTitle>Partidas</SectionTitle>}
          {rest.map((i) => {
            const chosen = i.quotes.find((q) => q.id === i.acceptedQuoteId);
            return (
              <div
                key={i.id}
                className="bodas-card"
                style={{ display: 'flex', gap: 12, alignItems: 'center' }}
              >
                <div style={{ flex: 1, display: 'grid', gap: 2 }}>
                  <strong>{i.name}</strong>
                  <Muted>
                    {chosen
                      ? (chosen.supplier?.name ?? chosen.title)
                      : 'Sin decidir'}
                  </Muted>
                </div>
                <div style={{ textAlign: 'right', display: 'grid', gap: 2 }}>
                  <strong>
                    {euros(i.acceptedAmountCents ?? i.estimatedCents)}
                  </strong>
                  <Muted>
                    {i.acceptedAmountCents != null
                      ? `Pagado ${euros(i.paidCents)}`
                      : 'Previsto'}
                  </Muted>
                </div>
              </div>
            );
          })}
        </>
      )}
    </Screen>
  );
}

function VotingItem({
  item,
  busy,
  onVote,
  onUnvote,
}: {
  item: BudgetItem;
  busy: boolean;
  onVote: (q: Quote) => void;
  onUnvote: (q: Quote) => void;
}) {
  const cheapest = Math.min(...item.quotes.map((q) => q.amountCents));
  return (
    <section style={{ display: 'grid', gap: 10 }}>
      <SectionTitle action={<Pill tone="plum">Os toca decidir</Pill>}>
        {item.name}
      </SectionTitle>
      <div
        style={{
          display: 'flex',
          gap: 12,
          overflowX: 'auto',
          paddingBottom: 4,
          scrollSnapType: 'x mandatory',
        }}
      >
        {item.quotes
          .filter((q) => q.status !== 'REJECTED')
          .map((q) => {
            const mine = item.myVoteQuoteId === q.id;
            return (
              <article
                key={q.id}
                className="bodas-card"
                style={{
                  minWidth: 240,
                  maxWidth: 280,
                  scrollSnapAlign: 'start',
                  display: 'grid',
                  gap: 8,
                  alignContent: 'start',
                  borderColor: mine ? 'var(--ion-color-primary)' : undefined,
                  borderWidth: mine ? 2 : undefined,
                }}
              >
                <div>
                  <strong style={{ fontSize: 'var(--fs-md)' }}>
                    {q.supplier?.name ?? q.title}
                  </strong>
                  {q.supplier && (
                    <div>
                      <Muted>{q.title}</Muted>
                    </div>
                  )}
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  <span
                    style={{
                      fontSize: 'var(--fs-xl)',
                      fontWeight: 800,
                      letterSpacing: '-0.02em',
                    }}
                  >
                    {euros(q.amountCents)}
                  </span>
                  <Muted>{q.includesVat ? 'IVA incl.' : '+ IVA'}</Muted>
                  {q.amountCents === cheapest && item.quotes.length > 1 && (
                    <Pill tone="green">Más barato</Pill>
                  )}
                </div>
                {q.highlights.length > 0 && (
                  <dl
                    style={{
                      margin: 0,
                      display: 'grid',
                      gridTemplateColumns: 'auto 1fr',
                      gap: '2px 10px',
                      fontSize: 'var(--fs-sm)',
                    }}
                  >
                    {q.highlights.map((h, k) => (
                      <div key={k} style={{ display: 'contents' }}>
                        <dt style={{ color: 'var(--core-muted)' }}>
                          {h.label}
                        </dt>
                        <dd style={{ margin: 0, fontWeight: 600 }}>
                          {h.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                {q.votes.length > 0 && (
                  <div
                    style={{
                      fontSize: 'var(--fs-xs)',
                      color: 'var(--ion-color-primary)',
                      fontWeight: 600,
                    }}
                  >
                    {q.votes.map((v) => (
                      <div key={v.userId}>
                        ♥ {v.name}
                        {v.comment && (
                          <span
                            style={{
                              color: 'var(--core-muted)',
                              fontWeight: 400,
                            }}
                          >
                            : “{v.comment}”
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {item.canVote && (
                    <IonButton
                      size="small"
                      fill={mine ? 'solid' : 'outline'}
                      disabled={busy}
                      onClick={() => (mine ? onUnvote(q) : onVote(q))}
                    >
                      <IonIcon
                        slot="start"
                        icon={mine ? heart : heartOutline}
                      />
                      {mine ? 'Vuestro voto' : 'Votar'}
                    </IonButton>
                  )}
                  {q.file && (
                    <IonButton
                      size="small"
                      fill="clear"
                      onClick={() => void openStoredFile(q.file!.id)}
                    >
                      <IonIcon slot="start" icon={documentTextOutline} />
                      PDF
                    </IonButton>
                  )}
                </div>
              </article>
            );
          })}
      </div>
    </section>
  );
}
