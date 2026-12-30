import { Copy, ExternalLink, MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { EmptyState, Panel } from '../components/kit';
import { formatDateTime, parseDay } from '../format';
import { WeddingShell } from '../guests/WeddingShell';
import {
  useDjLink,
  useMusic,
  useRemindMusic,
  type Music,
  type MusicMoment,
  type MusicSong,
} from './api';

const row =
  'dark:border-border flex items-center border-t border-[#F1EEEA] first:border-t-0';

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
const longDay = (day: string) =>
  parseDay(day)
    .toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    .replace(',', '');

/** Lo que va a sonar, visto por la organización: lo eligen los novios. */
export function MusicPage() {
  return (
    <WeddingShell section="Música">
      {(w) => <Content weddingId={w.id} title={w.title} />}
    </WeddingShell>
  );
}

function Content({ weddingId, title }: { weddingId: string; title: string }) {
  const { data, isError, refetch } = useMusic(weddingId);
  if (isError && !data)
    return (
      <Panel>
        <EmptyState title="No se ha podido abrir la música">
          <Button variant="outline" onClick={() => void refetch()}>
            Reintentar
          </Button>
        </EmptyState>
      </Panel>
    );
  if (!data) return <Skeleton className="h-96 w-full rounded-[18px]" />;
  const n = data.songs.length;
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <section className="flex min-w-0 flex-1 flex-col gap-3">
        <div>
          <h2 className="m-0 text-lg font-extrabold tracking-[-0.02em]">
            {n
              ? `${n} ${n === 1 ? 'canción' : 'canciones'} para el DJ`
              : 'Canciones para el DJ'}
          </h2>
          <p className="text-muted-foreground m-0 text-[15px]">
            Las piden los invitados y los novios deciden cuáles pasan.{' '}
            {asking(data)}
          </p>
          {data.waiting > 0 && (
            <p className="mt-1 mb-0 text-[15px] font-bold">
              {data.waiting === 1
                ? 'Los novios tienen 1 canción por mirar.'
                : `Los novios tienen ${data.waiting} canciones por mirar.`}
            </p>
          )}
        </div>
        {n ? (
          <Songs songs={data.songs} />
        ) : (
          <Panel>
            <EmptyState title="Todavía no hay ninguna">
              Los invitados las piden al confirmar que vienen o en la web de la
              boda, y los novios las repasan en su app antes de pasarlas al DJ.
            </EmptyState>
          </Panel>
        )}
      </section>
      <aside className="flex w-full flex-col gap-4 lg:w-[380px]">
        <Dj weddingId={weddingId} title={title} data={data} />
        <Moments weddingId={weddingId} data={data} />
        {data.banned.length > 0 && (
          <Panel title="Que no suene">
            <p className="m-0 break-words">{data.banned.join(', ')}</p>
          </Panel>
        )}
      </aside>
    </div>
  );
}

function asking({ state, until }: Music): string {
  if (state === 'OFF') return 'Los novios no dejan que los invitados pidan.';
  if (state === 'PARTY') return 'Hoy se puede pedir durante la fiesta.';
  if (state === 'CLOSED') return 'Ya no se puede pedir.';
  return until ? `Se puede pedir hasta el ${longDay(until)}.` : '';
}

function Songs({ songs }: { songs: MusicSong[] }) {
  return (
    <ul className="bg-card m-0 list-none rounded-[18px] border px-5 py-0">
      {songs.map((s) => (
        <li key={s.id} className={cn(row, 'gap-4 py-3')}>
          <div className="min-w-0 flex-1 break-words">
            <div className="font-extrabold">{s.title}</div>
            <div className="text-muted-foreground text-sm">
              {[s.artist, s.by && `de ${s.by}`].filter(Boolean).join(', ')}
            </div>
          </div>
          {s.mustPlay && (
            <span className="text-primary flex-none text-sm font-extrabold">
              Que no falte
            </span>
          )}
          <span className="w-8 flex-none text-right font-extrabold tabular-nums">
            <span className="sr-only">La quieren </span>
            {s.votes}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ── El DJ ────────────────────────────────────────────────────────────────

/** `600 11 22 33` → `34600112233`; vacío si no parece un móvil. */
function whatsapp(phone: string | null): string {
  const digits = (phone ?? '').replace(/[^\d+]/g, '');
  if (/^[67]\d{8}$/.test(digits)) return `34${digits}`;
  return /^(\+|00)\d{8,}$/.test(digits) ? digits.replace(/^(\+|00)/, '') : '';
}

function Dj({
  weddingId,
  title,
  data,
}: {
  weddingId: string;
  title: string;
  data: Music;
}) {
  const link = useDjLink(weddingId);
  const { dj, canShare } = data;
  if (!dj)
    return (
      <Panel title="Quién lleva la música">
        <p className="text-body m-0 text-[15px] leading-relaxed">
          Aún no hay nadie. En el{' '}
          <Link
            to={`/bodas/${weddingId}/cronograma`}
            className="text-primary underline"
          >
            cronograma
          </Link>
          , asigna la fiesta a un proveedor de la categoría Música y le llegará
          la lista.
        </p>
      </Panel>
    );

  // Se abre por la música y, si no tenía enlace, se crea ahora.
  const listUrl = async () =>
    `${dj.url ?? (await link.mutateAsync(dj.supplierId))}&musica`;
  const send = async () => {
    // Antes de esperar: después, el navegador bloquearía la ventana.
    const tab = window.open('', '_blank');
    try {
      const text = `Hola, ${dj.name}. Aquí tienes la música para la boda de ${title}: las canciones que piden, los momentos y lo que no debe sonar. Se actualiza sola: ${await listUrl()}`;
      const url = `https://wa.me/${whatsapp(dj.phone)}?text=${encodeURIComponent(text)}`;
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else window.location.href = url;
    } catch {
      tab?.close();
    }
  };
  const copy = async () => {
    let url: string;
    try {
      url = await listUrl();
    } catch {
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Enlace copiado');
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  };
  return (
    <Panel title="Quién lleva la música">
      <div>
        <div className="text-lg font-extrabold break-words">
          {dj.name},{' '}
          {dj.to
            ? `de ${time(dj.from)} a ${time(dj.to)}`
            : `a las ${time(dj.from)}`}
        </div>
        <p role="status" className="text-body m-0 text-[15px]">
          {!dj.hasLink
            ? 'Aún no tiene el enlace con la lista.'
            : dj.openedAt
              ? `La abrió el ${formatDateTime(dj.openedAt)}.`
              : 'Tiene el enlace. Todavía no lo ha abierto.'}
        </p>
      </div>
      {canShare && (
        <div className="flex flex-wrap gap-2">
          <Button
            className="h-11"
            disabled={link.isPending}
            onClick={() => void send()}
          >
            <MessageCircle /> Enviar por WhatsApp
          </Button>
          <Button
            variant="outline"
            className="h-11"
            disabled={link.isPending}
            onClick={() => void copy()}
          >
            <Copy /> Copiar enlace
          </Button>
          {dj.url && (
            <Button asChild variant="ghost" className="h-11">
              <a href={`${dj.url}&ver`} target="_blank" rel="noreferrer">
                <ExternalLink /> Ver lo que ve el DJ
              </a>
            </Button>
          )}
        </div>
      )}
    </Panel>
  );
}

// ── Los momentos ─────────────────────────────────────────────────────────

function Moments({ weddingId, data }: { weddingId: string; data: Music }) {
  const remind = useRemindMusic(weddingId);
  const { moments, reminded } = data;
  const missing = data.waiting > 0 || moments.some((m) => !m.song);
  if (!moments.length && !missing) return null;
  return (
    <Panel title={moments.length ? 'Momentos' : 'Lo que falta'}>
      {moments.length > 0 && (
        <ul className="m-0 list-none p-0">
          {moments.map((m) => (
            <MomentRow key={m.key} m={m} />
          ))}
        </ul>
      )}
      {missing && data.canRemind && (
        <Button
          variant="outline"
          className="h-11 self-start"
          disabled={reminded || remind.isPending}
          onClick={() => remind.mutate()}
        >
          {reminded ? 'Recordado a los novios' : 'Recordar a los novios'}
        </Button>
      )}
    </Panel>
  );
}

const MomentRow = ({ m }: { m: MusicMoment }) => (
  <li className={cn(row, 'gap-3 py-2.5')}>
    <span className="w-12 flex-none text-[15px] font-extrabold tabular-nums">
      {m.at && time(m.at)}
    </span>
    <div className="min-w-0 flex-1 break-words">
      <div className="text-muted-foreground text-sm">{m.name}</div>
      <div
        className={cn(
          'font-extrabold',
          !m.song && 'text-[#8A520F] dark:text-amber-300',
        )}
      >
        {m.song ?? 'Sin elegir'}
      </div>
      {m.tip && <div className="text-sm">{m.tip}</div>}
    </div>
  </li>
);
