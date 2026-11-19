# Fase 4 — PWA (manifest, service worker, fuentes locales, CSP, .ics)

Objetivo: que Ruta 2027 se pueda **instalar** (manifest + íconos), siga andando **sin conexión**
(service worker), no dependa de Google Fonts (fuentes locales), endurezca el CSP y que **agendar** un
viaje funcione fuera de Claude con un archivo `.ics`.

## Contexto y decisión de arquitectura

Hoy el Worker sirve **solo `index.html`** desde KV (clave `index.html`) y `publicar.yml` sube solo ese
archivo. Para una PWA real hacen falta archivos estáticos con su propia URL (`/sw.js`,
`/manifest.webmanifest`, `/icons/*.png`, `/fonts/*.woff2`): un service worker no se puede declarar como
Blob/data-URI de forma fiable, y el manifest necesita URLs de íconos.

**Decisión:** pasar de "un archivo" a "un puñado de archivos estáticos en KV".

- `worker.js`: `/_publicar/<ruta>` sube cada archivo a su clave KV (mismo token OIDC, misma validación);
  `/_publicar` (sin ruta) sigue subiendo `index.html`. El `fetch` sirve los estáticos por ruta con
  content-type y caché correctos; cualquier otra ruta sigue cayendo en `index.html` (SPA).
- `publicar.yml`: sube `index.html` y después cada estático (`sw.js`, `manifest.webmanifest`, íconos,
  fuentes) con un loop.

Sin cambios en D1. Sin secretos (el token OIDC ya identifica a la CI).

## Hallazgo de find-skills

Se buscó con `npx skills find pwa` (y filtrado `--owner vercel-labs`): **vercel-labs no tiene skill de
PWA** (solo `web-design-guidelines`, 882 K instalaciones). La mejor candidata de PWA es
`alinaqi/maggy@pwa-development` (4.6 K instalaciones, repo 713 ★). No se instala: es una app de un solo
archivo con manifest + service worker sencillos, que se resuelven con prácticas estándar; instalar una
skill no aporta sobre lo que ya se sabe y suma una dependencia global.

## Incrementos (secuenciales, TDD donde aplica)

1. **`.ics`** — función pura `viajeIcs(t)` que arma un `VEVENT` de día completo (resumen, descripción,
   ubicación). Botón «Descargar .ics» en la ficha del viaje, siempre visible (hoy `gcalTripHTML` solo
   existe dentro de Claude). Test `tests/js/ics.test.js` vía `cargar`.
2. **Servir estáticos** — `worker.js` + `publicar.yml` suben y sirven `/sw.js`, `/manifest.webmanifest`,
   `/icons/*`, `/fonts/*`. Test en `worker.test.js`.
3. **Manifest + íconos** — `manifest.webmanifest` (nombre, colores, íconos 192/512/maskable,
   `start_url:"/"`, `display:"standalone"`), `<link rel="manifest">`, `theme-color`, apple-touch-icon.
4. **Service worker** — `sw.js`: cachea el app shell (index.html + manifest + íconos + fuentes), sirve
   offline, `skipWaiting` + `clients.claim`, versión por hash; registro en `index.html`.
5. **Fuentes locales** — Archivo + Atkinson Hyperlegible en woff2 self-hosted, `@font-face` local, se
   sacan los `<link>` de Google Fonts y los `preconnect`.
6. **CSP** — `CABECERAS` suma `object-src 'none'; base-uri 'none'` (seguro y sin romper la app). Una CSP
   completa (`script-src`/`connect-src`/`img-src`/`frame-src`) queda diferida: la app es un `<script>`
   inline y llama a OSRM/Nominatim/Google Maps, y endurecerla exige sacar el script a un archivo y
   probar cada origen.

## Terminado =

Tests en verde (`node --test "tests/js/*.test.js"`), los estáticos publicados por la CI, la app
instalable y con .ics, `docs/continuidad.md` y `docs/mapa.md` al día, y resumen corto al dueño.
