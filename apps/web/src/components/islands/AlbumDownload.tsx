import { useEffect, useState } from 'react';
import {
  AlbumError,
  fetchDownload,
  word,
  zipUrl,
  type AlbumDownload as Download,
} from '../../lib/album';
import { Icon, Message, readToken, secondary } from './AlbumParts';

// Descargar todas las fotos con el enlace del email. Van en varios ZIP para que
// ninguno sea tan grande que se corte a medias.

export default function AlbumDownload() {
  const [token] = useState(readToken);
  const [data, setData] = useState<Download | null>(null);
  const [error, setError] = useState<AlbumError | null>(null);
  const load = () => {
    setError(null);
    fetchDownload(token)
      .then(setData)
      .catch((e) =>
        setError(e instanceof AlbumError ? e : new AlbumError(0, String(e))),
      );
  };
  useEffect(load, [token]);

  if (error)
    return (
      <Message
        title={error.status ? 'Este enlace no vale' : 'No se ha podido abrir'}
        onRetry={error.retry ? load : undefined}
      >
        {error.status === 403 || error.status === 404
          ? 'Ya no tienes acceso a estas fotos, o el álbum se ha borrado.'
          : error.message}
      </Message>
    );
  if (!data)
    return (
      <p role="status" className="p-10 text-center text-[#6B635E]">
        Buscando las fotos…
      </p>
    );
  if (!data.parts.length)
    return (
      <Message title="No hay fotos">
        En este momento no hay ninguna foto a la vista en el álbum.
      </Message>
    );
  const many = data.parts.length > 1;
  return (
    <main className="mx-auto flex min-h-svh max-w-[560px] flex-col gap-5 px-6 py-10 text-[#1F1B1A]">
      <div>
        <h1 className="m-0 text-[2rem] leading-[1.1] font-black tracking-[-0.02em]">
          Las fotos de {data.title}
        </h1>
        <p className="m-0 mt-2.5 text-base leading-normal text-[#3D3734]">
          {many
            ? `Son ${word(data.photos)}, repartidas en ${data.parts.length} archivos ZIP. Descárgalos de uno en uno, mejor con wifi.`
            : `${data.photos === 1 ? 'Es 1 foto' : `Son ${word(data.photos)}`} en un archivo ZIP. Mejor con wifi.`}
        </p>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {data.parts.map((p) => (
          <li key={p.from}>
            <a
              href={zipUrl(token, p)}
              className={`${secondary} justify-start no-underline`}
            >
              <Icon name="download" />
              {many
                ? `Fotos ${p.start} a ${p.start + p.count - 1}`
                : 'Descargar las fotos'}
            </a>
          </li>
        ))}
      </ul>
      <p className="m-0 text-sm leading-normal text-[#6B635E]">
        No incluye las que habéis ocultado. No reenvíes este enlace: quien lo
        tenga puede descargar las fotos.
      </p>
    </main>
  );
}
