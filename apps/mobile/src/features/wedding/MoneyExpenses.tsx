import { useState } from 'react';
import { IonButton } from '@ionic/react';
import { EmptyState } from '@/components/ux';
import { AgentLinks } from './AgentLinks';
import ExpenseModal from './ExpenseModal';
import { itemNote } from './money';
import type { MoneyTabProps } from './MoneyPage';
import { Muted, Pill, RowLink } from './ui';

/** Cada gasto con cuántas opciones tiene. */
export function MoneyExpenses({ wedding, money, reload }: MoneyTabProps) {
  const [adding, setAdding] = useState(false);
  const { items } = money.budget;
  return (
    <>
      {items.length ? (
        <div className="bodas-card bodas-money-rows">
          {items.map((i) => (
            <RowLink key={i.id} to={`/tabs/pagos/gasto/${i.id}`}>
              <span>
                <strong>{i.name}</strong>
                <Muted>{itemNote(i)}</Muted>
              </span>
              {i.votingOpen && i.canVote && !i.myVoteQuoteId && (
                <Pill tone="plum">Os toca decidir</Pill>
              )}
            </RowLink>
          ))}
        </div>
      ) : (
        <EmptyState
          title="Empezad por los gastos"
          description="Finca, música, flores… En cada uno podéis guardar varias opciones con su precio y combinarlas después."
        />
      )}
      <IonButton expand="block" onClick={() => setAdding(true)}>
        Añadir un gasto
      </IonButton>
      <AgentLinks placement="budget" to="/tabs/pagos/presupuesto/agente" />
      <Muted>
        Cada finca ve solo el presupuesto que os mandó y lo que le contestáis.
      </Muted>
      <ExpenseModal
        weddingId={wedding.id}
        item={adding ? 'new' : null}
        onClose={() => setAdding(false)}
        onSaved={() => void reload()}
      />
    </>
  );
}
