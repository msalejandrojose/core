# Navegador de pruebas

Se maneja desde la terminal con [`@playwright/cli`](https://www.npmjs.com/package/@playwright/cli).
Cada persona usa **su sesión** (`-s=ana`), así no se pisan. En este texto, `pw` es:

```bash
pw() { npx --yes @playwright/cli@0.1.27 "$@"; }   # defínela en cada llamada de Bash
```

```bash
pw -s=ana open --device="iPhone 15" --browser=chrome "$URL"   # móvil
pw -s=laura open --browser=chrome "$URL" && pw -s=laura resize 1440 900   # ordenador
pw -s=ana snapshot            # qué hay en pantalla; cada elemento lleva un ref (e12)
pw -s=ana click e12
pw -s=ana fill e15 "Ana"
pw -s=ana screenshot --filename=/ruta/01-portada.png   # y ábrela con Read
pw -s=ana console             # errores
pw -s=ana close               # al terminar, solo la tuya
```

- Los refs cambian tras cada gesto: usa siempre los de la última respuesta.
- En la web sale abajo la barra de desarrollo de Astro, que tapa botones y no es de la app. Quítala: `pw -s=ana eval "() => document.querySelector('astro-dev-toolbar')?.remove()"`.
- El navegador sale en inglés: las fechas en mm/dd/aaaa no son un fallo de Unaly.
- Letra grande: `pw -s=ana eval "() => { document.documentElement.style.fontSize = '150%' }"`.
- Sin conexión: `pw -s=ana network-state-set offline`.
- Contraste y tamaño: `pw -s=ana eval "(el) => { const c = getComputedStyle(el), r = el.getBoundingClientRect(); return [c.color, c.backgroundColor, c.fontSize, r.width, r.height] }" e12`.
- La sesión del backoffice se pierde al abrir otra pestaña: hay que volver a entrar.

## Direcciones en local

| Pieza | Dirección |
|---|---|
| Backoffice | http://localhost:5274 |
| App de los novios | http://localhost:4500 |
| Web y confirmación | http://localhost:4421 |
| API | http://localhost:3200 |

**Solo en local.** Nunca contra `*.ajly.online`: se crearían bodas y se mandarían mensajes de verdad.
