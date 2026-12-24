import {
  IonButton,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  useIonActionSheet,
} from '@ionic/react';
import { apiClient } from '@/api/client';
import { EmptyState, ErrorState, SkeletonList } from '@/components/ux';
import { toast } from '@/lib/toast';
import { PAYMENT_LABEL, pendingVotes, useBudget, type Payment } from './budget';
import { apiMessage, dueLabel, euros, shortDay } from './format';
import { Muted, Pill, Progress, Screen, SectionTitle } from './ui';
import { useWeddingId } from './use-my-wedding';

/** Pagos de la boda: lo pagado, lo pendiente y lo que vence pronto. */
export default function PaymentsPage() {
  const weddingId = useWeddingId();
  const { data, error, reload, loading } = useBudget(weddingId);
  const [sheet] = useIonActionSheet();
  const votes = pendingVotes(data);

  async function setStatus(p: Payment, status: 'PAID' | 'PENDING') {
    const { error: err } = await apiClient.PATCH(
      '/wedding-payments/{paymentId}',
      {
        params: { path: { paymentId: p.id } },
        body: { status },
      },
    );
    if (err) toast.warning(apiMessage(err, 'No se pudo actualizar el pago'));
    else {
      toast.success(
        status === 'PAID' ? 'Marcado como pagado' : 'Marcado como pendiente',
      );
      void reload();
    }
  }

  function openPayment(p: Payment) {
    if (!data?.canMarkPayments || p.status === 'CANCELLED') return;
    void sheet({
      header: `${p.concept} · ${euros(p.amountCents)}`,
      buttons: [
        p.status === 'PAID'
          ? {
              text: 'Marcar como pendiente',
              handler: () => void setStatus(p, 'PENDING'),
            }
          : {
              text: 'Ya está pagado',
              handler: () => void setStatus(p, 'PAID'),
            },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
  }

  const t = data?.totals;
  const total = t ? t.paidCents + t.pendingCents : 0;
  const payments = [...(data?.payments ?? [])].sort((a, b) =>
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'),
  );
  const next = payments.find(
    (p) => p.status === 'PENDING' || p.status === 'OVERDUE',
  );

  return (
    <Screen title="Pagos" onRefresh={reload}>
      {error ? (
        <ErrorState onRetry={() => void reload()} />
      ) : loading || !data || !t ? (
        <SkeletonList rows={5} />
      ) : (
        <>
          <div className="bodas-card" style={{ display: 'grid', gap: 8 }}>
            <Muted>Pagado</Muted>
            <span className="bodas-big">
              {euros(t.paidCents)} <Muted>de {euros(total)}</Muted>
            </span>
            <Progress value={total ? t.paidCents / total : 0} />
            {t.overdueCents > 0 ? (
              <Pill tone="plum">{euros(t.overdueCents)} vencido</Pill>
            ) : next ? (
              <Muted>
                Próximo: {next.concept}, {euros(next.amountCents)} ·{' '}
                {dueLabel(next.dueDate)}
              </Muted>
            ) : (
              <Muted>Nada pendiente</Muted>
            )}
          </div>

          <IonButton
            expand="block"
            fill="outline"
            routerLink="/tabs/pagos/presupuesto"
          >
            Presupuesto{votes.length ? ` · ${votes.length} por decidir` : ''}
          </IonButton>

          <SectionTitle>Plazos</SectionTitle>
          {payments.length === 0 ? (
            <EmptyState
              title="Sin pagos todavía"
              description="Cuando cerréis proveedores, aquí veréis cada plazo."
            />
          ) : (
            <IonList inset style={{ margin: 0 }}>
              {payments.map((p) => {
                const st = PAYMENT_LABEL[p.status];
                return (
                  <IonItem
                    key={p.id}
                    button={data.canMarkPayments}
                    onClick={() => openPayment(p)}
                  >
                    <IonLabel className="ion-text-wrap">
                      <div style={{ fontWeight: 600 }}>{p.concept}</div>
                      <p>
                        {p.status === 'PAID'
                          ? `Pagado${p.paidAt ? ` el ${shortDay(p.paidAt)}` : ''}`
                          : dueLabel(p.dueDate)}
                        {p.payer ? ` · ${p.payer}` : ''}
                      </p>
                    </IonLabel>
                    <IonNote
                      slot="end"
                      style={{ textAlign: 'right', display: 'grid', gap: 4 }}
                    >
                      <strong
                        style={{
                          color: 'var(--ion-text-color)',
                          fontSize: 'var(--fs-md)',
                        }}
                      >
                        {euros(p.amountCents)}
                      </strong>
                      <Pill tone={st.tone}>{st.label}</Pill>
                    </IonNote>
                  </IonItem>
                );
              })}
            </IonList>
          )}
        </>
      )}
    </Screen>
  );
}
