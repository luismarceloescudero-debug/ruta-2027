# Continuidad — Ruta 2027

## Estado al 14/11/2026

**Fase 0 hecha** (repo y red de seguridad):
- `safeUrl()` bloquea links `javascript:`, `data:`, `http:` y otros en reels guardados, lugares importados por IA y
  respaldos (hallazgo A1 de la auditoría).
- Copia de seguridad en la pestaña Cuentas: Exportar / Importar JSON (A3). Importar suma y actualiza, no borra.
- Tests sin dependencias (`node --test`): `safeUrl`, respaldo, cálculos (`nights`, `mesesDe`, `hav`, `aARS`) y
  coherencia de feriados 2027. 11 en verde.
- Probado en Chromium (390 px): sin errores de JS, link malicioso no se renderiza, exportar → borrar → importar
  devuelve los datos.
- CI: `tests.yml` en cada push; `publicar.yml` sube `index.html` al Worker `ruta-2027` de Cloudflare si pasan los tests.
  URL: https://ruta-2027.mescudero-remitos-internos.workers.dev
- El Worker (`worker/worker.js`, KV `ruta-2027-sitio`) acepta publicaciones solo con el token OIDC de GitHub Actions de
  este repo y rama main: no hay secretos. GitHub Pages no sirve (repo privado) y conectar Cloudflare Pages al repo dio
  404 en GitHub. Si cambia `worker/worker.js`, se redespliega por la API de Cloudflare (conector) o con wrangler.
- Repo: github.com/luismarceloescudero-debug/ruta-2027 (privado).

**Fase 1 hecha** (tests de lo crítico, `tests/js/plan.test.js`):
- `ruta` (línea recta x1,25 y paso más corto a Chile), `precioNoche` (ARS, USD, por persona, por semana, habitaciones,
  precios irreales), `alertas` (paso en invierno, finde largo) y `evaluar` con `S` simulado (bases, tope, orden).
- 16 tests en verde, sin dependencias. Corren en GitHub Actions en cada push.

**Fase 2 hecha** (la app fuera de Claude, ver `docs/specs/fase-2.md`):
- `fueraDeClaude()` imita `window.claude.use` con el Worker: datos en D1 por código de sincronización (pestaña Cuentas,
  "Tus dispositivos": crear código / usar código), IA por `/api/ia`.
- Worker con D1 `ruta-2027` (tabla `docs`) y KV `ruta-2027-sitio`. La CI prueba la API en vivo después de publicar.
- La IA fuera de Claude queda apagada hasta cargar el secreto `ANTHROPIC_API_KEY` en el Worker (tiene costo por uso;
  decisión del dueño). Sin él, la app oculta esas funciones.

## Decisiones del dueño

- Backend: Cloudflare (ya tiene cuenta y la usa en La Pichincha).
- Nada depende de la PC: repo en GitHub, CI en GitHub Actions, backend en Cloudflare.
- REA = Reverse Engineer Apps.
- Trabajar sin pedir confirmaciones ni permisos; seguir las reglas de Karpathy.
- Herramientas a reutilizar de La Pichincha: Worker desplegado con `wrangler` desde Actions (secretos
  `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`), app Android como TWA con Bubblewrap, tests con `node --test`.

## Qué sigue

- **Fase 3 (la que sigue):** búsqueda web (`/api/web` con Firecrawl), agendar con `.ics` en vez de Google Calendar, y
  fotos en R2. **Antes de cargar `ANTHROPIC_API_KEY`:** `/api/ia` acepta cualquier código bien formado y cualquiera puede
  inventar uno; hay que limitarla a una lista de códigos permitidos (secreto `IA_USUARIOS` con los hashes) para que nadie
  gaste la cuenta. Igual para `/api/web`. También poner un tope total de datos por código y de códigos nuevos por día.
- **Fase 4:** PWA (manifest, service worker, fuentes locales, CSP, `.ics`).
- **Fase 5:** Android como TWA (como La Pichincha); iOS después.
- **Fase 6:** auditoría de seguridad y deploy.

## Pendientes

- La app viva sigue siendo el artifact de Claude «Ruta 2027» (con los datos en Claude). Los arreglos de la Fase 0 se
  copian ahí desde un chat abierto desde la página del artifact (esta sesión no podía editarlo).

- Feriados puente 2027: el decreto no estaba publicado al 14/11/2026. Actualizar `FERIADOS`/`FINDES` cuando salga.
