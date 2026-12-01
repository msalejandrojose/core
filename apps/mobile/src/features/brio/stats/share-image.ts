import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export type ShareResult = 'shared' | 'saved' | 'cancelled';

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

const isCancel = (e: unknown) => /cancel|abort|dismiss/i.test(e instanceof Error ? `${e.name} ${e.message}` : String(e));

/** Baja la imagen como archivo (último recurso, sin menú de compartir). */
function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Abre el menú de compartir del sistema con la imagen (ahí sale Instagram:
 * historias, publicación o mensaje). En la app nativa lo hace el plugin de
 * compartir; si no está (un build viejo), la API web; y si tampoco, se baja el
 * archivo para subirlo a mano.
 */
export async function shareImage(blob: Blob, opts: { filename: string; title: string; text?: string }): Promise<ShareResult> {
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Share') && Capacitor.isPluginAvailable('Filesystem')) {
    try {
      const { uri } = await Filesystem.writeFile({ path: opts.filename, data: await blobToBase64(blob), directory: Directory.Cache });
      await Share.share({ title: opts.title, text: opts.text, files: [uri], dialogTitle: opts.title });
      return 'shared';
    } catch (e) {
      if (isCancel(e)) return 'cancelled';
      // Sigue con las otras vías.
    }
  }
  const file = new File([blob], opts.filename, { type: blob.type || 'image/png' });
  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: opts.title, text: opts.text });
      return 'shared';
    } catch (e) {
      if (isCancel(e)) return 'cancelled';
    }
  }
  download(blob, opts.filename);
  return 'saved';
}
