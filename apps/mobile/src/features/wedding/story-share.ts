import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const NAME = 'historia-boda.jpg';

const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  // El iPad se presenta como un Mac.
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const asFile = (blob: Blob) => new File([blob], NAME, { type: 'image/jpeg' });

/**
 * Si hay menú de compartir por el que llegar a Instagram. En el ordenador
 * no: su web no publica historias.
 */
export function canShareStory(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  return (
    window.matchMedia('(pointer: coarse)').matches &&
    !!navigator.canShare?.({ files: [asFile(new Blob())] })
  );
}

/**
 * En el iPhone y en la app, la imagen se guarda desde el mismo menú: una
 * descarga acabaría en Archivos, o en ninguna parte.
 */
export const canDownloadStory = () => !Capacitor.isNativePlatform() && !isIos();

const base64 = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).split(',')[1]);
    reader.onerror = () => fail(reader.error ?? new Error('lectura'));
    reader.readAsDataURL(blob);
  });

/**
 * Abre el menú del móvil con la imagen. Va sola, sin texto: con texto,
 * Instagram deja de salir. Devuelve `false` si se cierra sin elegir.
 */
export async function shareStory(blob: Blob): Promise<boolean> {
  try {
    if (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('Share') &&
      Capacitor.isPluginAvailable('Filesystem')
    ) {
      const { uri } = await Filesystem.writeFile({
        path: NAME,
        directory: Directory.Cache,
        data: await base64(blob),
      });
      await Share.share({ files: [uri] });
    } else await navigator.share({ files: [asFile(blob)] });
    return true;
  } catch (e) {
    const { name, message } = e as Error;
    if (name === 'AbortError' || /cancel/i.test(message ?? '')) return false;
    throw e;
  }
}

export function downloadStory(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = NAME;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
