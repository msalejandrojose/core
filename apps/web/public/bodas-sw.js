// Service worker de /proveedor y /rsvp (uno por página, según su ámbito): deja
// abrirla sin cobertura. Red primero y copia guardada si no hay. Las llamadas a
// la API no pasan por aquí (la página guarda ella misma la última respuesta).
const PAGE = new URL(self.registration.scope).pathname.replace(/\/?$/, '/');
const CACHE = `unaly${PAGE.replaceAll('/', '-')}v1`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// La primera visita carga sus archivos antes de que esto exista: la página
// manda la lista para guardarlos.
self.addEventListener('message', (e) => {
  const urls = Array.isArray(e.data) ? e.data : [];
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) =>
        Promise.allSettled(
          [PAGE, ...urls]
            .filter((u) => new URL(u, self.location.origin).origin === self.location.origin)
            .map((u) => c.add(u)),
        ),
      ),
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;
  const key = request.mode === 'navigate' ? PAGE : request;
  e.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok && !res.redirected) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy)));
        }
        return res;
      })
      .catch(
        // ignoreVary: los scripts se piden con otro Origin que al guardarlos.
        async () =>
          (await caches.match(key, { ignoreVary: true })) ?? Response.error(),
      ),
  );
});
