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
