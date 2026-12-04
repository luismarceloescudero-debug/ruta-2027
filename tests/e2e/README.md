# Prueba e2e de botones (Playwright, Python)

`python3 tests/e2e/botones.py [--solo celular|compu] [--rapido] [--real]`

- Sirve el repo con `python3 -m http.server` en un puerto libre y abre `index.html` en Chrome (`/usr/bin/google-chrome`,
  o `CHROME=...`). No modifica la app.
- Sin red real: OSRM, Nominatim, maps.google.com, tipografías y `/api/*` se simulan con `context.route`.
  OSRM usa `tests/e2e/fixtures/osrm.json` (respuestas reales Mendoza a Villa Traful, se regenera con `fixtures/generar_osrm.py`, `OSRM_JSON=...` para otra ruta). Para otros
  pares de pasos u otras rutas se escala la respuesta real más parecida tramo a tramo (aproximación, no ruteo real).
  Nominatim devuelve «Ciudad <lat>».
- `--real` no acelera la espera de 1,1 s entre consultas de nombres (por defecto se reduce solo ese rango de `setTimeout`).
- Celular 390x844 y compu 1440x900. Escenarios: todas las combinaciones de chips y pasos de Chile, cambio de nivel,
  recarga a mitad de cálculo, exportar/copiar, guardar y abrir el viaje, Ver estaciones, ✕, Limpiar todo, tema,
  pestañas, modo sin red (OSRM/Nominatim 500 o caídos) y modo con IA simulada (respuestas normales, raras, 429, tope).
- Cada paso verifica: sin errores de consola, total == suma de filas (tolera el redondeo por fila), tarjeta == tabla,
  Entra/Se pasa según tope y modo, KPIs, noches de «Dónde dormir» == noches del viaje, nota de ruta, textos
  `undefined`/`NaN`/`null`, y que lo guardado en localStorage coincida con lo que se ve.
- Sale con código 1 y lista cada falla con los pasos para reproducirla.

---

# Recorrido visual (Playwright, Python)

`python tests/e2e/recorrido.py`

- Sirve el repo con `python -m http.server` en un puerto libre, siembra datos de muestra en `localStorage` y captura cada
  pantalla de la app: 5 pestañas × celular/compu × claro/oscuro, estados vacíos y hojas de agregar/editar/viaje.
- No modifica `index.html` ni toca la red real: OSRM, Nominatim, maps.google.com, `/api/*` y las tipografías se simulan
  con `context.route`. Usa el Chromium empaquetado de Playwright (headless, `--no-sandbox`).
- Genera una galería HTML autosuficiente en `evidencia/recorrido-24-11.html` (las capturas quedan en
  `evidencia/recorrido-24-11/`; ambas fuera de git por `evidencia/` y `*.png`).
- Sale con código 1 si hay `pageerror` o errores de consola, y los lista al final.

---

# Tour en video (Playwright, Python)

`python tests/e2e/video.py`

- Graba un recorrido animado de la app (compu 1440x900 y celular 390x844, claro y oscuro) con Playwright y lo convierte
  a MP4 (h264) con el ffmpeg del sistema. Reusa el seed y los mocks de `recorrido.py`; no toca `index.html` ni la red real.
- Salida: `evidencia/tour-compu.mp4` y `evidencia/tour-celular.mp4` (fuera de git, por `evidencia/`).

---

# Login con GitHub, C1 y C2 (T24, Playwright, Node)

`node tests/e2e/login.mjs`

- Levanta `tests/e2e/login-servidor.mjs`: el `worker/worker.js` REAL con D1 en SQLite real (`tests/js/d1sqlite.js`, el `schema.sql`
  del repo) y un GitHub falso (`fetch` global del Worker + la ruta `/__github/authorize`, que vuelve al callback con el mismo `state`).
  Nunca sale a internet: el navegador corta cualquier pedido a `github.com` y lo anota como falla.
- Sirve `index.html` con la CSP real del Worker, así que el cliente se prueba con los hashes de sus scripts. El navegador
  está en `127.0.0.1` y el Worker solo acepta su host canónico: el servidor de prueba le presenta el host canónico y reescribe `Origin`.
- Pasos: siembra 2 lugares con el código → «Entrar con GitHub» → une la cuenta con el código (una sola vez) → **C1**: `localStorage.clear()`
  y recarga, sigue adentro sin formulario de código y `/api/datos` = 200 → **C2**: navegador nuevo, 2 toques y 0 veces el código →
  «Cerrar sesión» vuelve a modo local y vacío. Revisa también la cookie (`__Host-r27_s`, HttpOnly, Secure, Lax) y que el código no quede en `localStorage`.
- Usa el Playwright de Node (el de Python no está instalado en todos los entornos). Sale con 1 si algo falla.

---

# OCR del celular de punta a punta (Playwright, Node)

`node tests/e2e/ocr.mjs`

- Arma los archivos del OCR con `tools/preparar_ocr.js`, levanta `login-servidor.mjs` (el `worker.js` real con su CSP real) sirviéndolos desde `/ocr/`, genera dos comprobantes **sintéticos** como imagen (un pago tipo Mercado Pago y un ticket de nafta) y los sube en «Leer un ticket».
- Comprueba monto, fecha (la del pago, no el vencimiento), comercio, rubro y litros; que **`/api/ia` nunca se llame** (la foto no sale del navegador); que la foto no quede en el viaje guardado; y que no haya violaciones de la política de seguridad.
- Si algo falla imprime los pedidos a `/ocr/`, la consola y el texto crudo que leyó el OCR.


## acciones.py (M1c)

`python tests/e2e/acciones.py [--solo 390|1366] [--sw sw|sin-sw]`: clic real en la ficha del lugar, host `ruta.test`, con y sin service worker, `/ir` simulado con 302 y todo host externo abortado (y sin DNS). Una linea `OK <boton> -> <destino> [vp][sw]` por caso; sale con 1 si algo falla. Usa el headless nuevo (`channel="chromium"`) porque el viejo ignora el flag de origen seguro.

---

# M5: red completa (compatibilidad, regresion visual, accesibilidad y rendimiento)

Todo lo de esta seccion corre **en la CI de Linux** (`.github/workflows/tests.yml`, jobs `e2e-app`, `humo`,
`accesibilidad`, `regresion-visual` y `rendimiento`) y se puede correr a mano en la PC. Nada de esto se instala
en la app: `index.html` sigue sin dependencias. Versiones fijas, ninguna con menos de 14 dias:
Playwright de Python **1.64.1**, axe-core **4.14.1**, `@lhci/cli` **0.16.1**.

## humo.py — los 3 motores (compatibilidad)

`python tests/e2e/humo.py [--motor chromium|firefox|webkit] [--vp 390|1366] [--tema light|dark]`

- 9 casos (H1 a H9) por combinacion motor x ancho x tema: la app carga y pinta `#view`, estan las 5 pestanas,
  las 5 pintan contenido, navegar no tira errores, no hay scroll horizontal, se ven los lugares sembrados, la
  fila abre la ficha y no el formulario, el tema se aplica y la consola queda limpia. Sin flags: 3 motores x
  2 anchos x 2 temas = **108 lineas de caso**.
- Chromium usa el host `ruta.test` (con `--host-resolver-rules` y origen seguro) igual que `acciones.py`;
  **Firefox y WebKit no soportan esos flags**, asi que ahi se usa `127.0.0.1`. La `GUARDIA` de `acciones.py`
  se reusa tal cual: el correo de Windows nunca se abre, en ningun motor.
- Sale con 1 si algun caso falla, y lista cada falla con el motor, el ancho y el tema.

## visual.py + png.py — regresion visual (5 pestanas x 2 anchos x claro/oscuro)

`python tests/e2e/visual.py [--generar] [--solo 390|1366] [--tema light|dark] [--tab planear]`

- 20 capturas (planear, lugares, viajes, tips y cuentas en 390x844 y 1366x768, claro y oscuro) comparadas
  pixel a pixel contra `tests/e2e/referencias/`. Un pixel cuenta como distinto si algun canal se corre mas de
  10/255; la pantalla falla si pasa de **0,15 %** de los pixeles (`TOLERANCIA` y `UMBRAL` en `visual.py`).
- Determinismo: reloj fijo (`page.clock.set_fixed_time`), zona horaria e idioma fijos, sin service worker,
  todo host ajeno abortado, animaciones terminadas, cursor oculto y los mapas tapados con un rectangulo liso
  (Leaflet depende de la red y del momento en que carga).
- **Las referencias se generan solo en Linux** (el dibujo de las tipografias cambia entre sistemas). En Windows
  `--generar` avisa y sale con 2. Para generarlas: Actions -> **Referencias visuales** -> Run workflow
  (`.github/workflows/referencias-visuales.yml`), bajar el artefacto `referencias-visuales` y commitear los PNG
  tal cual en `tests/e2e/referencias/`. Sin referencias, `visual.py` sale con 2 y el job `regresion-visual`
  no puede quedar verde.
- Las 20 referencias estan commiteadas desde el 4/12 (run 47366658653). El `.gitignore` de la raiz ignora `*.png`,
  asi que `tests/e2e/referencias/.gitignore` las vuelve a incluir; sin ese archivo los PNG no entran a git
  (el mismo tropiezo que los iconos de Leaflet, commit f463304).
- `png.py` lee y compara los PNG **sin dependencias** (zlib + struct, filtros None/Sub/Up/Average/Paeth): no
  hizo falta instalar Pillow ni nada parecido.

## axe.py — accesibilidad en la CI

`python tests/e2e/axe.py [--json informe.json]`

- axe-core (Deque, MPL-2.0) sobre las 5 pestanas x celular/compu x claro/oscuro. Se busca en la variable
  `AXE`, despues en `node_modules/axe-core` del repo y al final en `~/.claude/herramientas/axe` (la unica copia
  que hay en la PC). En la CI se instala **fuera del repo** con
  `npm install --prefix "$RUNNER_TEMP/axe" --no-save axe-core@4.14.1` y se pasa por `AXE`: `package.json` no
  cambia y la app no lo ve.
- Sale con 1 si hay violaciones `serious` o `critical`; las `moderate` y `minor` se listan como avisos.
  `--json` escribe el informe completo (id, impacto, ayuda, elementos, donde y ejemplos), que la CI deja como
  artefacto `axe-informe` y resume en el run con `axe_resumen.py`.
- **Estado hoy: 1 violacion grave abierta.** `[serious] color-contrast` en la pestana Lugares en claro: el
  enlace usa `--lake:#0E7C86` sobre `--paper:#E9F0F5` y da 4.29:1 cuando hace falta 4.5:1. La causa esta en el
  CSS de `index.html`, que la fase M5 no toca, asi que el job de la CI corre con `continue-on-error` (el test
  se ejecuta, sale con 1 y su informe queda en el artefacto y en el resumen del run; no se saltea ni se le
  apaga la regla) hasta que se cambie el color. Un color que cumple y casi no se nota: **`#0C6E77`** (5.2:1
  sobre `#E9F0F5` y 5.98:1 sobre blanco). Arreglado eso, se borra el `continue-on-error` y el job pasa a
  bloquear. Tambien queda un aviso `[moderate] heading-order` en Viajes.
- `axe_resumen.py` escribe el resumen en `$GITHUB_STEP_SUMMARY` (cuantos graves, cuantos avisos y cuales), asi
  que el estado real se lee en el run aunque el job figure en verde.

## lighthouserc.json + servir.py — presupuesto de rendimiento

`python tests/e2e/servir.py 8080 &` y despues
`npx --yes "@lhci/cli@0.16.1" autorun --config tests/e2e/lighthouserc.json`, mediana de 5 corridas, celular emulado.

- `servir.py` es un servidor estatico de la stdlib (sin dependencias) que comprime el texto **como Cloudflare**
  y manda `Cache-Control: no-store`. Las dos cosas cambian el numero: sin gzip el LCP daba 3302 ms porque viajaban
  297 441 bytes que en produccion no viajan asi; sin `no-store` la 2a y 3a corrida median una visita repetida
  (2843, 2254 y 1154 ms en el mismo commit). Con las dos, las corridas 2 a 5 dan 2252-2255 ms.
- La primera corrida es siempre la peor (Chrome arranca de cero): por eso son 5 y la asercion usa la mediana.

| Metrica | Umbral | Nivel | Medido el 4/12 |
|---|---|---|---|
| LCP | <= 2500 ms | error | 2253 ms |
| CLS | <= 0.1 | error | 0.075 |
| TBT / FCP / errores de consola | 300 ms / 2000 ms / 0 | warn | 44 ms / 1127 ms / 0 |

- **El peso de `index.html` no es una asercion de Lighthouse.** `resource-summary:document:size` no existe en el
  informe (solo `resource-summary` con `details.items`), asi que una asercion sobre ella pasa siempre sin mirar
  nada. El presupuesto vive en `tests/js/peso.test.js`: **<= 327 185 bytes** (los 297 441 de hoy + 10 %).
- `lighthouse_resumen.py` escribe LCP, FCP, TBT y CLS de cada corrida en `$GITHUB_STEP_SUMMARY`, para que los
  numeros se lean en el run aunque el presupuesto pase.

El informe queda en `evidencia/lighthouse/` (fuera de git) y como artefacto `lighthouse-informe`. La decision
completa (costo, prueba de 1 dia, salida y como deshacer) esta en `docs/specs/lighthouse-ci.md`.

