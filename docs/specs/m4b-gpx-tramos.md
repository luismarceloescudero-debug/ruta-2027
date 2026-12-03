# M4b: GPX del viaje y «Iniciar viaje» por tramos

## REA (cómo lo resuelven otras apps)
- Wanderlog, Roadtrippers: exportan la ruta como GPX/KML y abren la navegación en Google Maps. Se copia la idea (GPX + enlace de navegación).
- Google Maps limita los puntos intermedios de una URL: se parte la ruta en tramos. Se descarta pedir cuenta o guardar nada en un servidor.
- Destino del GPX: CoMaps u OsmAnd (R12); la app solo explica cómo importarlo.

## Criterio medible
- `gpxViaje(viaje)`: XML GPX 1.1 bien formado con `<wpt>` por parada y `<rte>` (ida y vuelta); todo texto escapado (`& < > " '`); sin paradas devuelve un GPX válido vacío; ignora puntos sin coordenadas válidas.
- `urlTramo(paradas)`: lista de URLs `https://www.google.com/maps/dir/?api=1&origin=..&destination=..&waypoints=..&travelmode=driving&dir_action=navigate`, cada una con **como máximo 3 waypoints**; el destino de un tramo es el origen del siguiente; todo con `encodeURIComponent`. Menos de 2 puntos válidos: lista vacía.
- Botón «Iniciar viaje» en la ficha del viaje (solo si hay ruta): abre el primer tramo (por `safeUrl`, `noopener`) y ofrece «Descargar GPX» (Blob). Ayuda: «Importalo en CoMaps u OsmAnd».

## Pruebas
`tests/js/gpx.test.js` (rojo antes del código) y casos de clic real en `tests/e2e/acciones.py` (390 y 1366, con y sin service worker, con GUARDIA que cancela todo protocolo no http).
