/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';
import { execSync } from 'node:child_process';

// Commit de la web que va dentro de la app: así se ve qué OTA está corriendo.
// En GitHub Actions viene en GITHUB_SHA; en local, de git.
function webBuild(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
}

// Dev server en el puerto que `stack.config.json` reserva para mobile (4400).
export default defineConfig({
  define: {
    __APP_WEB_BUILD__: JSON.stringify(webBuild()),
  },
  build: {
    // No `assets`: en producción la CDN guardó HTML con esos nombres (2026-12-29).
    // Si cambia, cambiar también public/_routes.json.
    assetsDir: 'static',
  },
  plugins: [
    react(),
    // PWA instalable (MOB-15): Workbox precachea el app shell para arranque
    // offline, e inyecta el manifest + el registro del service worker.
    // `autoUpdate` refresca el SW en segundo plano al desplegar una versión nueva.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'Unaly',
        short_name: 'Unaly',
        description: 'Vuestra boda, en un solo sitio',
        lang: 'es',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F7F5F2',
        theme_color: '#F7F5F2',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // El paquete principal puede pasar de 2 MB: sin margen, el build falla al no poder cachearlo.
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // Precache del shell (JS/CSS/HTML/imagenes) para que la app abra sin red.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Son para Cloudflare Pages, que no los sirve: sin excluirlos, el SW no se instalaría.
        globIgnores: ['**/node_modules/**/*', '_worker.js', '_routes.json'],
        navigateFallback: 'index.html',
        // Las llamadas a la API nunca se sirven del SW (datos siempre frescos).
        navigateFallbackDenylist: [/^\/api/],
        cleanupOutdatedCaches: true,
      },
      // En dev deja el SW desactivado por defecto para no cachear en caliente.
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: {
    port: 4400,
    host: true,
  },
  test: {
    // jsdom para poder montar componentes React/Ionic y hooks con DOM.
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'scripts/**/*.test.mjs'],
  },
});
