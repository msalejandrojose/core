import { useState, type ReactNode } from 'react';
import { IonButton, useIonActionSheet } from '@ionic/react';
import { apiClient } from '@/api/client';
import { toast } from '@/lib/toast';
import { PAYMENT_LABEL, type Payment } from './budget';
import { apiMessage, daysUntil, dueLabel, euros, shortDay } from './format';
import { difference, lineText } from './money';
import type { MoneyTabProps } from './MoneyPage';
import PaymentModal from './PaymentModal';
import { Muted, Pill, RowLink, SectionTitle } from './ui';

/** Lo que cuesta la boda; después de ella, lo que ha costado de verdad. */
export function MoneySummary({
  wedding,
  money,
  reload,
}: MoneyTabProps): ReactNode {
  const { summary: s, budget, versions, current, offers } = money;
  const over = !!wedding.date && daysUntil(wedding.date) < 0;
  const chosen = versions.find((v) => v.id === current.versionId);
  const target = difference(s.costCents, budget.targetCents);
  const lines = current.lines.filter((l) => l.amountCents > 0);
  const top = Math.max(1, ...lines.map((l) => l.amountCents));
  const itemOf = (id: string) => budget.items.find((i) => i.id === id)!;
  // Cerrado: contratado con la organización o contestado a la finca.
  const settled = new Set(
    offers
      .filter((o) => o.state === 'ACCEPTED' || o.state === 'SIGNED')
      .map((o) => o.quoteId),
  );
  const open = current.lines.filter(
    (l) =>
      (l.state === 'OPEN' || l.state === 'PICKED') &&
      !itemOf(l.budgetItemId).acceptedQuoteId &&
      !(l.quoteId && settled.has(l.quoteId)),
  );

  const gifts = (
    <Stat
      label="Os han dado"
      value={euros(s.giftsCents)}
      note={s.giftsCount === 1 ? 'En un regalo' : `En ${s.giftsCount} regalos`}
    />
  );
  return (
    <>
      {over ? (
        <div className="bodas-stats">
          <Stat
            label="La boda ha costado"
            value={euros(s.costCents)}
            note={target?.long}
          />
          <Stat
            label="Por pagar"
            value={euros(s.toPayCents)}
            note={`Pagado ${euros(s.paidCents)}`}
          />
          {gifts}
          <Stat
            label="Descontando regalos"
            value={euros(s.costCents - s.giftsCents)}
            note="Lo que ha costado menos el dinero que os han dado"
          />
        </div>
      ) : (
        <>
          <section className="bodas-card bodas-money-total">
            <Muted>{chosen?.name ?? 'Lo que lleváis hasta ahora'}</Muted>
            <span className="bodas-big">{euros(s.costCents)}</span>
            {target && <Difference text={target.long} over={target.over} />}
            {s.costCents > 0 && (
              <IonButton routerLink="/tabs/pagos/simular">
                ¿Qué pasa si…?
              </IonButton>
            )}
            <IonButton fill="outline" routerLink="/tabs/pagos?ver=versiones">
              {versions.length
                ? 'Cambiar de versión'
                : 'Probar varias versiones'}
            </IonButton>
          </section>
          {(s.paidCents > 0 || s.giftsCount > 0) && (
            <div className="bodas-stats">
              <Stat label="Pagado" value={euros(s.paidCents)} />
              <Stat label="Por pagar" value={euros(s.toPayCents)} />
              {s.giftsCount > 0 && gifts}
            </div>
          )}
        </>
      )}

      <div className="bodas-card bodas-money-rows">
        <RowLink to="/tabs/pagos/acuerdos">
          <span>
            <strong>Acuerdos</strong>
            <Muted>
              Lo hablado con cada proveedor, por escrito y con su sí
            </Muted>
          </span>
        </RowLink>
      </div>

      <div className="bodas-money-cols">
        <div>
          {!over && open.length > 0 && (
            <>
              <SectionTitle>Os queda por cerrar</SectionTitle>
              <div className="bodas-card bodas-money-rows">
                {open.map((l) => (
                  <RowLink
                    key={l.budgetItemId}
                    to={`/tabs/pagos/gasto/${l.budgetItemId}`}
                  >
                    <span>
                      <strong>{itemOf(l.budgetItemId).name}</strong>
                      <Muted>{lineText(l, budget.items)}</Muted>
                    </span>
                    {l.amountCents > 0 && (
                      <strong>{euros(l.amountCents)}</strong>
                    )}
                  </RowLink>
                ))}
              </div>
            </>
          )}
          {lines.length > 0 && (over || s.paidCents > 0) && (
            <>
              <SectionTitle
                action={
                  <span className="bodas-money-legend">
                    <span data-paid>Pagado</span>
                    <span>Por pagar</span>
                  </span>
                }
              >
                {over ? 'En qué se ha ido' : 'En qué se va'}
              </SectionTitle>
              <div className="bodas-card bodas-money-bars">
                {[...lines]
                  .sort((a, b) => b.amountCents - a.amountCents)
                  .map((l) => {
                    const item = itemOf(l.budgetItemId);
                    const left = Math.max(0, l.amountCents - item.paidCents);
                    const paid = l.amountCents - left;
                    return (
                      <div key={item.id}>
                        <span>
                          <strong>{item.name}</strong>
                          <Muted>{lineText(l, budget.items)}</Muted>
                        </span>
                        <span>
                          <strong>{euros(l.amountCents)}</strong>
                          <Muted>
                            {left ? `Faltan ${euros(left)}` : 'Pagado'}
                          </Muted>
                        </span>
                        <span
                          role="img"
                          aria-label={`Pagado ${euros(paid)} de ${euros(l.amountCents)}`}
                          title={`Pagado ${euros(paid)} de ${euros(l.amountCents)}`}
                        >
                          {paid > 0 && (
                            <i
                              data-paid
                              style={{ width: `${(paid / top) * 100}%` }}
                            />
                          )}
                          {left > 0 && (
                            <i style={{ width: `${(left / top) * 100}%` }} />
                          )}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </>
          )}
        </div>
        <div>
          <Payments weddingId={wedding.id} money={money} reload={reload} />
          {s.payers.length > 0 && (
            <>
              <SectionTitle>Quién ha pagado</SectionTitle>
              <div className="bodas-card bodas-money-rows">
                {s.payers.map((p) => (
                  <div key={p.name ?? ''}>
                    <span>{p.name ?? 'Sin apuntar quién'}</span>
                    <strong>{euros(p.amountCents)}</strong>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export function Difference({ text, over }: { text: string; over: boolean }) {
  return (
    <span className="bodas-money-diff" data-over={over || undefined}>
      {text}
    </span>
  );
}

export function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="bodas-card">
      <Muted>{label}</Muted>
      <strong>{value}</strong>
      {note && <Muted>{note}</Muted>}
    </div>
  );
}

/** Los plazos: los de la organización se marcan; los suyos, también se cambian. */
function Payments({
  weddingId,
  money,
  reload,
}: {
  weddingId: string;
  money: MoneyTabProps['money'];
  reload: () => Promise<void>;
}) {
  const { budget } = money;
  const [editing, setEditing] = useState<Payment | 'new' | null>(null);
  const [sheet] = useIonActionSheet();
  const rank = (p: Payment) => (p.status === 'PAID' ? 1 : 0);
  const payments = budget.payments
    .filter((p) => p.status !== 'CANCELLED')
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'),
    );

  async function setStatus(p: Payment, status: 'PAID' | 'PENDING') {
    const { error } = await apiClient.PATCH('/wedding-payments/{paymentId}', {
      params: { path: { paymentId: p.id } },
      body: { status },
    });
    if (error)
      return void toast.warning(
        apiMessage(error, 'No se pudo actualizar el pago'),
      );
    toast.success(
      status === 'PAID' ? 'Marcado como pagado' : 'Marcado como pendiente',
    );
    await reload();
  }

  function open(p: Payment) {
    let change = false;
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
        ...(p.byCouple
          ? [{ text: 'Cambiar o quitar', handler: () => void (change = true) }]
          : []),
        { text: 'Cancelar', role: 'cancel' },
      ],
      onDidDismiss: () => {
        if (change) setEditing(p);
      },
    });
  }

  return (
    <>
      <SectionTitle>Pagos</SectionTitle>
      {payments.length > 0 && (
        <div className="bodas-card bodas-money-rows">
          {payments.map((p) => (
            <button key={p.id} type="button" onClick={() => open(p)}>
              <span>
                <strong>{p.concept}</strong>
                <Muted>
                  {p.status === 'PAID'
                    ? `Pagado${p.paidAt ? ` el ${shortDay(p.paidAt)}` : ''}`
                    : dueLabel(p.dueDate)}
                  {p.payer ? ` · ${p.payer}` : ''}
                </Muted>
              </span>
              <span data-end>
                <strong>{euros(p.amountCents)}</strong>
                <Pill tone={PAYMENT_LABEL[p.status].tone}>
                  {PAYMENT_LABEL[p.status].label}
                </Pill>
              </span>
            </button>
          ))}
        </div>
      )}
      <IonButton
        expand="block"
        fill="outline"
        onClick={() => setEditing('new')}
      >
        Añadir un pago
      </IonButton>
      <PaymentModal
        weddingId={weddingId}
        items={budget.items}
        payment={editing}
        onClose={() => setEditing(null)}
        onSaved={() => void reload()}
      />
    </>
  );
}
