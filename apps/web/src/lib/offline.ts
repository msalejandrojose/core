/**
 * Deja la página guardada para abrirla sin red (solo en la versión publicada).
 * En muchas fincas no hay cobertura.
 */
export function keepOffline(scope: '/proveedor' | '/rsvp') {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .register('/bodas-sw.js', { scope })
    .then(() => navigator.serviceWorker.ready)
    .then((reg) =>
      reg.active?.postMessage(
        performance.getEntriesByType('resource').map((r) => r.name),
      ),
    )
    .catch(() => undefined);
}
