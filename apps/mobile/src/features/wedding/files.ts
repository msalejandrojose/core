import { apiClient } from '@/api/client';
import { API_BASE_URL } from '@/api/config';
import { toast } from '@/lib/toast';

/**
 * Abre una URL de visualización relativa a la API (`/files/view?token=…`). La
 * ventana se abre antes de pedir la URL para que el navegador no la bloquee.
 */
async function openViewUrl(get: () => Promise<{ data?: unknown }>) {
  const win = window.open('', '_blank');
  const res = await get();
  const url = (res.data as { url?: string } | undefined)?.url;
  if (!url) {
    win?.close();
    toast.warning('No se pudo abrir el archivo');
    return;
  }
  const full = url.startsWith('http') ? url : `${API_BASE_URL}${url}`;
  if (win) win.location.href = full;
  else window.location.href = full;
}

/** PDF de un presupuesto o adjunto de un mensaje. */
export function openStoredFile(fileId: string) {
  return openViewUrl(() =>
    apiClient.GET('/files/{id}/view-url', { params: { path: { id: fileId } } }),
  );
}

/** Documento de la boda. */
export function openDocument(docId: string) {
  return openViewUrl(() =>
    apiClient.GET('/wedding-documents/{docId}/view-url', {
      params: { path: { docId } },
    }),
  );
}

/** El PDF o la foto de una opción del presupuesto. */
export function openQuoteFile(quoteId: string) {
  return openViewUrl(() =>
    apiClient.GET('/wedding-quotes/{quoteId}/file-url', {
      params: { path: { quoteId } },
    }),
  );
}

/** El presupuesto subido que aún no se ha guardado. */
export function openReadingFile(readingId: string) {
  return openViewUrl(() =>
    apiClient.GET('/wedding-quote-readings/{readingId}/file-url', {
      params: { path: { readingId } },
    }),
  );
}
