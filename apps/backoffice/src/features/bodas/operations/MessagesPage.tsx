import { useOutletContext } from 'react-router-dom';
import { PageTitle } from '../components/kit';
import { WeddingShell } from '../guests/WeddingShell';
import type { SharedOutletContext } from '../layout/BodasLayout';
import { MessagesView } from './MessagesView';

/** Bandeja general de mensajes. */
export function MessagesPage() {
  const { view } = useOutletContext<SharedOutletContext>();
  return (
    <>
      <PageTitle
        title="Mensajes"
        subtitle={
          view === 'PLANNER'
            ? 'Conversaciones con fincas, caterings y novios'
            : 'Conversaciones con la organización'
        }
      />
      <MessagesView />
    </>
  );
}

/** Pestaña de mensajes de una boda. */
export function WeddingMessagesPage() {
  return (
    <WeddingShell section="Mensajes">
      {(w) => <MessagesView weddingId={w.id} />}
    </WeddingShell>
  );
}
