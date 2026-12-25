import { useEffect, useRef, useState, type TouchEvent } from 'react';
import {
  AlbumError,
  fileUrl,
  whenText,
  type AlbumApi,
  type AlbumPhoto,
} from '../../lib/album';
import { Icon, primary, secondary, Sheet, useBackCloses } from './AlbumParts';

const dark =
  'flex size-11 flex-none items-center justify-center rounded-full bg-[#3A3432] text-white disabled:opacity-50';

/** Guardar en el móvil: con el menú de compartir si puede, y si no, descarga. */
async function savePhoto(blob: Blob, by: string) {
  const file = new File([blob], `${by}.jpg`, { type: 'image/jpeg' });
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Una foto a pantalla completa. Se pasa con el dedo o con las flechas. */
export function AlbumViewer({
  photo,
  api,
  onMove,
  onClose,
  onGone,
}: {
  photo: AlbumPhoto;
  api: AlbumApi;
  /** `undefined`: no hay más en ese sentido. */
  onMove: { prev?: () => void; next?: () => void };
  onClose: () => void;
  onGone: (id: string, message: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const startX = useRef<number | null>(null);
  useBackCloses(onClose);
  useEffect(() => ref.current?.showModal(), []);
  useEffect(() => {
    setAsking(false);
    setError('');
  }, [photo.id]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      if (e instanceof AlbumError && e.status === 404)
        onGone(photo.id, 'Esa foto ya no está en el álbum.');
      else setError(e instanceof Error ? e.message : 'Algo ha fallado.');
    } finally {
      setBusy(false);
    }
  }

  const touchEnd = (e: TouchEvent) => {
    const from = startX.current;
    startX.current = null;
    if (from === null) return;
    const dx = e.changedTouches[0].clientX - from;
    if (dx > 60) onMove.prev?.();
    if (dx < -60) onMove.next?.();
  };

  return (
    <dialog
      ref={ref}
      aria-label={`Foto de ${photo.by}`}
      onCancel={(e) => {
        // Escape en la hoja de dentro no cierra también la foto.
        if (e.target !== ref.current) return;
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (asking) return;
        if (e.key === 'ArrowLeft') onMove.prev?.();
        if (e.key === 'ArrowRight') onMove.next?.();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-[#1F1B1A] p-0 text-white"
    >
      <div className="flex h-full flex-col">
        <div className="flex flex-none items-center justify-between gap-3 px-4 py-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar foto"
            className={dark}
          >
            <Icon name="close" />
          </button>
          <div className="min-w-0 text-center">
            <div className="truncate text-[15px] font-extrabold">
              {photo.by}
            </div>
            <div className="text-[13px] text-[#CFC7BF]">
              {whenText(photo.at)}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () =>
                savePhoto(await api.file(photo.id), photo.by),
              )
            }
            aria-label="Descargar foto"
            className={dark}
          >
            <Icon name="download" />
          </button>
        </div>
        <div
          className="relative flex min-h-0 flex-1 items-center justify-center"
          onTouchStart={(e) => {
            // Con dos dedos está ampliando, no pasando.
            startX.current =
              e.touches.length === 1 ? e.touches[0].clientX : null;
          }}
          onTouchEnd={touchEnd}
        >
          {/* La miniatura detrás: se ve algo mientras llega la grande. */}
          <img
            key={photo.id}
            src={fileUrl(photo.url)}
            alt={`Foto de ${photo.by}`}
            width={photo.width}
            height={photo.height}
            style={{
              backgroundImage: `url("${fileUrl(photo.thumbUrl)}")`,
              backgroundSize: 'contain',
              backgroundPosition: 'center',
              backgroundRepeat: 'no-repeat',
            }}
            className="h-full w-full object-contain"
          />
          {(['prev', 'next'] as const).map((side) =>
            onMove[side] ? (
              <button
                key={side}
                type="button"
                onClick={onMove[side]}
                aria-label={
                  side === 'prev' ? 'Foto anterior' : 'Foto siguiente'
                }
                className={`${dark} absolute top-1/2 hidden -translate-y-1/2 pointer-fine:flex ${side === 'prev' ? 'left-4' : 'right-4'}`}
              >
                <Icon name={side === 'prev' ? 'back' : 'next'} />
              </button>
            ) : null,
          )}
        </div>
        <div className="flex flex-none flex-col items-center gap-3 px-4 pt-4 pb-6">
          {error && (
            <p
              role="alert"
              className="m-0 text-center text-sm font-bold text-[#F2B8C8]"
            >
              {error}
            </p>
          )}
          {photo.mine && photo.state !== 'PUBLISHED' && (
            <p className="m-0 text-center text-sm text-[#CFC7BF]">
              {photo.state === 'WAITING'
                ? 'La verán los demás cuando los novios la aprueben.'
                : 'Está oculta: los demás no la ven.'}
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => setAsking(true)}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#3A3432] px-4 text-[15px] font-bold text-white"
          >
            {photo.mine ? (
              'Borrar mi foto'
            ) : (
              <>
                <Icon name="flag" size={18} /> Pedir que se quite
              </>
            )}
          </button>
        </div>
      </div>
      {asking && (
        <Sheet
          title={photo.mine ? '¿Borrar tu foto?' : '¿Quitar esta foto?'}
          onClose={() => setAsking(false)}
        >
          <p className="m-0 text-[15px] leading-normal text-[#3D3734]">
            {photo.mine
              ? 'Desaparece del álbum para todos y no se puede recuperar.'
              : 'La ocultamos ahora mismo para todos. Los novios decidirán si se borra. No diremos quién lo ha pedido.'}
          </p>
          {error && (
            <p role="alert" className="m-0 text-sm font-bold text-[#A32A2A]">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await (photo.mine
                  ? api.remove(photo.id)
                  : api.requestRemoval(photo.id));
                onGone(
                  photo.id,
                  photo.mine
                    ? 'Foto borrada.'
                    : 'Foto ocultada. Avisamos a los novios.',
                );
              })
            }
            className={primary}
          >
            {photo.mine ? 'Borrar la foto' : 'Ocultar la foto'}
          </button>
          <button
            type="button"
            onClick={() => setAsking(false)}
            className={secondary}
          >
            Cancelar
          </button>
        </Sheet>
      )}
    </dialog>
  );
}
