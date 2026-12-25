// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

/**
 * `/boda/<nombre>` es siempre la misma página. Publicada lo hace
 * `public/_redirects`; en local, esto.
 * @type {import('vite').Plugin}
 */
const weddingSites = {
  name: 'web-de-cada-boda',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url?.startsWith('/boda/')) req.url = '/web-boda/';
      next();
    });
  },
};

export default defineConfig({
  output: 'static',
  site: process.env.PUBLIC_SITE_URL || 'https://aj.es',
  integrations: [
    react(),
    // Las páginas de cada boda van por enlace privado: fuera del sitemap.
    sitemap({
      filter: (page) => !/\/(rsvp|proveedor|album|web-boda)/.test(page),
    }),
  ],
  vite: {
    plugins: [tailwindcss(), weddingSites],
  },
  // i18n preparado: es (default) + en. Activar routing cuando haya contenido real.
  // i18n: {
  //   defaultLocale: 'es',
  //   locales: ['es', 'en'],
  //   routing: { prefixDefaultLocale: false },
  // },
});
