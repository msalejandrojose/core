// Dibuja la identidad de Unaly (isotipo, logotipo, favicons, iconos y
// pantallas de arranque) con sharp (SVG → PNG).
//
// Uso, desde la raíz del repo (sharp sale del node_modules de esa raíz):
//   node apps/mobile/resources/draw-unaly.cjs <raíz-con-node_modules>
// Escribe directamente en las carpetas de las apps (ver README de esta carpeta).
//
// Isotipo: una «U» marfil que acuna un anillo dorado, sobre ciruela.
// Logotipo: «unaly» dibujado a trazo redondo (mismo grosor que la U), sin
// depender de ninguna fuente instalada.
const fs = require('fs');
const path = require('path');

const root = path.resolve(process.argv[2] || '.');
const pnpm = path.join(root, 'node_modules/.pnpm');
const sharpDir = fs.readdirSync(pnpm).filter((d) => d.startsWith('sharp@')).sort().pop();
const sharp = require(path.join(pnpm, sharpDir, 'node_modules/sharp'));
const repo = path.resolve(__dirname, '../../..');

const PLUM = '#8c3b55';
const PLUM_DARK = '#6e2c42';
const IVORY = '#fbf6f1';
const GOLD = '#e2b66d';
const INK = '#2b2522';
const BG = '#f7f5f2';
const BG_DARK = '#1c1b19';

// Marca en una rejilla de 24: la U y el anillo.
const MARK = `<path d="M7 6.5V12.5A5 5 0 0 0 17 12.5V6.5" fill="none" stroke="${IVORY}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="12" cy="11.9" r="1.75" fill="none" stroke="${GOLD}" stroke-width="1.3"/>`;

// Isotipo de `size` px. `glyph`: fracción del lado que ocupa la marca.
// `radius`: esquina redondeada (0 = a sangre, para iOS/Android).
function isoSvg(size, { glyph = 1.0, radius = 0.225 } = {}) {
  const s = (size * glyph) / 24;
  const off = (size - 24 * s) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs><linearGradient id="u" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${PLUM}"/><stop offset="1" stop-color="${PLUM_DARK}"/></linearGradient></defs>
  <rect width="${size}" height="${size}" rx="${size * radius}" fill="url(#u)"/>
  <g transform="translate(${off} ${off}) scale(${s})">${MARK}</g></svg>`;
}

// Favicon vectorial (64×64, esquinas redondeadas).
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <defs><linearGradient id="u" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${PLUM}"/><stop offset="1" stop-color="${PLUM_DARK}"/></linearGradient></defs>
  <rect width="24" height="24" rx="5.4" fill="url(#u)"/>
  <g transform="translate(-2.4 -2.4) scale(1.2)">${MARK}</g>
</svg>
`;

// «unaly» a trazo: línea media de 12.75 a 27.25 (x-height 10–30 con el grosor).
const WORD = [
  'M2.75 12.75V20.5A6.75 6.75 0 0 0 16.25 20.5M16.25 12.75V27.25', // u
  'M24.25 27.25V12.75M24.25 19.5A6.75 6.75 0 0 1 37.75 19.5V27.25', // n
  'M59.75 12.75V27.25', // a (palo)
  'M68 2.75V27.25', // l
  'M76.25 12.75V20.5A6.75 6.75 0 0 0 89.75 20.5M89.75 12.75V30.5A6.75 6.75 0 0 1 83 37.25H80', // y
].join('');
const WORD_A = 'cx="52.5" cy="20" r="7.25"';
const WORD_W = 92.5;

function wordmark(color) {
  return `<g fill="none" stroke="${color}" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="${WORD}"/><circle ${WORD_A}/></g>`;
}

// Logotipo horizontal: isotipo + «unaly». `ink`: color del texto.
function logoSvg(ink) {
  const h = 40;
  const iso = isoSvg(h, { glyph: 1.05 }).replace(/<\/?svg[^>]*>/g, '');
  const w = h + 12 + WORD_W;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 ${w} ${h + 4}" width="${w * 4}" height="${(h + 4) * 4}" role="img" aria-label="Unaly">
  ${iso}
  <g transform="translate(${h + 12} 1)">${wordmark(ink)}</g>
</svg>
`;
}

// Arranque: el isotipo redondeado centrado sobre el fondo de la app.
function splashSvg(size, bg) {
  const mark = 420;
  const x = (size - mark) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
  <rect width="${size}" height="${size}" fill="${bg}"/>
  <g transform="translate(${x} ${x})">${isoSvg(mark).replace(/<\/?svg[^>]*>/g, '')}</g></svg>`;
}

const at = (...p) => path.join(repo, ...p);
const png = (svg, file, width) => {
  let img = sharp(Buffer.from(svg), { density: 300 });
  if (width) img = img.resize({ width });
  return img.png().toFile(file);
};
const write = (file, text) => fs.writeFileSync(file, text);

(async () => {
  const brand = at('apps/web/public/brand');
  fs.mkdirSync(brand, { recursive: true });
  // Vectoriales.
  for (const app of ['backoffice', 'web', 'mobile']) write(at(`apps/${app}/public/favicon.svg`), FAVICON);
  write(path.join(brand, 'unaly-isotipo.svg'), isoSvg(512) + '\n');
  write(path.join(brand, 'unaly-logo.svg'), logoSvg(INK));
  write(path.join(brand, 'unaly-logo-blanco.svg'), logoSvg(IVORY));
  // PNG de la marca (para emails, redes, documentos).
  await png(logoSvg(INK), path.join(brand, 'unaly-logo.png'), 1200);
  await png(logoSvg(IVORY), path.join(brand, 'unaly-logo-blanco.png'), 1200);
  await png(isoSvg(512), path.join(brand, 'unaly-isotipo.png'));
  // Favicons PNG y apple-touch de backoffice y web.
  for (const app of ['backoffice', 'web']) {
    await png(isoSvg(32, { radius: 0.2, glyph: 1.15 }), at(`apps/${app}/public/favicon-32.png`));
    await png(isoSvg(180, { radius: 0 }), at(`apps/${app}/public/apple-touch-icon.png`));
  }
  // App de novios: nativo (resources/) y PWA (public/icons/).
  await png(isoSvg(1024, { radius: 0 }), at('apps/mobile/resources/icon.png'));
  await png(splashSvg(2732, BG), at('apps/mobile/resources/splash.png'));
  await png(splashSvg(2732, BG_DARK), at('apps/mobile/resources/splash-dark.png'));
  await png(isoSvg(180, { radius: 0 }), at('apps/mobile/public/icons/apple-touch-icon.png'));
  await png(isoSvg(192, { radius: 0 }), at('apps/mobile/public/icons/icon-192.png'));
  await png(isoSvg(512, { radius: 0 }), at('apps/mobile/public/icons/icon-512.png'));
  await png(isoSvg(512, { radius: 0, glyph: 0.8 }), at('apps/mobile/public/icons/maskable-512.png')); // zona segura de Android
  console.log('ok');
})();
