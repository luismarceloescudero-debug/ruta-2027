# Mapa de cifras de Ruta 2027 (Fase A de la auditoria del 3/12/2026)

Documento de solo lectura: no cambia codigo, tests ni `index.html`. Sin claves ni datos personales reales.

## Como se armo y que significa cada columna

- Fuente: `index.html` y `src/nucleo.js` en `origin/main` al 3/12/2026. Las funciones de `src/nucleo.js` se citan como `nucleo:LINEA` (es la fuente de verdad; `index.html` tiene una copia entre `/*NUCLEO:inicio*/` y `/*NUCLEO:fin*/`). El resto se cita como `index:LINEA`.
- **Cifra visible** = numero, monto, cantidad, fecha o duracion que el usuario ve en una de las 5 pestanas (Planear, Lugares, Viajes, Tips, Cuentas) o en la ficha que se abre desde ellas. El encabezado con los contadores se ve en las 5.
- **Origen:** fijo (constante del codigo o ley), usuario (lo cargo la persona), calculo (cuenta de la app sobre otros datos), IA (Claude via Worker), web (buscador), BCRA/INDEC (referencia `/api/ref`), OSRM/ORS (ruta real), conteo (cantidad de registros propios).
- **Rango o etiqueta:** que se muestra junto a la cifra, en la misma fila o bloque: rango («entre X y Y»), palabra «estimado» / «aprox.» / «≈», semaforo de confianza con origen y fecha, o nada. Un conteo o un dato cargado por el usuario es exacto y no necesita rango.
- **Test:** archivo de `tests/js` que nombra la funcion que calcula la cifra. Ojo: se busco por nombre de funcion (`grep -w`), no se leyo cada asercion; que un test nombre la funcion no prueba que cubra la cifra tal como se muestra.
- **Marca:** la ultima columna lleva la marca en mayuscula solo en las filas donde la cifra es una estimacion o un calculo y se muestra sin rango y sin etiqueta de origen o de estimacion en su fila o bloque. Lo que no esta marcado puede igual tener un hueco: esta escrito en Notas.

## M7 (4/12/2026): las 14 filas ROJO ya tienen test de la cifra que se ve

`tests/js/cifras-rojo.test.js` (14 tests) arma la vista real y compara cada cifra con un oraculo escrito aparte (haversine propio, sumas a mano): filas 9, 10, 11, 17, 18 (`rankHTML`), 24, 25, 26 (`viewPlanear`), 29, 30, 33 (`opsHTML`), 45 (`precioHTML`), 49 (`rutaHTML` y `saveProp`) y 51 (`gastosHTML`). Hallazgo: la fila 49 era un defecto real (`saveProp` no copiaba `rutaInfo`; arreglado). **La marca ROJO de la tabla sigue**: significa «sin rango ni etiqueta en pantalla», y eso es una decision de textos, no de cuentas; las cuentas estan verificadas.

## Tabla

| # | Pantalla | Cifra visible | Funcion (archivo:linea) | Entradas | Origen | Rango o etiqueta que se muestra | Test | Marca |
|---|---|---|---|---|---|---|---|---|
| 1 | Encabezado (todas) | Contador de lugares | `render` index:604 (linea 608) | `S.places` sin tips | conteo | exacto, sin etiqueta | SIN TEST | |
| 2 | Encabezado (todas) | Contador de regiones | `render` index:604 | `S.places`, campo `region` | conteo | exacto | SIN TEST | |
| 3 | Encabezado (todas) | Contador de viajes | `render` index:604 | `S.trips` | conteo | exacto | SIN TEST | |
| 4 | Planear, presupuesto | Monto por persona y por noche bajo el campo | `perTxt` index:2095, `nights` nucleo:9, `money` | monto, personas, fechas | usuario + division | exacto sobre el dato cargado; sin etiqueta | `nights`: calculos.test.js, nucleo-puro.test.js; `perTxt` SIN TEST | |
| 5 | Planear, cuando | Fechas de los 9 findes largos y noches (chips) | `FINDES` nucleo:5, `nights` nucleo:9 | constante | fijo (ley de feriados) | texto «Faltan confirmar los dias turisticos» y «(a confirmar)» en Soberania | calculos.test.js, plan.test.js | |
| 6 | Planear, cuando | Dias y feriados del calendario 2027 | `calHTML` index:1897, `FERIADOS` index:827 | constante, viajes del usuario, agenda | fijo + usuario | nota «Falta el decreto 2027» y «puede pasar al 19 o al 22» en el 20/11 | calculos.test.js (solo `FERIADOS`); `calHTML` SIN TEST | |
| 7 | Planear, cuando | «N compromisos» de la agenda y sus fechas | `gcalHTML` index:1812 | Google Calendar del usuario | usuario (API de Google) | conteo exacto | SIN TEST | |
| 8 | Planear, paises | Cantidad de lugares por pais, zona y subzona (chips) | `paisesHTML` index:1956 | `S.places` | conteo | exacto | SIN TEST | |
| 9 | Planear, rinde mas | Kilometros de cada base («N km») | `evaluar` index:1300, `ruta` nucleo:20, `hav` nucleo:18 | geo de lugares y salida (IA o Nominatim) | calculo: linea recta x 1,25 | ninguna en la tarjeta; el aviso «distancia en linea recta por 1,25» esta solo dentro del desplegable «Como se calcula» | `hav`: calculos.test.js, nucleo-puro.test.js, evaluar.test.js; `evaluar`: evaluar.test.js | ROJO |
| 10 | Planear, rinde mas | Horas de manejo de cada base | `evaluar` index:1300, `VEL_AUTO` index:1281 (75 km/h) | km de la fila 9 | calculo: km / 75 | ninguna en la tarjeta (micro usa 65 km/h y avion 2,5 h + km/600, tampoco se avisa) | evaluar.test.js | ROJO |
| 11 | Planear, rinde mas | «X de D dias alla» y «N noches de paso» | `evaluar` index:1300, `nochesEnRuta` nucleo:225 | horas, tope de manejo por dia | calculo | ninguna | `nochesEnRuta`: rutaaplicada.test.js, combinaciones.test.js; `evaluar`: evaluar.test.js | ROJO |
| 12 | Planear, rinde mas | Traslado (nafta y peajes) en ARS o USD | `costoViaje` nucleo:108, `litrosViaje` nucleo:58, `peajeDe` nucleo:74 | km, consumo, precio de nafta (fijo 12/11/2026), peajes cargados | calculo sobre supuesto fijo y dato del usuario | semaforo + «supuesto fijo del DD/MM» o «guardado» via `rubroOrigen` index:1613 | costoviaje.test.js, evaluar.test.js, plan.test.js, vehiculo.test.js | |
| 13 | Planear, rinde mas | Cruce de frontera | `costoViaje` nucleo:108 | `frontera` (PRM_DEF nucleo:10) | fijo | semaforo + origen | costoviaje.test.js | |
| 14 | Planear, rinde mas | Alojamiento por N noches («precio del reel» o «valor por defecto») | `costoViaje`, `precioGuardado` nucleo:101, `precioNoche` nucleo:40, `leerMonto` nucleo:27, `ipcFactor` nucleo:86 | precio escrito en el reel, IPC, personas | texto del usuario/IA, INDEC, fijo | semaforo + origen y fecha; si se ajusto por inflacion lo dice | evaluar.test.js, plan.test.js, trazabilidad.test.js, costoviaje.test.js | |
| 15 | Planear, rinde mas | Comidas y salidas | `costoViaje` nucleo:108 | `comAR`/`comCL`/`comOT`, personas, dias | fijo | semaforo + «supuesto fijo del DD/MM» | costoviaje.test.js | |
| 16 | Planear, rinde mas | Total de la base y «N% del presupuesto» + insignia Entra / Tal vez / Se pasa | `evaluar` index:1300, `rangoDeFilas` nucleo:80, `veredictoDe` nucleo:82, `topeDe` nucleo:83 | filas anteriores, `INCERT` nucleo:76 | calculo | insignia de veredicto (sale del rango) pero el rango NO se muestra aca; filas de arriba si tienen origen | rangos.test.js, evaluar.test.js, plan.test.js | |
| 17 | Planear, rinde mas | «X por dia alla» | `evaluar` index:1300 | total / dias en destino | calculo | ninguna | evaluar.test.js (valor interno, no la tarjeta) | ROJO |
| 18 | Planear, rinde mas | «N lugares guardados a menos de 1 h» | `evaluar` index:1300 (`cerca`), `hav` | geo de lugares | calculo: linea recta <= 60 km, presentada como 1 hora | ninguna; la equivalencia 60 km = 1 h no se explica | evaluar.test.js (nombre de campo, no la leyenda) | ROJO |
| 19 | Planear, rinde mas | «N bases quedaron afuera» y «Faltan ubicar N lugares» | `evaluar` index:1300 | resultado de `evaluar` | conteo | exacto | evaluar.test.js | |
| 20 | Planear, rinde mas | Parametros editables (nafta, dolar, consumo, tanque, comidas, aloj. por nivel, micro, avion) | `PRM_DEF` nucleo:10, `prmDe` nucleo:12, `PRM_TXT` index:1275 | constantes del 12/11/2026 | fijo | texto «Valores de partida del 12/11/2026 ... Revisalos» (hay un `PRM_FECHA` nucleo:54) | plan.test.js, evaluar.test.js (PRM_DEF) | |
| 21 | Planear, rinde mas / Para tus fechas | Autonomia, litros y tanques del viaje | `vehiculoHTML` index:1622, `costoViaje` nucleo:108 | consumo, tanque, km | calculo | «≈» y el perfil del auto a la vista | vehiculo.test.js | |
| 22 | Planear, para tus fechas | Costo estimado de cada destino y rango «entre X y Y» | `recomendar` index:1441, `rangoDeFilas` nucleo:80, `recHTML` index:1639 | filas de costo, `INCERT` | calculo | palabra «estimado» + rango + «(sin alojamiento)» si falta | rangos.test.js, recomendar.test.js, costoviaje.test.js | |
| 23 | Planear, para tus fechas | «Alojamiento ≈ X la noche» (ajustado por inflacion) | `recomendar` index:1441, `precioGuardado` nucleo:101, `recEtiqueta` index:1583 | precio guardado, vivo o cotizacion; IPC | web / guardado / IA / cotizacion + INDEC | «≈», origen y fecha, «a confirmar» si lo leyo la IA | recomendar.test.js, trazabilidad.test.js; `recEtiqueta` SIN TEST | |
| 24 | Planear, para tus fechas | «Se pasa por X» (diferencia contra el presupuesto) | `recomendar` index:1441 (`pasa`), `recHTML` | costo probable - monto | calculo | la insignia dice «Se pasa por X» sin rango ni «estimado» propios; el costo vecino si los tiene | recomendar.test.js (campo `pasa`, no la insignia) | ROJO |
| 25 | Planear, para tus fechas | «a N km» en los motivos de cada destino | `recomendar` index:1441 | geo | calculo: linea recta x 1,25 | ninguna | recomendar.test.js | ROJO |
| 26 | Planear, para tus fechas | «Monto sugerido: X» | `recomendar` index:1441 (`sugerido`), `recHTML` | costo mas barato entre destinos | calculo | ninguna (el texto dice «lo mas barato», no que es estimado) | recomendar.test.js | ROJO |
| 27 | Planear, para tus fechas | «Lo mas barato hoy: X» (no hay propuestas) | `recomendar` index:1441 (`minimo`) | idem | calculo | `recEtiqueta` (origen y fecha) cuando hay precio; sin precio de alojamiento queda sin etiqueta | recomendar.test.js | |
| 28 | Planear, para tus fechas | «N lugares guardados» por destino | `recomendar` index:1441 | `S.places` | conteo | exacto | recomendar.test.js | |
| 29 | Planear, 3 presupuestos | Total de cada tarjeta comparativa (Economica / Equilibrada / Confort) | `opsHTML` index:2054, `totFilas` nucleo:179 | costos que devuelve la IA, `cleanOp` index:2173 | IA | ninguna en la tarjeta (el «estimado» esta recien en la ficha de abajo) | `totFilas`: opcion.test.js, exportar.test.js; `cleanOp`: opcion.test.js | ROJO |
| 30 | Planear, 3 presupuestos | Insignia «Entra / Se pasa» de cada tarjeta | `entraOp` index:2053, `aMoneda` nucleo:53 | total de la IA, moneda, tope | IA + calculo | sin rango ni «estimado»; el 15% de tolerancia del modo «Aproximado» no se ve | SIN TEST (`entraOp`); `aplicarRuta` calcula `entra` aparte: rutaaplicada.test.js | ROJO |
| 31 | Planear, 3 presupuestos | Monto de cada concepto de costos | `opsHTML` index:2054, `cleanOp` index:2173 | IA | IA | la tabla termina en «Total estimado» y hay aviso «Costos estimados por Claude: confirmalos» | opcion.test.js | |
| 32 | Planear, 3 presupuestos | «Total estimado» | `opsHTML` index:2054 (`totFilas`) | costos de la IA, ajustes de ruta | IA + calculo | palabra «estimado»; sin rango | opcion.test.js, exportar.test.js | |
| 33 | Planear, 3 presupuestos | KPIs «por persona», «por noche», «te sobran / te faltan» | `opsHTML` index:2054 | total, personas, noches, monto | calculo sobre total de la IA | ninguna dentro del KPI (el aviso «estimados por Claude» viene despues) | SIN TEST | ROJO |
| 34 | Planear, 3 presupuestos | Filas de ajuste de ruta («por la ruta elegida», combustible ±N km, noches de paso) | `ajusteViaje` nucleo:233, `aplicarRuta` index:2315, `COSTO_KM` nucleo:56 | km de OSRM/ORS o linea recta, consumo y nafta fijos | calculo sobre fijos | texto «por la ruta elegida» (no dice supuesto ni fecha) | rutaaplicada.test.js, rutavariante.test.js, combinaciones.test.js | |
| 35 | Planear, 3 presupuestos | «Dormir: aprox. X la noche», noches y fechas por alojamiento | `alojHTML` index:2447 | IA / lugar guardado | IA o usuario | «aprox.» | alojamiento.test.js, esc-vistas.test.js, combinaciones.test.js | |
| 36 | Planear, 3 presupuestos | Aviso «las noches suman X y el viaje tiene N» | `alojHTML` index:2447 | alojamientos de la IA, fechas | calculo | es un aviso de coherencia, exacto | esc-vistas.test.js | |
| 37 | Planear, 3 presupuestos | «Ruta, N h de manejo a la ida» y «h, km desde ...» por parada | `rutaHTML` index:2478, `paradasHTML` index:2473, `ajusteViaje` nucleo:233, `kmCreible` nucleo:231, `hTramo` nucleo:232 | IA, OSRM / ORS | OSRM/ORS o calculo aproximado | nota «por caminos reales» o «aproximados (no pude calcular la ruta real)», pero si `rutaInfo` falta o da error la nota queda vacia | rutaaplicada.test.js, rutavariante.test.js, ruta-ors.test.js, esc-vistas.test.js | |
| 38 | Planear, 3 presupuestos | «Noches de paso: N a la ida y N a la vuelta» | `nochesEnRuta` nucleo:225, `aplicarRuta` index:2315 | horas, tope de manejo | calculo | misma nota que la fila 37 | rutaaplicada.test.js, combinaciones.test.js | |
| 39 | Planear, 3 presupuestos | Horas y combustible/paradores de «Servicios en la ruta» | `servHTML` index:2501, `sanearDetalle` nucleo:297 | IA | IA | «orientativas segun Claude» y link a Google Maps | esc-vistas.test.js, auditoria-navegador.test.js | |
| 40 | Planear, 3 presupuestos | «N de tus lugares» en cada tarjeta | `opsHTML` index:2054 | `o.lugares` filtrados | conteo | exacto | opcion.test.js | |
| 41 | Lugares | Cantidad por region (junto al titulo) | `viewLugares` index:646 (linea 661) | `S.places` | conteo | exacto | SIN TEST | |
| 42 | Lugares | Precio del reel dentro de la ficha (campo libre «$40.000 la noche») | `placeFields`, `precioNoche` nucleo:40 | texto del usuario | usuario | se muestra tal cual lo escribio; la lectura numerica (`leerMonto`) es interna | evaluar.test.js, plan.test.js, recomendar.test.js | |
| 43 | Lugares | Respuesta de «Preguntale a tus guardados» | `askHTML` index:2543 | IA sobre los guardados | IA | texto libre; puede traer cifras, sin etiqueta | SIN TEST (`askHTML`) | |
| 44 | Viajes | «total estimado X» o «presupuesto X» en cada tarjeta | `viewViajes` index:799 | texto guardado al armar el viaje | IA / usuario, sin fecha | palabra «estimado» o «presupuesto», pero sin fecha de cuando se calculo | esc-vistas.test.js | |
| 45 | Viajes | «Bajo N%» / «Subio N%» en la tarjeta | `precioCambio` index:1688 | primer y ultimo precio anotado (puede mezclar «estimado al guardar» con «cotizado») | calculo | ninguna | SIN TEST | ROJO |
| 46 | Viajes | «N avisos importantes» | `alertasRuta` index:1002 (y nucleo:166) | ruta, fechas, pasos | calculo + reglas fijas | conteo exacto de alertas | SIN TEST (`alertasRuta`) | |
| 47 | Viajes | «Reservas: X de Y hechas», «N lugares» | `viewViajes` index:799 | checklist, lugares | conteo | exacto | esc-vistas.test.js | |
| 48 | Viajes, ficha | Lista de precios anotados y «Ahorras / Pagarias X frente al primer precio» | `precioHTML` index:1689, `precioCambio` | historial del usuario | usuario | cada precio con fecha y nota («cotizado», «estimado al guardar»); la diferencia no tiene etiqueta | SIN TEST | |
| 49 | Viajes, ficha | Ruta: horas y km de la ficha guardada | `rutaHTML` index:2478 (sin `rutaInfo`) | ruta guardada de la IA | IA / OSRM guardado | ninguna: `saveProp` index:2531 no copia `rutaInfo`, asi que la nota de «reales o aproximados» no aparece | esc-vistas.test.js (solo escape) | ROJO |
| 50 | Viajes, ficha | Gastos reales: monto de cada gasto, litros y precio por litro | `gastosHTML` index:2928, `gastoValidar` index:2792 | usuario o ticket (OCR/IA) | usuario | exacto; «Leido con IA» / «dudoso» en el estado | gastos.test.js, ocr.test.js | |
| 51 | Viajes, ficha | «Total gastado» en ARS | `gastosResumen` index:2914, `aARS` nucleo:24 | gastos, dolar y monedas fijas de hoy | calculo | sin etiqueta; con gastos en otra moneda se convierte a la cotizacion de hoy, no a la del dia del gasto | gastos.test.js | ROJO |
| 52 | Viajes, ficha | «Consumo real: X L/100 km» | `gastosResumen` index:2914 | litros cargados / km del odometro | calculo | «real» en el texto, junto al perfil de tu auto | gastos.test.js | |
| 53 | Tips | Cantidad de tips junto al titulo | `viewTips` index:664 (linea 670) | `S.places` tipo tip | conteo | exacto | SIN TEST | |
| 54 | Cuentas | «N guardados» por cuenta y total de cuentas | `viewCuentas` index:673 (linea 683) | `S.places` | conteo | exacto | SIN TEST | |
| 55 | Cuentas | Auditoria: busquedas, % con resultados, tiempo medio, sitios y alertas | `auditoriaHTML` index:700, `auditoriaMd` index:689 | `/api/auditoria` del Worker | Worker | exacto, medido; etiquetas «busquedas», «con resultados», «tiempo medio» | auditoria.test.js | |
| 56 | Cuentas | Estado de salud del servidor (chequeos bien / falla, «mas de 36 horas») | `auditoriaHTML` index:700 | `/api/salud` | Worker | exacto | auditoria.test.js | |
| 57 | Cuentas | Version de la app (sha y fecha) | `versionTxt` nucleo:365, `leerBuild` nucleo:364 | `BUILD` de CI | CI | exacto | version.test.js | |

## Resumen

- Total de filas de la tabla: 57.
- Filas con la marca: 14 (filas 9, 10, 11, 17, 18, 24, 25, 26, 29, 30, 33, 45, 49, 51).
- Filas con SIN TEST en la columna Test: 17.

## Tareas (una por fila marcada)

1. Fila 9 (Planear, rinde mas): Kilometros de cada base («N km»). Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `evaluar` index:1300.
2. Fila 10 (Planear, rinde mas): Horas de manejo de cada base. Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `evaluar` index:1300.
3. Fila 11 (Planear, rinde mas): «X de D dias alla» y «N noches de paso». Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `evaluar` index:1300.
4. Fila 17 (Planear, rinde mas): «X por dia alla». Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `evaluar` index:1300.
5. Fila 18 (Planear, rinde mas): «N lugares guardados a menos de 1 h». Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `evaluar` index:1300 (`cerca`).
6. Fila 24 (Planear, para tus fechas): «Se pasa por X» (diferencia contra el presupuesto). Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `recomendar` index:1441 (`pasa`).
7. Fila 25 (Planear, para tus fechas): «a N km» en los motivos de cada destino. Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `recomendar` index:1441.
8. Fila 26 (Planear, para tus fechas): «Monto sugerido: X». Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `recomendar` index:1441 (`sugerido`).
9. Fila 29 (Planear, 3 presupuestos): Total de cada tarjeta comparativa (Economica / Equilibrada / Confort). Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `opsHTML` index:2054.
10. Fila 30 (Planear, 3 presupuestos): Insignia «Entra / Se pasa» de cada tarjeta. Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `entraOp` index:2053.
11. Fila 33 (Planear, 3 presupuestos): KPIs «por persona», «por noche», «te sobran / te faltan». Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `opsHTML` index:2054.
12. Fila 45 (Viajes): «Bajo N%» / «Subio N%» en la tarjeta. Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `precioCambio` index:1688.
13. Fila 49 (Viajes, ficha): Ruta: horas y km de la ficha guardada. Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `rutaHTML` index:2478 (sin `rutaInfo`).
14. Fila 51 (Viajes, ficha): «Total gastado» en ARS. Mostrar rango, la palabra «estimado» o semaforo con origen en la misma fila, con un test que lo pruebe sobre el HTML mostrado. Funcion: `gastosResumen` index:2914.


## Notas y huecos de la verificacion (honestidad)

- No se abrio la app ni se tomaron capturas en celular y compu: el mapa sale de leer el codigo. El criterio de aprobacion de la Fase A pide ademas capturas; **falta**.
- Los tests se asignaron buscando el nombre de la funcion en `tests/js/*.test.js`. No se leyo cada asercion, y los tests que cargan `index.html` entero (`appmontada.js`, `cargar.js`) pueden ejecutar mas funciones de las que nombran.
- Numeros de linea de `index.html` para funciones del nucleo apuntan a la copia (por ejemplo `aMoneda` en index:889); aqui se citan las de `src/nucleo.js`. Cambian con cada PR.
- Lo que no se reviso a fondo: `syncHTML` (dispositivos), `tripForm`/`placeFields` (campos de edicion), el texto de `alertas()` (hay cifras dentro de frases como «cierra seguido por nieve»), la salida de `askGo` (texto de IA), y los contadores de Google Calendar mas alla de lo visible en `gcalHTML`.
- Las cifras de `exportarOpciones` (copiar / descargar archivo de las 3 opciones, index:2019) no estan en pantalla; se dejaron afuera aunque repiten los totales de la IA.
- «Sin rango ni etiqueta» se juzgo por fila o bloque: un total dentro de una tabla cuyas filas tienen semaforo no se marco aunque el rango no se vea (fila 16). Es una decision del criterio, no una certeza de que la cifra este bien explicada.
- La fila 45 depende de que el historial mezcle «estimado al guardar» y «cotizado»: se deduce del codigo de `saveProp` (index:2531) y `bindPrecio`, no se probo con datos reales.
- Mejora fuera del alcance de la Fase A (sin marcar): `precioHTML` no tiene test y `rubroOrigen` (etiqueta que justifica la no-marca de las filas 12 a 15) tampoco; si cambia, las filas 12 a 15 pasarian a quedar sin etiqueta sin que nada falle.
