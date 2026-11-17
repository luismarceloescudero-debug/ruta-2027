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
