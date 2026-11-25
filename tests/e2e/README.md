# Prueba e2e de botones (Playwright, Python)

`python3 tests/e2e/botones.py [--solo celular|compu] [--rapido] [--real]`

- Sirve el repo con `python3 -m http.server` en un puerto libre y abre `index.html` en Chrome (`/usr/bin/google-chrome`,
  o `CHROME=...`). No modifica la app.
- Sin red real: OSRM, Nominatim, maps.google.com, tipografías y `/api/*` se simulan con `context.route`.
  OSRM usa `/tmp/prev/osrm.json` (respuestas reales Mendoza a Villa Traful, `OSRM_JSON=...` para otra ruta). Para otros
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
