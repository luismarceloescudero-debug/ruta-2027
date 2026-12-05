# Devolución del dueño 5/12/2026 — «Plan modificaciones» (D1 a D10)

Pedido anotado en «Pedidos abiertos» de `docs/continuidad.md` (PR 124). Este archivo es el **plan**: qué se cambia, en qué
orden, cómo se mide que quedó bien y qué decide el dueño antes. No se escribió código todavía.

## Lo que hay hoy (leído en el código de `main` 0da6bcd)

| # | Pedido | Qué hace hoy el código |
|---|---|---|
| D1 | Planear: «Sin Para tus fechas» | `recHTML` (`index.html` ~1741) dibuja «Para tus fechas»; desde M2 solo con presupuestos armados. Se lee como «sacarla de Planear» (a confirmar, P1). |
| D2 | Presupuesto Mendoza - San Rafael: quitar «Reels de la zona»; el mapa sale en blanco | `reelsHTML` (~1858) va en la propuesta con «Guardados por vos» y «Populares en Instagram». El mapa es Leaflet (`lfDibujar`, ~2560) dentro de `.mapa-vp`; si no carga queda el iframe de Google. Hipótesis del blanco: el mapa se arma con el contenedor de tamaño 0 (tarjeta o hoja todavía sin medida) y `invalidateSize()` corre una sola vez con `setTimeout(0)`; o se redibuja con `render()` sin `M.lfd`. **Sin reproducir todavía.** |
| D3 | «Llegaste al tope de consultas a la IA de hoy (30 por día)» | `worker/ia.js`: `TOPE_DIA = 30`, se cambia con la variable `IA_TOPE_DIA` del Worker sin tocar código. |
| D4 | Tips y Lugares se parecen | Las dos pestañas usan la misma fila `rowHTML`; Tips es solo `tipo==="tip"` con buscador. |
| D5 | Viajes: presupuestos favoritos | Planear ya tiene «Guardar como viaje» (`#saveProp`); no hay favoritos ni comparación guardada. |
| D6 | Lugares: tarjetas grandes, zoom, Región → provincia → tipo → actividades, itinerario por horas | `viewLugares` agrupa por región en una lista larga con filtros; no hay navegación por niveles ni itinerario por horas. |
| D7 | Mapas: enlace directo a la publicación de Airbnb/Booking con fallback; ruta sin errores | `busquedaAloj` (~2619) arma siempre una **búsqueda** (por coordenadas si hay, si no por texto). La ruta usa OSRM simplificado (11 puntos Mendoza-Neuquén). |
| D8 | «Quiero ir»: no hay botón de contacto | `fichaHTML` (~2783) solo muestra WhatsApp y mail si el lugar tiene el contacto **guardado**; si no, dice «Falta el WhatsApp del lugar: cargalo en Editar» y queda solo «Copiar mensaje». No hay botón a la cuenta de Instagram ni a la fuente. |
| D9 | Reservar: abrir la publicación original o el contacto relleno | «Reservar en Booking» y «Buscar en Airbnb» abren la búsqueda de la zona. No se guarda el enlace de la publicación. |
| D10 | Cálculos sin errores, con o sin actualizar precios | Cuentas en `src/nucleo.js` (`costoViaje`, `precioNoche`, `ipcFactor`, `rangoDeFilas`…) con tests (`calculos`, `cifras`, `cifras-rojo`, `costoviaje`, `combinaciones`). M7 cubrió los 14 ROJO de `docs/auditoria/mapa-cifras.md`. |

## REA (se toma la idea, nunca código, marcas ni textos)

- **Enlace a la publicación (D7, D9):** TripIt y Wanderlog guardan el enlace de la reserva o del aviso en el lugar y lo abren
  tal cual; Google Travel abre la página del hotel con las fechas puestas. Se copia: guardar el enlace de la publicación y
  abrirlo con fechas y personas. Booking (`/hotel/…html?checkin=&checkout=&group_adults=`) y Airbnb
  (`/rooms/ID?check_in=&check_out=&adults=`) aceptan esos parámetros en la publicación. Se descarta: «formulario de contacto
  relleno» en Booking o Airbnb: ninguno deja abrir el mensaje al anfitrión con texto puesto desde afuera; lo honesto es abrir la
  publicación y tener el texto copiado.
- **Contacto (D8):** las apps de ofertas muestran «WhatsApp / mail / perfil» del que publica. WhatsApp permite `wa.me/?text=`
  **sin número** (el usuario elige el chat) y Gmail permite redactar sin destinatario; Instagram no deja precargar un mensaje
  directo: se abre el perfil o el chat (`ig.me/m/<cuenta>`) con el texto ya copiado.
- **Navegación por niveles (D6):** Airbnb y Google Travel usan tarjetas grandes con foto y migas de pan; Polarsteps hace zoom
  del mapa al tocar una zona. Se copia: niveles con migas («Patagonia › Neuquén › Cabañas») y transición de zoom con la View
  Transitions API del navegador (sin librerías; si el navegador no la tiene, cambia sin animación). Se descarta: carrusel
  infinito y mapa como única navegación (lento en el celular).
- **Favoritos (D5):** Google Travel y Kayak guardan una opción con su precio y la fecha en que se vio, y avisan si cambió. Se
  copia eso.

## Plan por etapas (cada una: spec corto, test en rojo, arreglo, tests y `verificar_vivo` verdes, PR)

### Etapa 1 — Errores (sin cambiar el diseño; van directo con antes/después)
1. **D2 mapa en blanco.** Reproducir con Playwright en 390x844 y 1366x768 (presupuesto Mendoza → San Rafael armado con datos
   de prueba, sin IA): captura y conteo de teselas cargadas. Test en rojo, después el arreglo (probable: `ResizeObserver` que
   llama `invalidateSize()` cuando el contenedor toma tamaño, y no montar Leaflet con el contenedor en 0). Criterio: 0 mapas
   con 0 teselas visibles en los dos tamaños, claro y oscuro.
2. **D2 reels.** Sacar «Reels de la zona» del presupuesto (`reelsHTML` deja de llamarse ahí). Los reels guardados siguen en la
   ficha del lugar. Criterio: `botones.py` y la regresión visual de M5 actualizadas y en verde.
3. **D10 cálculos.** Test de propiedades (fast-check, ya está en el repo) sobre `costoViaje` y la cifra que se ve: mismo
   resultado con y sin «Buscar precios en internet» cuando no hay precios nuevos; el total es la suma de las filas; ninguna cifra
   `NaN`, negativa o con el signo cambiado; rango min ≤ probable ≤ max; ajuste por IPC nunca inventa un mes. Más un e2e que
   arma un presupuesto, actualiza precios y compara la cifra en pantalla con la de `nucleo`. Todo error que aparezca se arregla
   con su test.
4. **D7 ruta sin errores.** Pedir el detalle «¿qué error se ve?» (P5); mientras tanto, test de que la ruta dibujada pasa por
   las paradas y que la distancia mostrada es la de la ruta elegida.
5. **D1** (si el dueño confirma P1): sacar «Para tus fechas» de Planear.

### Etapa 2 — Contacto y reserva (D8, D9, D7 enlaces)
1. Campo nuevo en el lugar: **«Enlace de la publicación»** (Booking, Airbnb u otra web), por `safeUrl()`, editable en «Editar».
2. «Reservar»: si hay enlace de Booking o Airbnb, abrir **esa publicación** con fechas y personas; si no, la búsqueda actual
   en este orden: coordenadas del lugar → localidad → provincia → región (el fallback que pidió el dueño), diciendo en el botón
   cuál se usó («Buscar en Airbnb, zona San Rafael»).
3. Opcional, a confirmar (P4, gasta cupo web): botón «Buscar la publicación» que pregunta a Firecrawl
   `site:booking.com/hotel "<nombre>" <localidad>` y ofrece el resultado para guardarlo; nunca se guarda solo.
4. «Consultar disponibilidad» siempre con botones, aunque no haya contacto guardado: **WhatsApp** (con número si hay; si no,
   `wa.me/?text=` para elegir el chat), **Gmail** (con o sin destinatario), **Instagram** (perfil de `@cuenta` del reel, con el
   texto copiado), **Fuente de la oferta** (el enlace guardado o el reel). Se mantiene el tope de consultas por día y por lugar.
5. Criterio: `ficha.test.js` ampliado (cada caso con y sin contacto, con y sin enlace), `acciones.py` con una línea
   `OK <botón> -> <host/ruta>` por botón nuevo, 0 enlaces sin `safeUrl`.

### Etapa 3 — Viajes con presupuestos favoritos (D5)
Estrella «Favorito» en cada opción de presupuesto de Planear. En Viajes, sección **«Presupuestos favoritos»** con lo que se
guarda (propuesta, P2): destino y ruta, fechas y personas, nivel (Económico / Equilibrado / Confort), total con rango y
veredicto «entra / tal vez / se pasa», filas de costo (traslado, nafta, peajes, alojamiento, comida, frontera), alojamientos
con sus enlaces, **fecha de los precios** y aviso si al reabrirlo la cuenta da distinto. Botones: «Comparar», «Convertir en
viaje», «Quitar». Las cuentas se rehacen con `nucleo` (no se copia la cifra vieja como verdad).

### Etapa 4 — Lugares por niveles (D6) y Tips (D4)
Primero **capturas de un prototipo** (regla «ver antes de implementar»), sin tocar la app:
Región → Provincia → Tipo de alojamiento → Actividades, tarjetas grandes con foto y cantidad, migas de pan para volver de un
toque, zoom con View Transitions (respeta «reducir movimiento»). Después, itinerario por horas del destino elegido, con
enlace y reseñas de cada parada (usa IA: cuenta para el tope, P3). Tips (P6): propuesta, que deje de ser una lista igual a
Lugares y pase a ser tarjetas por tema (vuelos y millas, documentación, ahorro, equipaje) o un filtro dentro de Lugares.

### Orden y costo
Etapa 1 → 2 → 3 → 4. Queda pendiente aparte: M13 y el arreglo del login en el APK (punto 1 del 5/12). Por el límite de uso
del dueño, el código va con `claude-mixto.ps1` / DeepSeek donde se pueda y Claude grande solo en la revisión.

## Decisiones del dueño (antes de cada etapa)

- **P1 (D1):** ¿«Sin Para tus fechas» quiere decir **sacar** esa tarjeta de Planear? ¿O mover lo útil (entra / no entra) a
  Viajes?
- **P2 (D5):** ¿Alcanza con lo listado en la Etapa 3 para un favorito, o falta algo?
- **P3 (D3 y D6):** el tope de IA (30 por día) se sube con `IA_TOPE_DIA` sin tocar código. ¿Subirlo (a cuánto, sabiendo que
  sube el peor caso de gasto diario, E8) o mantener 30 y que la app gaste menos?
- **P4 (D9):** ¿Sumamos «Buscar la publicación» por internet (gasta cupo web) o solo pegar el enlace a mano?
- **P5 (D7):** ¿Qué error se ve en la ruta (captura)? ¿Ruta equivocada, tiempos, el mapa en blanco o otra cosa?
- **P6 (D4):** Tips: ¿tarjetas por tema, o meterlos como un filtro dentro de Lugares y sacar la pestaña?

## Invariantes (todas las etapas)
`esc()` en todo `innerHTML`, `safeUrl()` en todo enlace del usuario o la IA, cuentas solo en `src/nucleo.js` + `node tools/armar.js`,
almacenamiento solo por `src/almacen.js`, sin dependencias nuevas, claves solo en el Worker, redeploy y huella antes del merge si
se toca `worker/*.js`. Nunca se manda un mensaje solo: siempre lo toca el dueño.
