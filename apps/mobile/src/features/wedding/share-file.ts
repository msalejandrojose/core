import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const base64 = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).split(',')[1]);
    reader.onerror = () => fail(reader.error ?? new Error('lectura'));
    reader.readAsDataURL(blob);
  });

/**
 * Abre el menú del móvil con el archivo. Devuelve `false` si se cierra sin
 * elegir.
 */
export async function shareFile(file: File): Promise<boolean> {
  try {
    if (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('Share') &&
      Capacitor.isPluginAvailable('Filesystem')
    ) {
      const { uri } = await Filesystem.writeFile({
        path: file.name,
        directory: Directory.Cache,
        data: await base64(file),
      });
      await Share.share({ files: [uri] });
    } else await navigator.share({ files: [file] });
    return true;
  } catch (e) {
    const { name, message } = e as Error;
    if (name === 'AbortError' || /cancel/i.test(message ?? '')) return false;
    throw e;
  }
}

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * En el móvil, el menú de compartir: de ahí se imprime, se guarda o se manda.
 * En el ordenador se descarga. Devuelve si se ha descargado.
 */
export async function giveFile(file: File): Promise<'shared' | 'downloaded'> {
  const share =
    Capacitor.isNativePlatform() ||
    (window.matchMedia('(pointer: coarse)').matches &&
      !!navigator.canShare?.({ files: [file] }));
  if (share)
    try {
      await shareFile(file);
      return 'shared';
    } catch (e) {
      // Si ha tardado en llegar, el navegador ya no deja abrir el menú.
      if (Capacitor.isNativePlatform()) throw e;
    }
  downloadFile(file);
  return 'downloaded';
}
