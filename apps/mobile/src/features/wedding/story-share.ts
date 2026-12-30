import { Capacitor } from '@capacitor/core';
import { downloadFile, shareFile } from './share-file';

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

/**
 * Abre el menú del móvil con la imagen. Va sola, sin texto: con texto,
 * Instagram deja de salir. Devuelve `false` si se cierra sin elegir.
 */
export function shareStory(blob: Blob): Promise<boolean> {
  return shareFile(asFile(blob));
}

export const downloadStory = (blob: Blob) => downloadFile(asFile(blob));
