import { useEffect, useState } from 'react';
import {
  albumApi,
  AlbumError,
  dayText,
  type AlbumPoster as Poster,
} from '../../lib/album';
import {
  Flower,
  Icon,
  Message,
  primary,
  QrImage,
  readToken,
} from './AlbumParts';

// Cartel A5 para las mesas con el QR del álbum. Las medidas van en milímetros:
// en pantalla se ve igual que en el papel.

const PRINT = `
@page { size: A5 portrait; margin: 0 }
@media print {
  body { background: #fff !important }
  .no-print { display: none !important }
  .poster { box-shadow: none !important; margin: 0 !important; zoom: 1 !important }
}
@media screen and (max-width: 600px) { .poster { zoom: .62 } }
`;

export default function AlbumPoster() {
  const [poster, setPoster] = useState<Poster | null>(null);
  const [error, setError] = useState<AlbumError | null>(null);
  const load = () => {
    setError(null);
    albumApi(readToken(), '')
      .poster()
      .then(setPoster)
      .catch((e) =>
        setError(e instanceof AlbumError ? e : new AlbumError(0, String(e))),
      );
  };
  useEffect(load, []);

  if (error)
    return (
      <Message
        title={
          error.status === 404 ? 'Este enlace no vale' : 'No se ha podido abrir'
        }
        onRetry={error.status === 404 ? undefined : load}
      >
        {error.message}
      </Message>
    );
  if (!poster)
    return (
      <p role="status" className="p-10 text-center text-[#6B635E]">
        Preparando el cartel…
      </p>
    );
  return (
    <main className="flex min-h-svh flex-col items-center text-[#1F1B1A]">
      <style>{PRINT}</style>
      <div className="no-print flex w-full max-w-[560px] flex-col gap-3 px-4 pt-6">
        <button
          type="button"
          onClick={() => window.print()}
          className={primary}
        >
          <Icon name="print" /> Imprimir o guardar en PDF
        </button>
        <p className="m-0 text-center text-sm text-[#6B635E]">
          Es tamaño A5. Para dos por hoja, elige «2 páginas por hoja» y dos
          copias al imprimir.
        </p>
      </div>
      <article
        className="poster relative my-6 flex flex-none flex-col items-center overflow-hidden bg-white text-center shadow-lg"
        style={{
          width: '148mm',
          height: '209.5mm',
          padding: '17mm 15mm 12.5mm',
          printColorAdjust: 'exact',
          WebkitPrintColorAdjust: 'exact',
        }}
      >
        <svg
          viewBox="0 0 559 792"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full"
        >
          <Flower x={38} y={46} r={21.1} color="#E9A9BB" />
          <Flower x={98} y={20} r={14.9} color="#C9637F" />
          <Flower x={24} y={112} r={12.4} color="#F6D9E1" />
          <Flower x={520} y={748} r={22.3} color="#E9A9BB" />
          <Flower x={462} y={776} r={14.9} color="#C9637F" />
          <Flower x={538} y={682} r={12.4} color="#F6D9E1" />
        </svg>
        <div className="relative flex w-full flex-1 flex-col items-center">
          <h1 className="m-0 mt-4 text-[52px] leading-[1.04] font-black tracking-[-0.03em] text-[#8C3B55]">
            Tus fotos,
            <br />
            en nuestro álbum
          </h1>
          <p className="m-0 mt-[18px] mb-6 max-w-[400px] text-xl leading-[1.4]">
            Apunta con la cámara del móvil
            {poster.guestsSeeAll
              ? ', sube las que quieras y mira las de los demás.'
              : ' y sube las que quieras.'}
          </p>
          <QrImage
            qr={poster.qr}
            label={`Código QR del álbum de ${poster.coupleNames}`}
            className="size-[260px]"
          />
          <p className="m-0 mt-3 text-[15px] font-bold break-all">
            {poster.url.replace(/^https?:\/\//, '')}
          </p>
          <p className="m-0 mt-auto text-2xl font-black">
            {poster.coupleNames}
          </p>
          {poster.date && (
            <p className="m-0 mt-0.5 text-base text-[#57504B]">
              {dayText(poster.date)}
            </p>
          )}
        </div>
      </article>
    </main>
  );
}
