import { Paperclip, Plus, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useWeddings } from '../api';
import { useCatererWeddings } from '../caterer/api';
import { selectClass } from '../catering/dialogs';
import { Avatar, EmptyState, fieldClass, Pill } from '../components/kit';
import { openMessageFile, uploadFile } from '../finance/api';
import { formatDateTime, formatDay, initials, personName } from '../format';
import type { SharedOutletContext } from '../layout/BodasLayout';
import { Field } from '../pages/NewWeddingPage';
import {
  ROLE_LABEL,
  useCreateThread,
  usePostMessage,
  useThread,
  useThreads,
  type Message,
  type Thread,
} from './api';

const ROLE_TONE = {
  PLANNER: 'plum',
  VENUE: 'blue',
  COUPLE: 'green',
  CATERER: 'amber',
} as const;

function threadTitle(t: Thread) {
  return t.subject || t.wedding?.title || t.venue?.name || 'Conversación';
}

function parties(t: Thread) {
  return [
    'Organización',
    t.includesVenue ? (t.venue?.name ?? 'Finca') : null,
    t.includesCouple ? 'Novios' : null,
    t.caterer?.name,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Bandeja de mensajes: lista de conversaciones y la conversación abierta.
 * Con `weddingId` solo las de esa boda (pestaña de la boda).
 */
export function MessagesView({ weddingId }: { weddingId?: string }) {
  const [params, setParams] = useSearchParams();
  const selected = params.get('t');
  const { data = [], isLoading } = useThreads({ weddingId });
  // `?nueva=` abre una conversación nueva, con la boda si viene su id.
  const fresh = params.get('nueva');
  const [creating, setCreating] = useState(fresh !== null);
  const { view } = useOutletContext<SharedOutletContext>();
  const select = (id: string) => setParams({ t: id }, { replace: true });

  return (
    <div className="bg-card grid min-h-[560px] overflow-hidden rounded-[18px] border md:grid-cols-[320px_1fr]">
      <aside
        className={cn('flex flex-col border-r', selected && 'hidden md:flex')}
      >
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <span className="flex-1 font-bold">Conversaciones</span>
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> Nueva
          </Button>
        </div>
        {isLoading ? (
          <Skeleton className="m-4 h-40" />
        ) : data.length === 0 ? (
          <EmptyState title="Sin conversaciones">
            {view === 'PLANNER'
              ? 'Abre una para hablar con la finca o los novios.'
              : 'Abre una para hablar con la organización.'}
          </EmptyState>
        ) : (
          <ul className="flex-1 overflow-y-auto">
            {data.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => select(t.id)}
                  className={cn(
                    'hover:bg-secondary/60 flex w-full flex-col gap-0.5 border-b px-4 py-3 text-left',
                    selected === t.id && 'bg-secondary',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        'flex-1 truncate',
                        t.unread ? 'font-extrabold' : 'font-semibold',
                      )}
                    >
                      {threadTitle(t)}
                    </span>
                    {t.unread > 0 && (
                      <span className="bg-primary rounded-full px-1.5 text-xs font-bold text-white">
                        {t.unread}
                      </span>
                    )}
                  </span>
                  <span className="text-muted-foreground truncate text-xs">
                    {t.subject && t.wedding ? `${t.wedding.title} · ` : ''}
                    {parties(t)}
                  </span>
                  {t.lastMessage && (
                    <span className="text-body truncate text-sm">
                      {t.lastMessage.author
                        ? `${t.lastMessage.author.firstName ?? personName(t.lastMessage.author)}: `
                        : ''}
                      {t.lastMessage.body}
                    </span>
                  )}
                  <span className="text-muted-foreground text-xs">
                    {formatDateTime(t.lastMessageAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
      <section
        className={cn('flex min-w-0 flex-col', !selected && 'hidden md:flex')}
      >
        {selected ? (
          <Conversation
            key={selected}
            threadId={selected}
            onBack={() => setParams({}, { replace: true })}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState title="Elige una conversación" />
          </div>
        )}
      </section>
      {creating && (
        <NewThreadDialog
          weddingId={weddingId}
          initialWeddingId={fresh && fresh !== '1' ? fresh : undefined}
          onClose={() => {
            setCreating(false);
            if (fresh !== null) setParams({}, { replace: true });
          }}
          onCreated={(id) => {
            setCreating(false);
            select(id);
          }}
        />
      )}
    </div>
  );
}

function Conversation({
  threadId,
  onBack,
}: {
  threadId: string;
  onBack: () => void;
}) {
  const { ctx } = useOutletContext<SharedOutletContext>();
  const { data, isLoading, isError } = useThread(threadId);
  const post = usePostMessage(threadId);
  const [body, setBody] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const count = data?.messages.length ?? 0;

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [count]);

  if (isLoading) return <Skeleton className="m-6 h-64" />;
  if (isError || !data)
    return <EmptyState title="No encontramos esta conversación" />;
  const t = data.thread;

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    let fileId: string | null = null;
    if (file) {
      setUploading(true);
      try {
        fileId = await uploadFile(file);
      } finally {
        setUploading(false);
      }
    }
    post.mutate(
      { body: body.trim(), fileId },
      {
        onSuccess() {
          setBody('');
          setFile(null);
        },
      },
    );
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b px-5 py-3">
        <Button
          variant="ghost"
          size="sm"
          className="md:hidden"
          onClick={onBack}
        >
          Volver
        </Button>
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold">{threadTitle(t)}</div>
          <div className="text-muted-foreground truncate text-xs">
            {t.wedding &&
              `${t.wedding.title}${t.wedding.date ? ` · ${formatDay(t.wedding.date)}` : ''} · `}
            {parties(t)}
          </div>
        </div>
      </header>
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
        {data.messages.map((m) => (
          <Bubble
            key={m.id}
            m={m}
            threadId={threadId}
            mine={m.author?.id === ctx.user.id}
          />
        ))}
        <div ref={end} />
      </div>
      <form
        onSubmit={(e) => void send(e)}
        className="flex flex-col gap-2 border-t px-5 py-3"
      >
        {file && (
          <span className="text-muted-foreground flex items-center gap-2 text-xs">
            <Paperclip className="size-3.5" /> {file.name}
            <button
              type="button"
              className="underline"
              onClick={() => setFile(null)}
            >
              quitar
            </button>
          </span>
        )}
        <div className="flex items-end gap-2">
          <label
            className="text-muted-foreground hover:text-foreground cursor-pointer p-2"
            aria-label="Adjuntar archivo"
          >
            <Paperclip className="size-5" />
            <input
              type="file"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <Textarea
            rows={2}
            className="min-h-0 flex-1 resize-none"
            placeholder={`Escribe como ${ROLE_LABEL[data.myRole].toLowerCase()}…`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey))
                e.currentTarget.form?.requestSubmit();
            }}
          />
          <Button
            type="submit"
            size="icon"
            aria-label="Enviar"
            disabled={!body.trim() || post.isPending || uploading}
          >
            <Send />
          </Button>
        </div>
      </form>
    </>
  );
}

function Bubble({
  m,
  threadId,
  mine,
}: {
  m: Message;
  threadId: string;
  mine: boolean;
}) {
  const name = m.author ? personName(m.author) : ROLE_LABEL[m.authorRole];
  return (
    <div
      className={cn(
        'flex max-w-[80%] gap-2',
        mine && 'flex-row-reverse self-end',
      )}
    >
      {!mine && <Avatar text={initials(name)} className="size-8 text-xs" />}
      <div className={cn('flex flex-col gap-1', mine && 'items-end')}>
        <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
          {!mine && (
            <span className="text-foreground font-semibold">{name}</span>
          )}
          <Pill tone={ROLE_TONE[m.authorRole]} className="px-1.5 py-0 text-xs">
            {ROLE_LABEL[m.authorRole]}
          </Pill>
          {formatDateTime(m.createdAt)}
        </span>
        <div
          className={cn(
            'rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap',
            mine ? 'bg-primary text-white' : 'bg-secondary',
          )}
        >
          {m.body}
        </div>
        {m.file && (
          <button
            type="button"
            className="text-primary flex items-center gap-1 text-xs font-semibold"
            onClick={() => void openMessageFile(threadId, m.id)}
          >
            <Paperclip className="size-3.5" /> {m.file.originalName}
          </button>
        )}
      </div>
    </div>
  );
}

function NewThreadDialog({
  weddingId,
  initialWeddingId,
  onClose,
  onCreated,
}: {
  weddingId?: string;
  initialWeddingId?: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { ctx, view } = useOutletContext<SharedOutletContext>();
  const planner = view === 'PLANNER';
  const caterer = view === 'CATERER';
  const [q, setQ] = useState('');
  const { data: weddings } = useWeddings({ page: 1, q, limit: 20 }, !caterer);
  const { data: catered } = useCatererWeddings(caterer);
  const options = caterer
    ? (catered ?? []).map((w) => w.wedding)
    : (weddings?.data ?? []);
  const create = useCreateThread();
  const [pickError, setPickError] = useState(false);
  const [f, setF] = useState({
    weddingId: weddingId ?? initialWeddingId ?? '',
    subject: '',
    includesVenue: view === 'VENUE',
    includesCouple: false,
    includesCaterer: false,
    body: '',
  });
  const venueOnly = view === 'VENUE' && !f.weddingId;
  // Ha buscado una boda y no la ha elegido: el mensaje saldría sin ella.
  const unpicked = !weddingId && !caterer && !!q.trim() && !f.weddingId;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (unpicked) {
      setPickError(true);
      return;
    }
    create.mutate(
      {
        weddingId: f.weddingId || null,
        venueId: venueOnly ? ctx.venues[0]?.id : null,
        subject: f.subject.trim() || null,
        includesVenue: f.includesVenue,
        includesCouple: f.includesCouple,
        includesCaterer: f.includesCaterer,
        body: f.body.trim(),
      },
      { onSuccess: (d) => onCreated(d.thread.id) },
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Nueva conversación</DialogTitle>
            <DialogDescription>
              {planner
                ? 'La organización está siempre. Elige quién más entra.'
                : 'Hablarás con la organización.'}
            </DialogDescription>
          </DialogHeader>
          {!weddingId && (
            <Field label="Boda">
              {!caterer && (
                <Input
                  className={fieldClass}
                  placeholder="Buscar boda"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              )}
              <select
                required={view !== 'VENUE'}
                className={selectClass}
                value={f.weddingId}
                onChange={(e) => setF({ ...f, weddingId: e.target.value })}
              >
                <option value="">
                  {view === 'VENUE'
                    ? 'Sobre la finca, sin boda'
                    : 'Elige una boda'}
                </option>
                {options.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title}
                    {w.date ? ` · ${formatDay(w.date)}` : ''}
                  </option>
                ))}
              </select>
              {pickError && unpicked && (
                <p role="alert" className="text-destructive text-sm">
                  Elige la boda en la lista, o borra la búsqueda para escribir
                  sin boda.
                </p>
              )}
            </Field>
          )}
          {planner && (
            <div className="flex flex-col gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={f.includesVenue}
                  onChange={(e) =>
                    setF({ ...f, includesVenue: e.target.checked })
                  }
                />
                Incluir a la finca
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={f.includesCouple}
                  onChange={(e) =>
                    setF({ ...f, includesCouple: e.target.checked })
                  }
                />
                Incluir a los novios
              </label>
              {ctx.catererAccounts && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={f.includesCaterer}
                    onChange={(e) =>
                      setF({ ...f, includesCaterer: e.target.checked })
                    }
                  />
                  Incluir al catering
                </label>
              )}
            </div>
          )}
          <Field label="Asunto (opcional)">
            <Input
              className={fieldClass}
              placeholder={caterer ? 'Hora de montaje' : 'Horario del autobús'}
              value={f.subject}
              onChange={(e) => setF({ ...f, subject: e.target.value })}
            />
          </Field>
          <Field label="Mensaje">
            <Textarea
              required
              rows={4}
              value={f.body}
              onChange={(e) => setF({ ...f, body: e.target.value })}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={
                create.isPending ||
                !f.body.trim() ||
                (view !== 'VENUE' && !f.weddingId)
              }
            >
              {create.isPending ? 'Enviando…' : 'Enviar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
