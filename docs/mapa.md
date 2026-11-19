# Mapa del proyecto — Ruta 2027

App para planificar escapadas y vacaciones 2027. Es un único `index.html` (JS vanilla, sin dependencias)
servido por un Worker de Cloudflare desde KV. Repo privado:
github.com/luismarceloescudero-debug/ruta-2027.

## Estructura

- `index.html` — toda la app (lógica, UI, estilos; las funciones sueltas viven en el `<script>`).
- `sw.js` — service worker (app shell offline).
- `manifest.webmanifest` — PWA instalable.
- `icons/`, `fonts/` — íconos PNG e fuentes woff2 self-hosted.
- `worker/worker.js` — backend: D1, KV, DeepSeek, Tavily, publicación por OIDC, CSP. `worker/schema.sql`.
- `tests/js/*.test.js` — tests con `node --test` (sin dependencias; `cargar.js` extrae funciones de index.html).
- `tests/e2e/` — Playwright (clicks en celular y compu).
- `.github/workflows/` — `tests.yml` (CI), `publicar.yml` (publica al Worker), `apk.yml` (APK).
- `movil/` — app Expo (WebView de la web + pestañas nativas).
- `docs/specs/` — specs por fase. `docs/continuidad.md` — estado, decisiones y pendientes.

## Fases

- **Fase 0** — repo y red de seguridad (`safeUrl`, respaldo, CI). Hecha.
- **Fase 1** — tests de lo crítico (ruta, precios, alertas, evaluar). Hecha.
- **Fase 2** — la app fuera de Claude (Worker, D1, sincronización por código). Hecha.
- **Fase 3** — IA por DeepSeek, búsqueda web, rutas ida/vuelta y pasos a Chile. Hecha.
- **Fase 4** — PWA (manifest, service worker, fuentes locales, CSP, `.ics`). Hecha.
- **Fase 5** — Android como TWA (como La Pichincha); iOS después. Pendiente.
- **Fase 6** — auditoría de seguridad y deploy. Pendiente.

## Publicación

- URL: https://ruta-2027.mescudero.workers.dev
- `publicar.yml` sube `index.html` + estáticos (`sw.js`, `manifest.webmanifest`, `icons/`, `fonts/`) al Worker
  si pasan los tests (OIDC, rama `main`).
- Cambios de la web no necesitan APK nuevo; sí los nativos (dentro de `movil/`).
