# M4c — Estaciones de servicio (OSM) y huecos de más de 250 km

Origen: `docs/specs/arreglos-4-12-plan.md` (Fase 4, parte c) y `docs/specs/ciclo-objetivo.md` (M4c). Solo datos y cuentas puras: no toca `index.html` salvo la región generada de `src/nucleo.js`.

## REA (qué se copia y qué no)
- Wanderlog / Roadtrippers muestran estaciones sobre el mapa con consulta en vivo a un servicio de terceros. **Se descarta** la consulta en vivo (límites, privacidad, cae sin red).
- Se copia la idea de «estación a menos de X km de tu ruta» y el aviso de tramo largo sin combustible. Se hace con **un extracto único** versionado en el repo.

## Datos
`datos/estaciones-patagonia.json`: una sola consulta a Overpass (`amenity=fuel`, caja -42.2,-72.6 a -32.5,-66.5, 4/12/2026). Formato compacto: `{meta:{fuente,licencia:"ODbL 1.0",atribucion,fecha,caja,n},e:[[lat,lng,"nombre"],...]}`. Licencia ODbL: la atribución «© colaboradores de OpenStreetMap» va en el archivo y en la leyenda (`ESTACIONES_ATRIB`). No es un dato oficial: la leyenda dice «revisá antes de confiar». Las estaciones del extracto no se actualizan solas (volver a extraer a mano).

## Cuentas puras (`src/nucleo.js`)
- `estacionesCerca(geom, estaciones, kmMax=2)`: de las estaciones `[lat,lng,nombre]`, las que están a ≤ `kmMax` km de la polilínea `geom` (`[[lat,lng],...]`), con `{lat,lng,nombre,km (posición a lo largo de la ruta),dist (km al camino)}` ordenadas por `km`. Entradas inválidas (NaN, sin coordenadas) se ignoran.
- `huecosSinEstacion(geom, cercanas, maxKm=250)`: tramos consecutivos (incluidos el inicio y el final de la ruta) más largos que `maxKm` sin estación: `{kmDesde,kmHasta,km,desde:[lat,lng],hasta:[lat,lng]}`.
- La `geom` es de **una** dirección (ida o vuelta por separado): una estación recibe un solo `km`, el de su punto más cercano. Un punto `[0,0]` en `geom` se descarta.
- `ESTACIONES_ATRIB`: leyenda de atribución.

## Criterio de éxito (medible)
`tests/js/estaciones.test.js` en verde: con un JSON chico marca las cercanas, excluye las lejanas, ordena, calcula los huecos (incluidos inicio y fin y la ruta sin estaciones), ignora basura y no inventa (sin geometría devuelve `[]`); el archivo real es válido (atribución ODbL, dentro de la caja, ≥ 100 estaciones, < 150 KB). Invariante: la leyenda de atribución existe.
