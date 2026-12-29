import { useState } from 'react';
import { PageTitle } from '@/features/bodas/components/kit';
import { cn } from '@/lib/utils';
import type { WhatsappConversation } from './api/types';
import {
  useWhatsappAccounts,
  useWhatsappConversations,
  useMarkConversationRead,
} from './hooks/use-whatsapp-queries';
import { useWhatsappRealtime } from './hooks/use-whatsapp-socket';
import { ConversationList } from './components/ConversationList';
import { ChatView } from './components/ChatView';

export function WhatsappPage() {
  const [accountId, setAccountId] = useState<string>('');
  const [selected, setSelected] = useState<WhatsappConversation | null>(null);

  const accounts = useWhatsappAccounts();
  const conversations = useWhatsappConversations(accountId || undefined);
  const markRead = useMarkConversationRead();

  // Refresco en vivo por WebSocket mientras la pantalla está montada.
  useWhatsappRealtime();

  const onSelect = (conversation: WhatsappConversation) => {
    setSelected(conversation);
    if (conversation.unreadCount > 0) markRead.mutate(conversation.id);
  };

  return (
    <>
      <PageTitle
        title="WhatsApp"
        subtitle="Las conversaciones con quien escribe al número de Unaly."
        actions={
          <select
            aria-label="Cuenta de WhatsApp"
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              setSelected(null);
            }}
            className="bg-card h-11 rounded-[10px] border px-3.5 text-[15px]"
          >
            <option value="">Todas las cuentas</option>
            {(accounts.data ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        }
      />

      {/* En el móvil, o la lista o el chat. */}
      <div className="bg-card grid h-[70vh] min-h-[420px] overflow-hidden rounded-[18px] border md:grid-cols-[320px_minmax(0,1fr)]">
        <aside
          className={cn(
            'min-h-0 overflow-y-auto md:border-r',
            selected && 'hidden md:block',
          )}
        >
          <ConversationList
            conversations={conversations.data ?? []}
            selectedId={selected?.id ?? null}
            loading={conversations.isLoading}
            onSelect={onSelect}
          />
        </aside>
        <section
          className={cn(
            'min-h-0 overflow-hidden',
            !selected && 'hidden md:block',
          )}
        >
          <ChatView conversation={selected} onBack={() => setSelected(null)} />
        </section>
      </div>
    </>
  );
}
