// Cloudflare Pages: un fichero compilado que falta da un 404 de verdad.
//
// Sin esto, Pages responde a cualquier ruta desconocida con index.html y un 200
// (es lo que necesitan las rutas de la SPA). Si alguien abre la app segundos
// después de desplegar, la CDN guarda ese HTML con el nombre de un .js o un .css
// y la app se queda en blanco para todos hasta vaciar la caché.
//
// `_routes.json` hace que solo pasen por aquí las carpetas de ficheros
// compilados; el resto lo sirve Pages directamente. En la app nativa no se usa.
export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    const type = response.headers.get('content-type') ?? '';
    if (response.ok && type.includes('text/html')) {
      return new Response('Not found', {
        status: 404,
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    return response;
  },
};
