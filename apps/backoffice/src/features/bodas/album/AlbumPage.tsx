import { Copy, Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/lib/toast';
import { EmptyState, Panel } from '../components/kit';
import { formatDateTime, formatDay } from '../format';
import { WeddingShell } from '../guests/WeddingShell';
import {
  useAlbum,
  useAlbumDownload,
  useAlbumGuests,
  useAlbumPhotos,
  type Album,
} from './api';

const EVERYONE = 'all';
const apiBase = `${import.meta.env.VITE_API_URL}/v1`;

/** En local la API da direcciones suyas, sin el dominio. */
const photoUrl = (url: string) =>
  url.startsWith('http') ? url : `${apiBase}${url}`;

const count = (n: number, one: string, many: string) =>
  `${n.toLocaleString('es-ES', { useGrouping: true })} ${n === 1 ? one : many}`;

function size(bytes: number): string {
  const mb = bytes / 1_000_000;
  const [n, unit] = mb >= 1000 ? [mb / 1000, 'GB'] : [mb, 'MB'];
  return `${n.toLocaleString('es-ES', { maximumFractionDigits: n < 10 ? 1 : 0 })} ${unit}`;
}

/** El álbum que llenan los invitados, visto por la organización. */
export function AlbumPage() {
  return (
    <WeddingShell section="Álbum">
      {(w) => <AlbumContent weddingId={w.id} />}
    </WeddingShell>
  );
}

function AlbumContent({ weddingId }: { weddingId: string }) {
  const { data, isError } = useAlbum(weddingId);
  const download = useAlbumDownload(weddingId);
  if (isError)
    return (
      <Panel>
        <EmptyState title="No se ha podido abrir el álbum">
          Comprueba la conexión y vuelve a cargar la página.
        </EmptyState>
      </Panel>
    );
  if (!data) return <Skeleton className="h-96 w-full rounded-[18px]" />;
  if (data.purgedAt)
    return (
      <Panel>
        <EmptyState title="El álbum ya se ha borrado">
          Se guardó seis meses y se borró el {formatDay(data.purgedAt)}.
        </EmptyState>
      </Panel>
    );

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <section
        aria-label="Fotos"
        className="flex min-w-0 flex-1 flex-col gap-4"
      >
        {data.canSeePhotos ? (
          <Photos weddingId={weddingId} data={data} />
        ) : (
          <Panel>
            <EmptyState
              title={
                data.photos
                  ? `${count(data.photos, 'foto', 'fotos')} de ${count(data.guests, 'invitado', 'invitados')}`
                  : 'Todavía no hay fotos'
              }
            >
              Las fotos solo las ven los novios. Si quieren que las veas, lo
              activan en su app: Álbum, «QR y ajustes».
            </EmptyState>
          </Panel>
        )}
      </section>
      <aside className="flex w-full flex-col gap-4 lg:w-[360px]">
        <LinkPanel data={data}>
          {data.canSeePhotos && data.photos > 0 && (
            <Button
              variant="outline"
              disabled={download.isPending}
              onClick={() => download.mutate()}
            >
              <Download /> Descargar todo
            </Button>
          )}
        </LinkPanel>
        <Status data={data} />
        <Panel title="Las fotos son de los novios">
          <p className="text-body m-0 text-sm leading-relaxed">
            {data.plannerAccessAt &&
              `Te dieron permiso para verlas el ${formatDay(data.plannerAccessAt)}. `}
            Sin su permiso, aquí solo salen el QR y el estado. La finca y el
            catering no tienen acceso.
          </p>
        </Panel>
      </aside>
    </div>
  );
}

function Photos({ weddingId, data }: { weddingId: string; data: Album }) {
  const [guest, setGuest] = useState(EVERYONE);
  const guests = useAlbumGuests(weddingId, true);
  const photos = useAlbumPhotos(
    weddingId,
    guest === EVERYONE ? '' : guest,
    true,
  );
  const list = photos.data?.pages.flatMap((p) => p.data) ?? [];

  if (!data.photos)
    return (
      <Panel>
        <EmptyState title="Todavía no hay fotos">
          Imprime los carteles para las mesas o pasa el enlace: lo que suban los
          invitados saldrá aquí.
        </EmptyState>
      </Panel>
    );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-extrabold tracking-[-0.02em]">
          {count(data.photos, 'foto', 'fotos')} de{' '}
          {count(data.guests, 'invitado', 'invitados')}
        </h2>
        <Select value={guest} onValueChange={setGuest}>
          <SelectTrigger aria-label="Invitado" className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={EVERYONE}>Todos los invitados</SelectItem>
            {guests.data?.map((g) => (
              <SelectItem key={g.id} value={g.id}>
                {g.name} ({g.photos})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {photos.isError ? (
        <Panel>
          <EmptyState title="No se han podido cargar las fotos">
            <Button variant="outline" onClick={() => void photos.refetch()}>
              Reintentar
            </Button>
          </EmptyState>
        </Panel>
      ) : photos.isLoading ? (
        <Skeleton className="h-96 w-full rounded-[18px]" />
      ) : (
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
          {list.map((p) => (
            <li key={p.id} className="min-w-0">
              <a
                href={photoUrl(p.url)}
                target="_blank"
                rel="noreferrer"
                aria-label={`Abrir la foto de ${p.guest.name}`}
                className="bg-secondary block overflow-hidden rounded-xl"
              >
                <img
                  src={photoUrl(p.thumbUrl)}
                  alt=""
                  loading="lazy"
                  className="block aspect-square w-full object-cover"
                />
              </a>
              <div className="truncate px-0.5 pt-2 text-sm font-bold">
                {p.guest.name}
              </div>
              <div className="text-muted-foreground px-0.5 text-[13px]">
                {formatDateTime(p.at)}
              </div>
            </li>
          ))}
        </ul>
      )}
      {photos.hasNextPage && (
        <Button
          variant="outline"
          className="self-start"
          disabled={photos.isFetchingNextPage}
          onClick={() => void photos.fetchNextPage()}
        >
          Ver más fotos
        </Button>
      )}
    </>
  );
}

function LinkPanel({
  data,
  children,
}: {
  data: Album;
  children: React.ReactNode;
}) {
  const { size: side, path } = data.qr;
  return (
    <Panel title="Enlace del álbum">
      <div className="flex items-center gap-4">
        <svg
          viewBox={`-2 -2 ${side + 4} ${side + 4}`}
          role="img"
          aria-label="Código QR del álbum"
          shapeRendering="crispEdges"
          className="size-28 flex-none rounded-lg"
        >
          <path
            d={`M-2 -2h${side + 4}v${side + 4}h-${side + 4}z`}
            fill="#fff"
          />
          <path d={path} fill="#1f1b1a" />
        </svg>
        <span className="text-body min-w-0 text-sm break-words">
          {data.url.replace(/^https?:\/\//, '')}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <a href={data.posterUrl} target="_blank" rel="noreferrer">
            <Printer /> Imprimir carteles
          </a>
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            navigator.clipboard.writeText(data.url).then(
              () => toast.success('Enlace copiado'),
              () => toast.error('No se pudo copiar el enlace'),
            )
          }
        >
          <Copy /> Copiar enlace
        </Button>
        {children}
      </div>
    </Panel>
  );
}

function Status({ data }: { data: Album }) {
  const rows = [
    [
      'Acepta fotos',
      data.isOpen
        ? data.uploadsUntil
          ? `Hasta el ${formatDay(data.uploadsUntil)}`
          : 'Sí'
        : 'No',
    ],
    ['Publicación', data.reviewFirst ? 'Cuando la aprueban' : 'Al momento'],
    [
      'Pendiente de los novios',
      data.review
        ? `${count(data.review, 'foto', 'fotos')} por revisar`
        : 'Nada',
    ],
    ['Ocultas', String(data.hidden)],
    ['Espacio', size(data.bytes)],
    [
      'Se borra',
      data.deletesAt ? formatDay(data.deletesAt) : 'Seis meses tras la boda',
    ],
  ];
  return (
    <Panel title="Estado">
      <dl className="m-0 text-sm">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex justify-between gap-4 border-t py-2.5"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="m-0 text-right font-bold">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
