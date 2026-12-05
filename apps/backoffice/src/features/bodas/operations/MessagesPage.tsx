import { PageTitle } from '../components/kit';
import { WeddingShell } from '../guests/WeddingShell';
import { MessagesView } from './MessagesView';

/** Bandeja general de mensajes. */
export function MessagesPage() {
  return (
    <>
      <PageTitle
        title="Mensajes"
        subtitle="Conversaciones con fincas y novios"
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
