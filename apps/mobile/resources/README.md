# Recursos de assets nativos (icono + splash)

Fuentes desde las que `@capacitor/assets` genera los iconos y splash screens de
iOS y Android (y los assets PWA).

| Fichero | Tamaño | Uso |
|---|---|---|
| `icon.png` | 1024×1024 | Icono de la app (todas las densidades). |
| `splash.png` | 2732×2732 | Splash screen (tema claro). |
| `splash-dark.png` | 2732×2732 | Splash screen (tema oscuro). |

El arte es el isotipo de Unaly: una «U» marfil (`#fbf6f1`) que acuna un
anillo dorado (`#e2b66d`) sobre ciruela (`#8c3b55` → `#6e2c42`), el acento de
la herramienta de bodas. Lo dibuja `draw-unaly.cjs` (sharp, SVG → PNG), que
también escribe:

- los iconos de la PWA (`public/icons/`): `apple-touch-icon.png`,
  `icon-192.png`, `icon-512.png` y `maskable-512.png` (marca más pequeña, por
  la zona segura de Android);
- los favicons de backoffice, web y app (`favicon.svg`, `favicon-32.png`,
  `apple-touch-icon.png`);
- el logotipo y el isotipo en `apps/web/public/brand/` (SVG y PNG, en tinta y
  en blanco).

```bash
# desde la raíz del repo (necesita node_modules instalado)
node apps/mobile/resources/draw-unaly.cjs .
```

## Regenerar los assets nativos

Desde `apps/mobile`, con las plataformas ya añadidas (`pnpm cap:add:ios` /
`pnpm cap:add:android`):

```bash
pnpm assets:generate
```

Esto lee estos ficheros y escribe los iconos/splash dentro de `ios/` y
`android/`. Luego `pnpm cap:sync` para propagarlos. Ver `../NATIVE.md`.
