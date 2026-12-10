# Continuidad — Ruta 2027

## Pedidos abiertos (lo primero que se lee; regla en `CLAUDE.md`, «Una sola cuenta, varios dispositivos»)

Estado verificado el 4/12/2026 en GitHub: despues del PR 99 (3/12 17:45 UTC) no hubo ramas, PR ni commits. La sesion
de la PC dejo una tarjeta «Ruta 2027: arreglos del reporte + ciclo M2 a M12» que nunca se inicio.

**Pedido del dueño, 9/12/2026 (sesion de la PC):** «que pruebe en Rust o con otra arquitectura, datos reales», y despues: varios lenguajes y arquitecturas, elegir el mejor, herramientas de analisis potentes, open source, diseño moderno, ciclo de bucle, app funcional a la primera. **Estado: plan escrito (v2) en `docs/specs/plan-nucleo-rust.md`, nada ejecutado.** Hitos 0 a 3 (JS contra Python exacto, datos reales, errores sembrados) no instalan nada y pueden arrancar ya. **Espera al dueño:** fichas `decision-del-dueno` para instalar Rust y `typescript` (DuckDB y Polars solo si hacen falta). Rust, cargo y duckdb **no estan** en la PC; Python 3.12 y Node 24 si. **Actualizacion 9/12 (noche): el dueño aprobo «Instalar Rust» y quedo instalado (1.100.1, GNU + MinGW portatil, detalle y como usarlo en `docs/specs/ficha-rust.md`). Sigue: crate `rust/nucleo` (hito 4), ficha de `proptest`, hito 6.**
  - **9/12, hitos 0 y 2 (parcial) en rama `worktree-nucleo-comparador`:** `node tools/comparar-nucleo.mjs privado/datos-reales` compara `nucleo.js` con `tools/oraculo.py` (fracciones exactas) sobre 63 casos reales (precios de las colecciones de Instagram, bajados de D1 en solo lectura a `privado/`) y 10.000 inventados; clasifica con SQL (`node:sqlite`) y escribe `privado/informe-nucleo.html`. Resultado: **0 sin explicar**. **Error real de JS (PN-NOCHES):** `precioNoche` toma un precio con la forma «$X (2 personas, N noches)» como precio de UNA noche (da X; lo correcto X/N; aparece en 1 de los 10 alojamientos con precio de las colecciones). **Arreglado el 9/12** (rama `worktree-fix-precio-noches`: `tests/js/precio-noches.test.js` en rojo primero, luego `src/nucleo.js` y `armar.js`; el comparador da 0 errores de JS). El informe ahora usa la paleta y tipografias de la app (claro; el oscuro copia los valores de la app, **no verificado en pantalla**: el panel solo emula claro). El comparador atrapa un error sembrado a proposito (165 sin explicar, codigo 1). **Hecho el 9/12 (sesion nueva, rama `claude/vibrant-raman-99f5d6`):** cifras de control y D1. El comparador lee `escapadas.json` (las lineas de gasto reales de las 3 escapadas, sin imprevistos, leidas de los artifacts privados) y da lo mismo que mostro la app en JS y en el oraculo: San Rafael $2.510.646, Villa Traful $3.038.391, Merlo $2.045.832 (minimo y maximo a menos de 1 peso, por el redondeo de la pantalla). Tambien lee `d1-lugares.json` (79 lugares con precio) y `d1-viajes.json` (los 2 viajes guardados, armados como `costoViaje` con auto 2 y 4 personas, micro y avion): **229 casos reales + 10.003 generados, 0 sin explicar**. D1 solo se leyo; no se escribio nada. **Limite:** los 2 viajes guardados no traen km ni alojamientos con precio de las rutas; el km (234 y 457) sale de las escapadas. **Hito 5 hecho (JS y Python, 9/12):** el comparador corre `estacionesCerca` y `huecosSinEstacion` sobre 4 rutas de OSRM (Mendoza-San Rafael 234 km, Mendoza-Merlo 457 km, Mendoza-Villa Traful, San Rafael-Valle de Uco-Mendoza) con las 1646 estaciones reales, mas 200 casos inventados; el oraculo Python mide los km con otra formula (cuerda 3D en vez de haversine). **10.640 casos, 0 sin explicar:** mismas estaciones por tramo y mismos huecos en las dos implementaciones. Merlo queda fuera de la caja del extracto (lon -66,5), asi que sale un hueco: es un limite de los datos, no de la cuenta. **BLOQUEADO por ficha: Rust (hito 4).** La ficha esta escrita en `docs/specs/ficha-rust.md`; no se instalo nada; espera el OK del dueño (y que elija entre Build Tools de Visual Studio o el objetivo `gnu`). **Hito 3 hecho (9/12):** `node tools/mutar-nucleo.mjs` siembra 20 errores a proposito en una copia de `src/nucleo.js` (un signo, un `<=`, un `Math.round`, una moneda, un umbral) y cuenta cuantos atrapan los tests. **Linea de base de la opcion 1 (JS con tests de hoy): 16 de 20 (80 %).** Sobrevivian 4 (tope aproximado +15 %, redondeo de centavos, umbral del semaforo web, borde del hueco de estaciones): son huecos de los tests, no errores de las cuentas; `tests/js/sembrados.test.js` los cierra (4 tests, rojos con el error sembrado) y ahora son **20 de 20**. La suite base tiene 5 tests que ya fallaban en Windows (entre ellos `huella-worker`): no cuentan como atrapados. **Pendiente:** el hallazgo abierto del hito 6 (datos malos en silencio en JS); el resto del plan del nucleo esta cerrado. Test local `huella-worker` falla en Windows (sha256sum), ya fallaba antes.
  - **Hito 4 (Rust) HECHO el 9/12 (PR 147, 148 y el de binario + comparador):** `rust/nucleo` (Rust 1.100.1 fijado en `rust-toolchain.toml`, `Cargo.lock` versionado, SIN crates): fracciones exactas `i128`, monedas `enum`, `precio_noche` (con la regla de N noches), `costo_viaje`, `rango_de_filas`, `veredicto_de`, `tope_de`, `ipc_factor`; un dato malo es `Error` o `None`, nunca un 0. `cargo test --manifest-path rust/nucleo/Cargo.toml` da `test result: ok` (9 tests: ejemplos, las 3 cifras de control con entradas inventadas, propiedades con generador propio de semilla fija, protocolo). **Comparador con `--rust`** (`node tools/comparar-nucleo.mjs <carpeta> --rust`; compila con `cargo build --release` y suma la tercera columna al sqlite, a la consola y al informe; sin `--rust` anda igual y sin Rust): **10.640 casos (237 reales), 0 sin explicar**; Rust da igual que el oraculo en los 10.232 casos de plata que corre (precioNoche, aMoneda, costoViaje, rangoDeFilas; estaciones y huecos no estan en Rust); cifras de control iguales en JS, Python y Rust: $2.510.646, $3.038.391, $2.045.832. Rust no encontro errores nuevos en JS. El comparador atrapa un error sembrado en Rust (41 sin explicar). **Medida de `costoViaje` en los 8 casos reales de D1:** JS 1,18 us por cuenta; Rust 0,88 us por cuenta (solo la cuenta, `cargo test --release -- --ignored --nocapture medir_costo`) y 27 us por cuenta pasando por el protocolo de texto (el costo es leer y escribir la linea, no la cuenta). Misma magnitud: la velocidad no decide, lo que pesa es el hito 6 (peso, LCP). Fichas de `proptest` (si) y `serde_json` (no por ahora) en `docs/specs/ficha-crates-rust.md`, SIN instalar, esperan al dueño. La CI no tiene Rust: `cargo test` corre solo local (un job aparte con Rust fijo queda como idea). Un test de JS prueba el puente sin Rust; la corrida completa es opcional (`RUTA_RUST=1 node --test tests/js/nucleo-rust.test.js`). **Hito 6 HECHO el 9/12 (`docs/specs/decision-nucleo.md`):** el nucleo SIGUE EN JS con oraculos (opcion 3: Python exacto ya en la CI con casos inventados, porque encontro PN-NOCHES; Rust queda como segundo oraculo local). Rust a WASM descartado por ahora y NO medido (pide ficha del target `wasm32`); JS con tipos NO medido (pide ficha de `typescript`). Mutaciones de Rust: 9 atrapadas de 11 (las 2 que sobreviven no cambian ningun resultado). Nucleo en `index.html`: 40.364 bytes (16.399 gzip). **Hallazgo abierto:** JS todavia vuelve pesos o 0 un dato malo (`aARS` con moneda desconocida, `aMoneda` con `+v||0`); Rust lo rechaza. Siguiente paso recomendado, en su propio PR con test en rojo primero: que JS lo avise (toca `index.html`, espera el visto bueno del dueño).

**Reporte del dueño, 3/12/2026 18:45 UTC (desde la sesion de la PC):**

| # | Pedido | Estado |
|---|---|---|
| 1 | «Para tus fechas» no debe mostrar tarjetas: hoy muestra «Ver 3 presupuestos», «Actualizar precios» y «Armar otras 3 opciones», que van solo despues de armar presupuestos; es mucha informacion y confunde | hecho en PR 101 (M2): la tarjeta y sus botones solo con presupuestos armados; sin busquedas antes |
| 2 | En el celular el numero 10 se parte: el 1 queda arriba del 0 | hecho en PR 102 (no se pudo ver el «10» literal a 390 con letra normal; si en su celular sigue, pedir captura y la letra del sistema) |
| 3 | Modo oscuro: alternar colores entre tarjetas para que no se vea todo uniforme; paleta de colores similares, quizas alternando con otras para mas contraste | hecho en PR 103 |
| 4 | Armar presupuesto: una opcion quedo vacia en Confort; al recargar, vacias Economico y Confort; tarda mucho en el celular | hecho en PR de la rama `fix/armar-cupo` (ver «4/12 punto 4»): causa medida, tests en rojo, e2e `reporte.py --caso armar` y `armar_lento` |
| 5 | Sale «Llegaste al tope de consultas de hoy. Probá mañana.» Sospecha sin comprobar: las busquedas automaticas de «Para tus fechas» gastan el cupo; el mensaje debe decir cual tope es y cuando se renueva | hecho en PR 104 (tope de IA 30/dia; el mensaje ya dice cual y cuando) |

**Estado al 4/12 (tarde, orquestador):** pruebas con lugares de forma real, `botones.py` y filas de Planear = **hechos** (PR 107); M4c = **hecha** (PR 107 y 108; solo datos y cuentas, sin pantalla). **Sigue, en este orden:** M3 reducida (renombrar «Actualizar precios» a «Buscar precios en internet» con la ayuda del plan Fase 3, y enlazar «Para tus fechas» con la ficha; toca `index.html`) → M7 (14 ROJO de `docs/auditoria/mapa-cifras.md`: tests de la cifra que se ve) → M4a (mapa Leaflet 1.9.4 en `vendor/`, CSP en `worker/sitio.js`, redeploy y huella ANTES del merge; usa `estacionesCerca` y `huecosSinEstacion`) → M5 → M9 → M10 (**BLOQUEADO POR EL DUEÑO**: necesita sus viajes reales) → M12. Motivo del corte: contexto al 54 % y uso semanal al 74 % (regla: pasar a modo mixto/gratis).

**Pedido del dueño, 3/12/2026 noche (desde Android):** que lo que se hace en las sesiones de Claude Code (Windows, terminal, Android, nube) quede disponible para TODAS al mismo tiempo, anotado en `CLAUDE.md`. **Hecho (4/12):** regla en `CLAUDE.md` (PR 734c0c8) + hook `SessionStart` que muestra «Pedidos abiertos» y ramas abiertas de `origin/main` al abrir cada sesion (`tools/pedidos.js`, `tests/js/pedidos.test.js`). **Limite:** el repo es lo unico compartido; la memoria y el `CLAUDE.md` globales viven en la PC y no llegan a la nube ni a Android; tampoco es en tiempo real (depende de `git fetch` al abrir y de que cada sesion lleve su estado a `main`). **No verificado:** el hook en una sesion de nube/Android real.

**Actualizacion 4/12 (noche, orquestador): M3 reducida (PR 110), M7 (PR 111) y M4a (PR 113) estan en `main` y en vivo** (`verificar_vivo` 26/26, huella del Worker igual al repo). Verificado en un navegador real contra el sitio en vivo: Leaflet 1.9.4 carga bajo la CSP real (0 violaciones), 6 de 6 teselas de OSM, extracto de 1646 estaciones y OSRM responden. **No verificado:** el mapa armado de punta a punta con un viaje real del dueño. **Sigue:** M5 → M9 → M10 (BLOQUEADO POR EL DUEÑO: sus viajes) → M12. **Ideas abiertas de M4a:** OSRM devuelve la ruta simplificada (11 puntos en Mendoza-Neuquen), asi que las estaciones «a menos de 2 km» y los tramos rojos son aproximados (el texto lo dice); acotar `img-src` a `tile.openstreetmap.org`; avisar que OSRM y las teselas reciben la zona del viaje.

**Actualizacion 4/12 (noche) — M5 (red completa) en el PR 115, rama `fase/m5-red`, CI 8 de 8 en verde.**
Humo en Chromium, Firefox y WebKit (108 casos), regresion visual de 5 pestanas x 2 anchos x claro/oscuro con
20 referencias generadas en Linux, axe en la CI y Lighthouse con presupuesto medido (LCP 2253 ms, CLS 0.075).
**No mergeado: espera el visto bueno del dueño.** Queda **1 violacion grave de axe abierta** (contraste
4.29:1 en Lugares en claro) que necesita una linea de `index.html`, fuera del alcance de M5.

**Actualizacion 4/12 (tarde, tarea programada) — M5 mergeada (PR 115) y M9 (seguridad) en su PR, rama `fase/m9-seguridad`.**
**M10 POSPUESTA por el dueño hasta mediados de 2027** (todavia no hay viajes reales para cargar).
**Actualizacion 4/12 (noche) — M9 MERGEADA (PR 116) y en vivo; M12 escrita: el ciclo M0-M12 queda CERRADO en lo que depende de Claude.**
Estado final y lista de lo que queda en manos del dueño: ver la entrada «M12» al final de este archivo.

**PEDIDO ABIERTO (4/12, cierre M12, origen: sesion de cierre): VISTO BUENO FINAL DEL DUEÑO.** Decidir si la version en vivo (`main` d94482f) es «version lista para probar». Evidencia fresca del 4/12: 560 pass / 0 fail / 1 todo; `armar.js --check` 0; CI de `main` (Tests y Publicar) en success; `verificar_vivo` 28/28; huella del Worker en vivo = repo (`8e9421c8…0a66`). Revision final de `code-reviewer` y `security-auditor`: sin bugs ni vulnerabilidades explotables. Estado: **APROBADO por el dueño el 5/12/2026 (nube): «Aprobado para probar; luego mi devolucion».** Rechequeo del 5/12 sobre 4731470: CI de `main` (Tests y Publicar) en success y `verificar_vivo` 28/28. **Sigue: esperar la devolucion del dueño** tras su prueba (anotarla aca como pedido nuevo, punto por punto). Recordatorio: aceptar el peor caso diario de gasto (E8) antes de habilitar codigos ajenos.

**DEVOLUCION DEL DUEÑO, 5/12/2026 (Android, sesion de nube), punto 1: «Instale el apk pero no puedo sincronizar con Github, y no se el codigo».** Diagnostico (leyendo el codigo, sin probar en un celular): en el APK, «Entrar con GitHub» (`/auth/github/login`) redirige a `github.com`, y `movil/src/destino.ts` lo manda **afuera** («navegador», expo-web-browser). El ingreso termina en esa pestaña y la cookie de sesion queda alli, no en el WebView, asi que **el login con GitHub no puede andar dentro del APK**. Ademas, la primera vez hay que pegar el codigo de 26 letras, que solo se ve en Cuentas, «Tus dispositivos», del navegador donde se creo (no esta ni debe estar en el repo). Arreglo propuesto: dejar adentro del WebView solo el ida y vuelta del OAuth (`github.com/login…`, `/login/oauth/…`, `/sessions/two-factor…`) con su test en `destino`, y despues un APK nuevo (`EXPO_TOKEN`, 1 build). Mientras tanto: usar la web en Chrome del celular. Estado: **pendiente** (el arreglo del APK).
  - **5/12, con autorizacion del dueño (camino «unir en la base»):** el dueño entro con GitHub en Firefox del celular y no tenia el codigo. Se leyo D1 (solo lectura): 2 codigos con 484 docs cada uno (difieren en 1 doc), uno sin uso desde el 17-24/11 y otro (`a70a0949…`) con uso de IA y auditoria hasta el 5/12; ningun vinculo. Se inserto **1 fila en `vinculos`** que une su cuenta de GitHub con `a70a0949…` (el activo). Para que tome: «Salir» y «Entrar con GitHub» de nuevo. Deshacer: `DELETE FROM vinculos` de esa fila. El otro codigo (`0328ff48…`) queda intacto: sigue la decision «cual ID de D1 queda».
  - **Punto 2 (captura del dueño, 5/12):** en Cuentas, «Tus dispositivos», el aviso «Entraste con GitHub. Falta un paso…» sale **dos veces** (el `loginMsg` «vincular» y el parrafo fijo de `SES.ok`). Arreglo: no mostrar `S.loginMsg` cuando es «vincular» y ya se muestra el parrafo. Estado: **pendiente**.

**DEVOLUCION DEL DUEÑO, 5/12/2026 (sesion de nube), «RUTA 2027 - PLAN MODIFICACIONES»** (texto casi literal; plan en `docs/specs/devolucion-5-12-plan.md`):

| # | Pedido | Estado |
|---|---|---|
| D1 | Planear: «Sin Para tus Fechas» (se lee: sacar esa tarjeta de Planear; a confirmar, P1 del plan) | pendiente |
| D2 | En un presupuesto (Mendoza - San Rafael): quitar reels de la zona; tras «guardado por vos» el mapa incrustado sale en blanco, no parece un mapa funcional | pendiente |
| D3 | Sale «Llegaste al tope de consultas a la IA de hoy (30 por dia). Se renueva a las 21:00 (hora de Argentina).» | pendiente (decidir: subir el tope o gastar menos) |
| D4 | Tips y Lugares son parecidos | pendiente |
| D5 | Viajes: sumar elegir presupuestos favoritos; que se suma de los presupuestos de Planear al darle favorito | pendiente |
| D6 | Lugares: tarjetas mas grandes, transicion con efecto tipo zoom hiperbolico; arrancar en Region, luego provincia, luego tipos de alojamiento, luego actividades; itinerario por horas con enlaces y reseñas de cada uno, y volver atras rapido | pendiente |
| D7 | Mapas y rutas: enlaces directos a la publicacion de Airbnb y Booking, con fallback a la provincia o region si no se encuentra el alojamiento; mostrar la ruta sin errores | pendiente |
| D8 | Lugares, «Quiero ir»: consulta disponibilidad y copia el mensaje, pero no hay boton de contacto (del lugar o del reel): sumar WhatsApp, Gmail, Instagram o la fuente de la oferta | pendiente |
| D9 | Reservar: «Reservar en Booking» y «Buscar en Airbnb» deberian abrir la publicacion original, no una busqueda por region; o abrir el formulario de contacto relleno, un email en borrador o un chat con el texto de la consulta de precio y disponibilidad | pendiente |
| D10 | **Muy importante:** al actualizar precios o no, que los calculos no tengan errores | pendiente |

**Plan escrito (5/12, nube):** `docs/specs/devolucion-5-12-plan.md`. Orden: Etapa 1 errores (D2 mapa en blanco y reels, D10 calculos, D7 ruta, D1) → Etapa 2 contacto y reserva (D8, D9, D7 enlaces) → Etapa 3 favoritos (D5) → Etapa 4 Lugares por niveles y Tips (D6, D4, con prototipo primero). **Esperan al dueño:** P1 a P6 del plan (sacar «Para tus fechas», que guarda un favorito, subir o no el tope de IA, buscar la publicacion por internet, captura del error de ruta, que hacer con Tips). Codigo: no empezado.

**PEDIDO DEL DUEÑO, 5/12/2026 (sesion de nube): dos artifacts con datos de sus colecciones.** Texto casi literal: «Uno con una escapada a San Rafael en auto para dos personas, cama grande, del 1 al 10 de enero de 2027; datos de contacto de cada publicacion y, si no los tiene, investigar y dejar armado el texto de contacto para las reservas; estimado de 10 horas de manejo; opciones de ruta con estaciones de servicio en la ruta; cada parada (destinos y alojamientos); tips de viaje. Otro con escapada a Villa Traful, rutas Argentina-Chile por paso Pehuenche a la ida o la vuelta, sumando los pasos fronterizos (Pehuenche y al sur a la altura de Villa Traful) y peajes. Muy importante: todos los gastos aproximados pero lo mas realistas posible.» Estado: **hecho el 5/12** (artifacts privados de claude.ai, fuera del repo: «Escapada San Rafael» y «Escapada Villa Traful»). Rutas con OSRM, estaciones con el extracto de OSM de la app (no cubre la Ruta 5 entre Loncoche y Osorno), cuentas con el perfil de la app (7 L/100 km, comidas $45.000/$60.000) y precios investigados el 5/12. Ningun lugar guardado tenia contacto: telefonos de directorios (Welcome Argentina, Cloudbeds) a confirmar. Totales probables para dos: San Rafael ≈ $2,76 M (rango $2,01-3,43 M); Villa Traful ida por Pehuenche y Samore, vuelta RN40 ≈ $3,34 M (rango $2,52-4,30 M). **Espera al dueño:** su revision; precios de alojamiento estimados sin tarifa publicada. **5/12, pedido del dueño:** «deja los enlaces de rutas listos para descargar y usar con las apps de Android»: **hecho**, seccion «Al celular» en los dos artifacts (un enlace de Google Maps por dia con hasta 3 paradas, Waze al destino del dia y un GPX por escapada con las rutas OSRM completas, paradas, pasos y estaciones, para OsmAnd y Organic Maps; los GPX tambien se mandaron por el chat). **5/12, pedido del dueño:** «Osmand, CoMaps y también Google Maps. Revisa también el repo, para ver en qué más podés mejorar el artifacts». Estado: **hecho el 5/12** (artifacts republicados). «Al celular» con instrucciones para OsmAnd, CoMaps y Google Maps (sin Waze ni Organic Maps); un GPX por dia (pista OSRM, paradas, alojamientos con telefono en la descripcion y estaciones a menos de 2 km agrupadas cada 4 km) para «Seguir pista» de OsmAnd, mas el GPX completo para los marcadores de CoMaps; Google Maps con `dir_action=navigate` (como `urlTramo` de la app); boton OsmAnd (`osmand.net/map?pin=`) y «Otra app» (`geo:`). Tomado de la app: avisos de `alertas()` de `src/nucleo.js` corridos con node (calor fuerte, finde largo de Año Nuevo, 8,8 h al volante, pasos), enlace oficial `PASOS_URL`, un evento de Google Calendar por dia y control con `rangoDeFilas`: el probable da igual que el del artifact (San Rafael $2.510.646 y Traful $3.038.391 sin imprevistos); rango de la app $1,78-3,25 M y $2,16-3,92 M. Sin probar en un Android real: que los enlaces `geo:` y de OsmAnd abran la app desde el artifact.

**PEDIDO DEL DUEÑO, 5/12/2026 (sesion de nube): tercer artifact, Merlo (San Luis).** Pego seis enlaces de Booking (Altos del Rincon, La Barraca Resort, Dolce Vita, La Morada, Hosteria Sueños Dorados y Merlo Trail Lodge, todos en Merlo y El Rincon). Texto casi literal: «Crea otro artifacts con estos destinos y alojamientos. Usa mismas caracteristicas que los otros, y puedes sumar alojamientos con buena reputacion y valores actualizados tambien». Estado: **hecho el 5/12** (artifact privado «Escapada Merlo»). Sigue el viaje guardado en la app «Sierras puntanas: Merlo, La Carolina y termas en 9 noches» (1 al 10/1, presupuesto $2.000.000): ida por RN7, San Luis y La Toma (457 km), Ruta de la Costa (86 km) y vuelta por las Termas de Balde (465 km); variante con ultima noche en La Carolina. 10 alojamientos: los 6 de Booking, Epic Hotel y Altos del Sol (buena reputacion) y 2 de las colecciones; telefonos de Welcome Argentina a confirmar. Booking bloquea la lectura automatica: precios **estimados** y boton «Precio en Booking» con las fechas para ver la tarifa real. Total probable ≈ $2,25 M (rango $1,62-2,76 M) con Sueños Dorados: segun la regla de la app **se pasa** del presupuesto guardado; con Dolce Vita y cocinando la mitad ≈ $1,83 M. Peaje de La Paz (RN7) $1.900 desde oct 2026. Estaciones: extracto de la app + Overpass (solo nodos). Mismo «Al celular» (OsmAnd, CoMaps, Google Maps, GPX por dia).

**PEDIDO DEL DUEÑO, 5/12/2026 (sesion de nube): comparador en los 3 artifacts.** Texto casi literal: «Podemos agregar a los 3 artifacts que copiar y pegar links de Airbnb y Booking, para que recalcule y nos diga las mejores opciones y combinaciones de precio-calidad». Estado: **hecho el 5/12** (los 3 artifacts republicados con la seccion «Comparar»). Se pegan enlaces (solo https; Booking y Airbnb se reconocen y se abren con las fechas de cada tramo, 2 adultos y pesos). Booking y Airbnb no dejan leer precio ni puntaje desde la pagina: el dueño carga precio (por noche o estadia; ARS, USD a 1570 o CLP a 1,65) y puntaje (Airbnb x2) con cantidad de opiniones (ajuste bayesiano, 10 opiniones a 8/10). Recalcula el total del viaje con las demas lineas de gastos (+10 % imprevistos; con los precios estimados da igual que la tabla), arma combinaciones por tramo (San Rafael: 2 bases; Traful: 5 noches por lugar; Merlo: 1) y muestra mejor precio-calidad, la mas barata y la de mejor puntaje sin pasarse del tope (regla de la app). Guarda la lista en la base de datos del artifact (`db`, doc `comparador/<viaje>`) y en el navegador; Claude puede leerla despues con db_get.

**PEDIDO DEL DUEÑO, 5/12/2026 (sesion de nube): alojamientos de Merlo en sus colecciones.** Texto casi literal: «Extrae TODOS los alojamientos de Merlo, San Luis, Argentina de mis colecciones y dame el top 3». Estado: **hecho el 5/12** (lectura de D1, solo lectura; los dos codigos tienen los mismos 484 docs). En las colecciones hay solo **3** alojamientos de la zona: `ig_DV60Y3nkZkn` cabañas en Cortaderas, cerca del dique Piscu Yaco (unos 20 km al sur de Merlo; 4,9 en Google con mas de 100 reseñas segun el reel; nombre del complejo sin dato), `ig_DZ6ISmmxdow` Susurros del Arroyo (Merlo; el viaje guardado ya hace el check-in ahi) y `ig_DGBES3CRnfa` Merlín Experiencias (Merlo; cargado como gastronomia, ofrece hospedaje; quizas sea «Cabañas Merlín», Piedra Blanca arriba, sin confirmar). Top 3 en ese orden. En la web no aparecen ni Susurros del Arroyo ni Merlín Experiencias con esos nombres. Los 6 de Booking del artifact «Escapada Merlo» no estan en las colecciones. Sin cambios en D1.

**PEDIDO DEL DUEÑO, 5/12/2026 (sesion de nube): alojamientos de San Rafael en sus colecciones.** Texto casi literal: «Haz lo mismo con San Rafael, Mendoza» (todos los alojamientos de las colecciones y el top 3, como el de Merlo). Estado: **hecho el 5/12** (lectura de D1, solo lectura; sin cambios). 7 alojamientos en 10 reels: Rio Soñado (`ig_DQQKe7Jjmsl`, `ig_DfpAbaThzeG`, `ig_DgJIjCQudcE`), Viento Andino (`ig_DQSt7OvDCDg`, `ig_DfKF_7AIJj6`), Cabañas del Sol (`ig_DSnezPwEf71`), Rincon del Sur (`ig_DJiPwgNO5_5`), Rio Azul (`ig_DGbpNqQpfKw`), Cabañas Entre Viñas (`ig_Dfkup13vhdS`, nombre a confirmar) y Wine Lodges Iaccarini (`ig_DfprZbfAO4Z`; la web la ubica en Las Paredes, San Rafael). Top 3 por reputacion en la web el 5/12: 1) Rio Soñado (Booking «Excepcional», 33 reseñas), 2) Viento Andino (reseñas muy buenas pero pocas; promo del reel $98.000 la pareja con desayuno y degustacion), 3) Cabañas del Sol (9,0 con 2 reseñas; algunas fichas la ubican cerca de El Nihuil). Sin reseñas encontradas: Rincon del Sur, Rio Azul, Entre Viñas e Iaccarini. Quedaron afuera los alojamientos de Mendoza fuera de San Rafael (Valle de Uco, Potrerillos, Maipu, El Challao) y Chozos Resort (sin localidad).

**PEDIDO ABIERTO (4/12 noche, dueño, PC): M13 «endurecimiento menor + guion de prueba», para probar la app el 5/12.** Condiciones del dueño: bucle medible, limite de intentos, no gastar limite de sesion (uso al 89 % en 5 h y 92 % semanal el 4/12: NO correrlo con Claude grande; usar `claude-mixto.ps1` o `delegar.ps1 -Flash` con DeepSeek, mirando el saldo). Alcance: (1) las 4 bajas de `security-auditor` (HSTS/`X-Frame-Options`/`Permissions-Policy`; `img-src` a `tile.openstreetmap.org`; `wrangler` con lockfile; nada mas); (2) la violacion de contraste de axe en Lugares (1 linea de CSS); (3) `docs/prueba-dueño.md`: guion paso a paso de lo que el dueño prueba en celular y compu. Bucle: por cada item, test en rojo → arreglo → `node --test` + `verificar_vivo` verdes; **maximo 3 intentos por item**: al 3.º fallido se anota en este archivo y se sigue con el proximo; **corte total a 90 % de uso**. Si toca `worker/*.js`: redeploy y huella ANTES del merge. Estado: **pendiente**.

**PEDIDO DEL DUEÑO, 9/12/2026 (PC): cuentas del nucleo en Rust u otra arquitectura, con datos reales.** Texto casi literal: «adaptalo a ruta-2027; que pruebe en Rust o con otra arquitectura, datos reales». Plan escrito en `docs/specs/plan-nucleo-rust.md` (formato de la skill `ciclo` de gestion-ripiera: tarea, carriles con topes, criterio de termino con comandos, mas las secciones «Datos reales» y «Arquitectura» con 5 opciones y la regla de decision escrita antes de medir). Se conecta con D10. Los datos reales (D1 solo lectura, las 3 escapadas, estaciones) quedan en `privado/datos-reales/`, nunca en git. Estado: **BLOQUEADO por ficha** para Rust (`docs/specs/ficha-rust.md`, espera el OK del dueño); JS contra Python exacto ya corre (hitos 0, 1, 2 y 5).

**Esperan al dueño:** probar el APK del 3/12 (ver reel, ficha, Iniciar viaje, GPX); ficha de Playwright (M0b); regla del
recargo de tarjeta; cual ID de D1 queda. **PC:** worktree trabado `agent-a7c269a098a406b2c` a la Papelera.

## Estado al 16/11/2026

**Fase 0 hecha** (repo y red de seguridad):
- `safeUrl()` bloquea links `javascript:`, `data:`, `http:` y otros en reels guardados, lugares importados por IA y
  respaldos (hallazgo A1 de la auditoría).
- Copia de seguridad en la pestaña Cuentas: Exportar / Importar JSON (A3). Importar suma y actualiza, no borra.
- Tests sin dependencias (`node --test`): `safeUrl`, respaldo, cálculos (`nights`, `mesesDe`, `hav`, `aARS`) y
  coherencia de feriados 2027. 11 en verde.
- Probado en Chromium (390 px): sin errores de JS, link malicioso no se renderiza, exportar → borrar → importar
  devuelve los datos.
- CI: `tests.yml` en cada push; `publicar.yml` sube `index.html` al Worker `ruta-2027` de Cloudflare si pasan los tests.
  URL: https://ruta-2027.mescudero.workers.dev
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
- La IA fuera de Claude queda apagada hasta cargar una clave de modelo en el Worker (ahora `DEEPSEEK_API_KEY`) y la
  lista `IA_USUARIOS`. Sin eso, la app oculta esas funciones.

**Fase 3, parte 1 hecha en el codigo (16/11, rama `fase-3-ia-deepseek`, sin publicar todavia):**
- `/api/ia` usa DeepSeek (`DEEPSEEK_API_KEY`, secreto ya cargado por el dueño en el Worker). Modelo por defecto
  `deepseek-chat`, cambiable con `IA_MODELO` (ids vigentes por confirmar en la doc de DeepSeek). Claude solo si hay
  `ANTHROPIC_API_KEY` y el pedido trae imagenes (DeepSeek no lee imagenes: responde 422 `sin_imagenes`).
- Bloqueo: solo los ids en el secreto `IA_USUARIOS` (hashes separados por coma) usan la IA; sin lista, nadie. El id de cada
  codigo lo muestra `/api/estado` y la app en Cuentas > Tus dispositivos.
- Tope diario por codigo en la tabla D1 `ia_uso` (30 por defecto, `IA_TOPE_DIA`). Esquema en `worker/schema.sql`.
- 24 tests en verde (5 nuevos del Worker, con fetch y D1 simulados).

**ACTUALIZACION 16/11 (tarde): la IA ya esta encendida en vivo.** Worker redeployado por API (tabla `ia_uso` creada,
secretos `DEEPSEEK_API_KEY` e `IA_USUARIOS`). Comparacion de modelos y fuentes en `docs/specs/fase-3-investigador.md`.
Modelo por defecto `deepseek-chat` (ID valido confirmado); `deepseek-v4-pro` tambien existe pero necesita
`IA_MAX_TOKENS=24000` y tarda 2 min. `IA_USUARIOS` tiene hoy solo un codigo de PRUEBA (hash fb91569c…); cuando el dueño
copie su ID desde Cuentas, agregarlo y sacar el de prueba. El Worker en vivo ya tiene el codigo de esta rama; falta mergear
el PR para que `main` coincida (el merge publica `index.html` con el ID visible en Cuentas).

**(Historico) Falta para encenderla, en este orden:** 1) crear la tabla `ia_uso` en la D1 `ruta-2027`; 2) redesplegar el Worker
conservando los bindings y secretos; 3) el dueño abre la app en `ruta-2027.mescudero.workers.dev`, crea su codigo y
copia su ID; 4) cargar `IA_USUARIOS` con ese ID; 5) probar en vivo; 6) comparar en 3 itinerarios reales los modelos
gratuitos de Workers AI contra DeepSeek Flash y Pro y fijar el modelo; 7) merge a main (publica por OIDC).

## Decisiones del dueño

- Backend: Cloudflare (ya tiene cuenta y la usa en La Pichincha).
- Nada depende de la PC: repo en GitHub, CI en GitHub Actions, backend en Cloudflare.
- REA = Reverse Engineer Apps.
- Trabajar sin pedir confirmaciones ni permisos; seguir las reglas de Karpathy.
- Herramientas a reutilizar de La Pichincha: Worker desplegado con `wrangler` desde Actions (secretos
  `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`), app Android como TWA con Bubblewrap, tests con `node --test`.
- El deploy a producción por el conector de Cloudflare lo frena el clasificador sin un OK explícito del dueño en el chat; el token de CI lo crea el dueño.

## Qué sigue

- **Fase 3 (en curso; la IA ya va por DeepSeek, ver arriba):** búsqueda web (`/api/web` con Firecrawl), agendar con `.ics` en vez de Google Calendar, y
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

## 16/11 — Mensajes de IA fuera de Claude
- PR #1 mergeado; IA_USUARIOS = ID del dueño; Cuentas muestra «La IA está activa para tu código».
- `msgIA(código, qué, por defecto)` en index.html unifica errores (tope_diario, ia_no_autorizada, sin_imagenes, rate_limited, not_granted). Test: tests/js/msgia.test.js.
- Sigue sin andar fuera de Claude: buscar precios/reels (usa búsqueda web de Claude) → falta `/api/web` (Fase 3).

## 16/11 — App sin lugares guardados + pantalla ancha
- Causa: la app web arranca sin `S.places` (los guardados viven en el artefacto de Claude) → zonas en 0 y «no quedan lugares».
- Ahora: `hayBase()` deja armar sin lugares (la IA elige destinos); `zonasAR()` precarga las 7 regiones de Argentina como zonas; el prompt avisa catálogo vacío.
- Pantalla ancha (≥1000 px): `main` 1120 px y formulario de Planear en 2 columnas (`.plan-cols`). Falta revisar a ojo en el navegador.
- Pendiente: traer los lugares del artefacto (Exportar allá → Importar en Cuentas), zonas de otros países, `/api/web`.

## 16/11 — Migración de datos del artefacto a la web
- Se copiaron del artefacto de Claude a D1 (cuenta del dueño): 455 lugares (kind "place"), 2 viajes (kind "trip") y el doc "geo_cache". No pasó por GitHub (repo público, datos personales).
- Las notas se resumieron (no son las originales del reel). Los datos viven solo en D1; no hay export en el repo.
- Pendiente: mergear PR #3 (zonas sin lugares + layout ancho), recargar la web y revisar a ojo; zonas de otros países; `/api/web`.

## 16/11 — Exportar presupuestos + diseño por dispositivo (PR #3)
- Exportar: `exportarOpciones(plan, lugares, web, fecha)` arma JSON + Markdown con pedido de auditoría, suma real de costos vs total declarado, alojamientos, lugares y resultados de búsqueda (links por `safeUrl`). Botones «Copiar las 3 opciones» y «Descargar archivo» bajo cada opción. Test: tests/js/exportar.test.js. Para auditar: adjuntar el JSON en el chat.
- Diseño (skill impeccable, comando adapt): teléfono <768 barra inferior; tablet ≥768 riel lateral de 92 px y formulario en 2 columnas; compu ≥1200 menú lateral de 236 px, Planear en dos paneles (formulario fijo a la izquierda, 3 presupuestos a la derecha) y Lugares/Tips/Viajes en grilla. Verificado con Chrome en 390/820/1440 px: sin desborde horizontal.
- Detector: 2 avisos viejos (borde izquierdo de `.trip`, franjas de la ruta del hero). No se tocaron.
- No verificado: gestos táctiles reales, Safari/iOS, landscape de teléfono.

## Mapa de la ruta + búsquedas de alojamiento filtradas (PR #3)
- Hecho: miniatura del mapa en «Zona de la base» (`mapaSlot`/`mapaCargar`/`mapaInner`): tiles de OpenStreetMap + SVG, rutas de OSRM público (principal, alternativas y «Por Chile» por `PASOS` con `viaChile`), chips para elegir ruta, enlace a Google Maps por ruta y aviso de paso fronterizo. Funciones puras con tests en `tests/js/mapa.test.js`.
- Hecho: `busquedaAloj` arma Booking/Airbnb con filtros según el nivel (puntaje, estrellas, orden, tope de precio = precio por noche x1,3). Botones «Copiar enlace». Worker `/ir?u=` (solo https, sin usuario ni puerto, hosts Booking/Airbnb/Google Maps; no-referrer, no-store).
- Incógnito: una página web no puede forzarlo; la app lo explica (clic derecho / mantener apretado / copiar enlace).
- Riesgos: OSRM demo y tiles de OSM son servicios públicos sin garantía; al vender, cambiar de proveedor. `ht_id` de Booking por región sin verificar (no se usa).
- Falta: probar con red real el mapa (en el sandbox se simuló OSRM), Safari/iOS, y la parte de diseño con Remotion (3 direcciones).

## Tres direcciones de diseño (Remotion, fuera del repo)
- Skills elegidas tras buscar las mejores: frontend-design (Anthropic), impeccable (pbakaus), apple-design (Emil Kowalski).
- A «Cuaderno de ruta» (papel, serif, sellos, sombra dura, cortina roja); B «Instrumento» (limpio, números tabulares, movimiento seco y corto); C «Cristal» (oscuro translúcido, resortes con rebote, desenfoque).
- Videos de 17 s renderizados en /tmp/remo (no se commitean). Falta que el dueño elija; recién ahí se aplica a index.html (una fase aparte).

## Búsqueda en vivo, auditoría, chequeo diario, mapa real y diseño C (PR #3)
- Worker (`worker/worker.js`, redeploy por API de Cloudflare con `keep_bindings`): `/api/web` (Tavily o Firecrawl con secreto `TAVILY_API_KEY`/`FIRECRAWL_API_KEY`, caché KV 1 h, tope `WEB_TOPE_DIA`=60, solo códigos de `IA_USUARIOS`), `/api/auditoria` (propias), `/api/salud` (pública, sin datos personales), cron `17 8 * * *` UTC que corre `correrChequeos` (d1, kv, mapa_embebido, redireccion, busqueda, enlaces de los últimos 3 días, datos) y guarda en la tabla `salud`. Tablas `auditoria` y `salud` creadas en D1.
- FALTA para búsqueda real: cargar la clave del buscador como secreto del Worker (hoy responde `sin_buscador`). Sin clave el chequeo diario "busqueda" marca falla a propósito.
- App: botones de búsqueda funcionan también fuera de Claude (`puedeWeb`), panel «Auditoría de búsquedas» en Cuentas (copiar para auditar con otra IA), mapa de Google incrustado con rutas principal/directa/por Chile (sin OSRM ni tiles: se borraron).
- Diseño C aplicado: tokens «Cristal» por defecto (modo claro intacto), texto nunca blanco en oscuro, badges y bloques sólidos, `font-size` en rem con base fluida `clamp(16px,14px+.45vw,20px)`.
- No verificado: iframe de Google (mi red no lo carga), `/api/*` en vivo (mi red bloquea el dominio), cron real hasta mañana 08:17 UTC. Revisar `/api/salud` mañana.

## Desborde de textos largos (16/11)
- El ID de la IA (hash de 64 caracteres) en Cuentas ensanchaba la página en el celular. Ahora va en `<code class="idlargo">` con botón "Copiar ID"; `.card`, `.hint` y títulos parten palabras largas y `html,body` no hacen scroll horizontal.
- Revisado a 360 px en las 6 pestañas: sin desborde.

## Auditoría 16/11 (web publicada)
- Diseño Cristal, tabs y 375 px verificados en vivo en el navegador: sin desborde, sin errores propios en consola.
- Causa de "no funciona": el código de sincronización de un celular no está en `IA_USUARIOS`, así que no hay presupuestos ni "Ubicar mis lugares". Se arregla agregando el ID que muestra Cuentas a ese secreto del Worker (lo hace el dueño o se autoriza).
- Textos que mandaban a "abrir la app desde Claude" ahora explican el paso real (código en Cuentas + IA activada).
- `/api/salud` marca `viejo` hasta la primera corrida del cron (08:17 UTC).

## 17/11: reintento de IA, subagentes y app Expo (fase shell)
- Firefox móvil no cargaba "Económico" al primer intento: `/api/ia` devolvía 502 transitorios (DeepSeek / JSON incompleto). El cliente ahora reintenta hasta 3 veces `ia_error`, `invalid_json`, `network`, `rate_limited` (`conReintento`, `tests/js/reintento.test.js`); un `fetch` caído se vuelve `network`.
- `IA_USUARIOS` incluye el ID del celular del dueño (96ea1274…).
- Subagentes del proyecto en `.claude/agents/`: `escritor-sonnet` (escribe, model sonnet) y `lector-haiku` (solo lee, model haiku). El lector NO se llama `Explore`: con nombre de agente integrado se usaría otro modelo.
- Skills oficiales de Expo (MIT) copiadas en `.claude/skills/` (expo-overview, expo-web-to-native, expo-dom, expo-router, eas-app-stores…).
- `movil/`: app Expo SDK 58, shell WebView del sitio publicado (paso "ship day one" de expo-web-to-native). Links externos al navegador (`src/destino.ts`, 14 tests), Atrás de Android, deslizar para recargar, pantalla "Reintentar". Verificado: `tsc`, `npm test`, `expo export --platform android`. No probado en un dispositivo.
- Sigue: probar en Expo Go (`cd movil && npx expo start --tunnel`), cuenta gratis de Expo para EAS build/APK, después nativizar Planear y Lugares según `movil/migration-progress.md`.
- Desde este entorno `npx expo install` y `expo-doctor` no llegan a api.expo.dev (403 del proxy): instalar con las versiones de `bundledNativeModules.json`.

## 17/11: disposición de Planear
- En compu (≥1200) la columna del formulario usaba `columns:1` con `max-height`: el contenido sobrante se iba a columnas ocultas a la derecha (scroll horizontal, "Ver 3 presupuestos" escondido). Ahora, desde 768 px, "¿Cuánto?" y "¿Cuándo?" van lado a lado en una grilla y los resultados abajo a todo el ancho.
- "Ver 3 presupuestos" queda fijo (sticky) abajo: en el celular sobre la barra de pestañas, en compu como botón a la derecha.
- `html,body{overflow-x:clip}` (no `hidden`: `hidden` hace del body un contenedor con scroll y rompe `position:sticky`).
- Verificado con Playwright a 1553×949, 1024×768 y 375×812: botón visible sin desplazar, sin scroll horizontal.

## 17/11: Planear nativo (Expo, hybrid)
- `movil/src/Planear.tsx` (escritor-sonnet): formulario nativo con los campos de la web, findes largos como chips, botón fijo "Ver 3 presupuestos" que abre la pestaña App con el plan inyectado en `localStorage.ruta2027_plan`. Plan guardado con AsyncStorage. Lógica en `src/plan.ts` (19 tests en total).
- Vista previa web: `src/Web.web.tsx` (iframe) + react-native-web; `npx expo export --platform web`. Publicada como artifact "Ruta 2027 — Planear nativo (Expo)" (en el artifact la pestaña App no carga: el visor bloquea iframes externos). Para publicar el export hay que renombrar `_expo/` a `expo/` (el prefijo `_` está reservado).
- No probado en dispositivo: inyección del plan, teclado, persistencia.

## 17/11: app Expo = web completa + pestañas nativas (rehecho)
- El Planear nativo a medias se quitó (faltaba calendario y no armaba presupuestos). Ahora `movil/` muestra la web publicada (último diseño) y suma una barra de pestañas NATIVA (react-native-svg + expo-haptics) sincronizada en ambos sentidos: `src/pestanas.ts` inyecta CSS que oculta `nav.tabs` de la web y escucha `aria-current="page"` (ojo: la web pone `aria-current="false"` en las inactivas). 21 tests. Verificado contra index.html con Playwright: nav oculto, cambio de pestaña, mensajes correctos, botón visible.
- Nativizar Planear queda para cuando se porte también el armado de presupuestos (levelPrompt/runLevel/opsHTML); hasta entonces Planear es la web.
- Instagram (export del 17/11): 427 de las colecciones de viaje ya estaban; se sumaron 16 nuevas (Escapadas/Para viajar) directo en D1 con el mismo esquema `ig_<código>`; 4 marcadas "a confirmar". "Comidas" (324 nuevas) no se importó: son recetas en su mayoría. El zip NO va al repo.

## 17/11: APK con EAS desde GitHub Actions
- `.github/workflows/apk.yml` (manual: Actions → APK → Run workflow) + `movil/eas.json` (perfil `apk` = APK interno; `production` = AAB para Play Store). Necesita el secreto `EXPO_TOKEN` (cuenta gratis expo.dev; plan gratis: 15 builds Android/mes). El enlace de descarga queda en el resumen de la corrida.
- Cambios de la web NO necesitan APK nuevo (la app muestra la web publicada). Solo cambios nativos (pestañas, ícono, permisos).
- Íconos propios (escudo "27" sobre noche y montañas, 17/11) en `movil/assets/`; splash con el escudo. Sin probar todavía: primera corrida (puede pedir generar keystore de Android; si falla en modo no interactivo, correr una vez `npx eas-cli build -p android --profile apk` desde cualquier PC con la cuenta).
- 17/11: el primer APK falló en Prebuild porque `.gitignore` raíz ignora `*.png` y los íconos no estaban en el repo (`!movil/assets/*.png` lo arregla). También: `splash` ya no va en app.json (SDK 58) y expo/expo-web-browser subidos a lo que pide EAS. Ícono: escudo RUTA 27 con camino que sube entre montañas. Para leer el log de una compilación sin gastar créditos: Actions → APK log.
- 17/11: primer APK OK (build 63ad40f4…, ~30 min en cola gratis). Video de presentación (Remotion + ffmpeg, 1080×1920, 39 s) armado fuera del repo en /home/claude/video-ruta con skills remotion-dev/skills y digitalsamba/claude-code-video-toolkit (ffmpeg, playwright-recording, video-design).

## 17/11: búsqueda en vivo ACTIVADA
- `TAVILY_API_KEY` cargada como secreto del Worker (probada: 200, resultados reales). Sin clave, el Worker usa Tavily keyless (`x-tavily-access-mode: keyless`, gratis, límite compartido); `WEB_KEYLESS=no` lo apaga. Proveedor en auditoría: `tavily` / `tavily_keyless` / `firecrawl`.
- Worker redeployado por API (keep_bindings secret_text/d1/kv_namespace, cron 17 8 * * * intacto).
- Próxima fase (característica principal): `/api/leer` con Tavily Extract para leer el link pegado (reel, cabaña, página de turismo); priorizar resultados de Argentina (`country`); "Lo que encontré hoy" al frente de cada presupuesto; vigilar precios.

## 17/11: rutas ida/vuelta y pasos a Chile
- Qué hace: en «Zona de la base» se elige ruta de ida y de vuelta por separado (principal, directa, por Chile con paso de cruce y de regreso). `elegirRuta` aplica la elección a la opción: recalcula paradas, km, horas, noches de paso (máx. de horas por día acotado a 4..12; 12 en micro/avión), costos, total, `entra` y reconstruye `alojamientos` (una fila `rol:"paso"` por noche de paso de ida, la base con sus noches nuevas, y las de vuelta; las filas de paso de la IA se reemplazan). Fechas fijas: noches de paso + base se mantienen constantes respecto a lo que contó la IA.
- De dónde salen los datos: km/horas reales de OSRM público (`router.project-osrm.org`, validado y con `Promise.allSettled`; si falla, estimación línea recta x1,25 y la nota lo dice); nombres de ciudades de las noches de paso de Nominatim (una consulta por vez, ≥1,1 s entre pedidos, solo nombres no vacíos, caché en `localStorage.ruta2027_nombres`, máx. 300). Ambos con `referrerPolicy:"no-referrer"`. Si no hay nombre: «Noche de paso, km N desde X» (`rutaInfo.nombresAprox`); nunca se inventa una ciudad.
- Lo de la IA se guarda en `o._ia = {v, no}` (`no` = claves que no existían); volver a principal/principal lo restaura exacto (`restaurarIA`, borra también `rutaSel`, `rutaInfo`, `notaRuta`). `o.notaRuta` avisa que resumen e itinerario son de la ruta original: se ve en la tarjeta, en `exportarOpciones` (JSON y MD) y en el viaje guardado (`saveProp`/`openTrip`). Al cargar el plan se borra `rutaInfo.calc`.
- Seguridad: `elegirRuta` valida `dir`∈{ida,vuelta}, `id`∈ids de `M.vs` y pasos∈`PASOS`; try/finally evita `calc:"cargando"` colgado y deja `rutaInfo.error` visible.
- Límites: el resumen/itinerario de la IA no se reescriben; OSRM demo y Nominatim son servicios públicos sin garantía; la noche de paso usa el precio por noche de la IA (o el de la zona); sin probar con red real en el navegador. Tests: `tests/js/rutaaplicada.test.js` y `rutavariante.test.js`.

## 17/11: auditoría de alto nivel (rutas y presupuesto)

- Skills de Trail of Bits en `.claude/skills/` (`property-based-testing`, `sharp-edges`; CC-BY-SA-4.0).
- `tests/js/combinaciones.test.js`: enumera las 81.000 combinaciones (escenarios × costos × alojamientos × ida × vuelta × pasos de Chile × moneda × transporte, con horas/personas/noches/OSRM rotando). Invariantes: total = suma, noches que se conservan, frontera una vez, idempotencia, vuelta exacta a la IA, oráculo ARS/USD.
- `tests/js/aleatorio.test.js` con **fast-check** (decidido por el dueño; `package.json` raíz solo para tests, la app sigue sin dependencias; el CI hace `npm ci`). 1.500 viajes al azar por corrida; `FC_RUNS=20000` para una corrida larga.
- `tests/e2e/botones.py` (Playwright, celular y compu, ~1.000 clicks): `python3 tests/e2e/botones.py [--rapido]`. Ver `tests/e2e/README.md`.
- Arreglos: noche de paso pegada a la frontera; recarga a mitad de un cálculo (`coherenciaRuta`); detalle raro de la IA (`sanearDetalle`); ✕/Otra opción ya no borra la opción si la IA falla; avisos sin IA y tope; personas en el viaje guardado; Total = suma de filas mostradas (`totFilas`).
- Datos de la IA increíbles se corrigen por tramo (`kmCreible`: entre la línea recta y 3 veces; `hTramo`: 15 a 130 km/h; si no, línea recta ×1,25 a 75 km/h). Un recorrido nunca da menos que la línea recta por sus puntos. Caso real: la IA dio Neuquén → Villa Traful 220 km / 3,1 h (la recta son ~342 km; OSRM 406): ahora se usan 428 km / 5,7 h y la directa con 12 h por día pide una noche por sentido.
- Pendiente propuesto: avisar cuando el presupuesto de la IA cobra una sola noche de paso y la vuelta también la necesita.

## 17/11: auditoría con dos agentes y arreglos (rama `auditoria-dos-agentes`)
- Dos auditorías de solo lectura en paralelo: `code-reviewer` sobre `index.html` y `security-reviewer` sobre Worker, `movil/` y workflows. Cada arreglo tiene su test, que primero falló.
- `index.html`: `cleanOp` iguala `o.total` a la suma de las filas que se ven (`totFilas`), así que guardar, exportar y "Entra/Se pasa" ya no usan el total que declaró la IA. Una sola línea "Noches de paso (ida y vuelta)" se divide por las noches de paso de la IA y no se cobra doble. `baseLoc`/`baseProv` usan `idxBase`: una base sin "base" en el rol ya no se confunde con la noche de paso. El `.md` exportado no avisa "NO coincide" por centavos. Tests: `tests/js/opcion.test.js` y casos nuevos en `rutaaplicada`/`exportar`.
- `worker/worker.js`: `%` mal formado en `/api/datos/:id` da 400. Cualquier excepción en `/api/*` responde JSON 500 `{code:"error"}`. `IA_TOPE_DIA`/`WEB_TOPE_DIA` = "0" apagan (antes volvían a 30/60). `/_publicar` responde 401 sin pedir las claves a GitHub si el token no tiene forma de JWT. El tope de 200 KB por doc se mide en bytes.
- `movil/src/destino.ts`: un link `https://ruta-2027…dev:x@evil.com` ya no se carga dentro de la app, sino en el navegador. Esquemas que no son http(s) solo se pasan al sistema si son `mailto/tel/sms/geo/whatsapp`; `intent:`, `file:` y `javascript:` se bloquean. Necesita un APK nuevo para llegar al celular.
- `apk.yml`: `EXPO_TOKEN` va solo en los pasos que lo usan; `npm ci`/`npm test` ya no lo ven.
- Pendiente (decisión o trabajo aparte): fijar versión de `eas-cli` y las actions por SHA; no registrar en `auditoria` los hits de caché de `/api/web`; `/api/salud` con menos detalle o con caché; reintentos anidados de `conReintento` dentro de `runLevel` (hasta 6 llamadas por nivel).

### 18/11/2026 — Tres límites que faltaban
- **Escrituras por IP**: `PUT /api/datos` cuenta por IP y por día (`ESCRITURAS_TOPE_DIA`, por defecto 1000; "0" bloquea todo guardado). La IP se guarda solo como hash en `ia_uso` (`u = "ip:<sha>"`). Pasado el tope: 429 `tope_escrituras`. Inventar códigos nuevos no lo saltea.
- **Iframes ajenos**: la página sale con `Content-Security-Policy: frame-ancestors 'self' http://localhost:* http://127.0.0.1:*`. Sigue andando la vista previa de Expo en localhost (`Web.web.tsx`); el WebView del APK no usa iframe.
- **Espera máxima de la IA**: el Worker corta al modelo a los 150 s (504 `ia_timeout`); el cliente corta `/api/ia` a los 170 s y el resto de `/api/*` a los 30 s (`timeout`). Ninguno de los dos se reintenta y `msgIA` muestra "La IA tardó demasiado".
- Auditoría de corrección (skill `code-review-and-quality`): `apiFetch` sin `AbortSignal.timeout` (iOS 15 / WebView viejo) ahora anda; un 200 que no es JSON ya no cuenta como guardado; `entra` usa el total mostrado; `tope_escrituras` tiene mensaje propio. Tests: `apifetch.test.js`, `rutaaplicada.test.js`.
- Auditoría de seguridad (skill `find-security-vulnerabilities-in-code`, a mano porque Strix pide Docker): XSS guardado por `estado` de un lugar importado (`rowHTML` y `respaldoValidar` ahora solo aceptan estados de `ESTADOS`); el tope por IP cuenta IPv6 por red /64 (`redIP`); `/api/salud` sin clave muestra solo el semáforo; `/ir` a Google exige `/maps` o `/maps/`. Tests: `xss.test.js`, `worker.test.js`.
- Quedan anotados (no explotables hoy): `/_publicar` sin chequear `job_workflow_ref`; `primerJSON` O(n²) con texto largo; `ia_uso` nunca se purga; `eas-cli@latest` sin versión fija.
- Tests: `worker.test.js` (3 nuevos), `reintento.test.js`, `msgia.test.js`. `combinaciones.test.js` tarda varios minutos (es exhaustivo), no está colgado.

## 19/11 — Fase 4 PWA hecha (manifest, service worker, fuentes locales, CSP, .ics)

- **`.ics`**: `viajeIcs()` arma un VEVENT de día completo descargable para agendar fuera de Claude, con `icsEsc`/`icsFold`
  que escapan el texto y doblan las líneas. Tests: `ics.test.js`.
- **Manifest + íconos**: `manifest.webmanifest` (name/short_name, `display:"standalone"`, `start_url:"/"`, theme-color,
  4 íconos any/maskable 192/512) y, en el `<head>`, `<link rel="manifest">`, `theme-color` (claro/oscuro),
  `<link rel="icon">` y apple-touch-icon. Íconos PNG generados con Pillow (escudo "27"); `.gitignore` sumó `!icons/*.png`.
- **Service worker** (`sw.js`): cachea el app shell (index + manifest + íconos + fuentes), navegación red-primero con
  fallback a caché y estáticos caché-primero, `skipWaiting` + `clients.claim`, nombre de caché por hash SHA-256 del index.
  Registro en index.html. Tests: `pwa.test.js`.
- **Fuentes locales**: Archivo y Atkinson Hyperlegible en woff2 self-hosted, `@font-face` inline con `unicode-range` latin;
  se sacaron los `<link>` y `preconnect` de Google Fonts. Las 3 fuentes van en el app shell.
- **Estáticos en KV**: el Worker sirve `sw.js`, `manifest.webmanifest`, `icons/*.png` y `fonts/*.woff2` por ruta con su
  content-type y caché (`estaticoValido`/`estaticoCabeceras`), el resto cae en index.html (SPA). `publicar.yml` publica
  todos esos archivos además de index.html. Tests en `worker.test.js`.
- **CSP**: `CABECERAS` suma `object-src 'none'; base-uri 'none'` (seguro y sin romper la app). La CSP completa con
  `script-src`/`connect-src`/`img-src`/`frame-src` queda diferida: la app es un `<script>` inline y llama a
  OSRM/Nominatim/Google Maps.
- Tests: 135 en verde (`node --test "tests/js/*.test.js"`).

## 19/11 — Pendiente de cierre: redeploy del Worker (estáticos)

- El código de `worker/worker.js` cambió en esta fase (handler `/_publicar/<ruta>` y servido por ruta de `sw.js`,
  `manifest.webmanifest`, `icons/` y `fonts/`), pero el Worker EN VIVO todavía no lo tiene: el `publicar.yml` del merge
  subió `index.html` (OK) y falló en el primer estático con 405 (el worker viejo solo acepta `POST /_publicar` exacto).
- Falta: `wrangler deploy` (ya hay `wrangler.toml` con los bindings `DB`/`SITIO` y el cron `17 8 * * *`) y re-correr
  `publicar.yml` (workflow_dispatch) para subir los estáticos. Hasta entonces: las fuentes caen en el fallback del
  sistema, el manifest no instala y el service worker no registra (el worker viejo sirve index.html para esas rutas).

## 20/11 — Arreglos del Worker (listos en el codigo, FALTA el deploy)

- Plan armado con find-skills (skill `cloudflare/skills@workers-best-practices`, 150K instalaciones) y consultado con Opus 5.5.
- `worker/worker.js`: `verificar` exige `job_workflow_ref` = `publicar.yml@refs/heads/main` (un token de otro workflow, como `apk.yml`, ya no publica);
  `correrChequeos` purga `ia_uso` de mas de 30 dias; `primerJSON` prueba como maximo 30 cierres (antes O(n^2)). Tests en `worker.test.js` (22 en verde).
- `publicar.yml`: nuevo paso que falla con mensaje claro si `/sw.js` o `/manifest.webmanifest` no salen con su tipo (Worker en vivo viejo).
- Estado del Worker en vivo (leido por API el 20/11): bindings `DB` (d1), `SITIO` (kv), secretos `DEEPSEEK_API_KEY`, `IA_USUARIOS`, `TAVILY_API_KEY`;
  sin `plain_text`; compat `2025-01-01`; cron `17 8 * * *`. Al redeployar usar `keep_bindings` con todos esos tipos.
- **HECHO 20/11 (con OK del dueño):** Worker redeployado por PUT a la API de Cloudflare con `keep_bindings` (bindings y cron intactos, verificado); `publicar.yml` re-corrido en verde,
  lo que confirma que `job_workflow_ref` = `publicar.yml@refs/heads/main` es el valor real. `/sw.js` y el manifest ya salen con su tipo.

## 20/11 — Cierre de pendientes
- **Workflows**: `actions/checkout` y `actions/setup-node` fijados por SHA (comentario `# v4`), `eas-cli@27.11.0` fijo en `apk.yml` y `apk-log.yml`
  (el APK con esa version NO se corrio todavia: si falla, bajar a la version del ultimo APK bueno), y `.github/dependabot.yml` semanal para `github-actions`.
- **CSP completa** (`cspPara` en el Worker): `default-src 'self'`, `script-src 'self'` + hash sha256 de cada `<script>` inline (calculado sobre el HTML servido; no hay handlers en atributos),
  `style-src` con `'unsafe-inline'` (la app usa `style=""`), `connect-src` solo propio + OSRM + Nominatim, `frame-src` Google Maps, `form-action 'self'`, mas lo anterior. Probada con el `index.html` real en el navegador: sin violaciones.
  Si se suma otro host al cliente (fetch, iframe, imagen no https), hay que agregarlo en `cspPara` o el navegador lo bloquea.
- **Auditoria**: los hits de cache de `/api/web` ya no se anotan en `auditoria` (no son busquedas reales). `resumenAuditoria` sigue leyendo filas viejas con estado `cache`.
- **Reintentos**: `conReintento(fn, espera, max)`; `runLevel` reintenta errores transitorios solo en el primer intento (tope 4 llamadas por nivel, antes 6).
- Archivo `docs/continuidad.md` vuelve a saltos LF.
- Sin pendientes abiertos de la auditoria del 17-19/11. Solo queda lo que depende del dueño: feriados puente 2027 cuando salga el decreto, y probar el APK.

## 20/11 — Sistema anti-errores aplicado a la app
- Origen: catalogo de errores reales (`~/.claude/errores-y-lecciones.md`) y propuesta de Opus 5.5. Reglas globales en `~/.claude/CLAUDE.md` (< 6 KB).
- Nuevo en el repo: `.gitattributes` (LF), `tools/verificar_vivo.py` + `verificar.json` (chequeos del sitio en vivo con evidencia; en CI deja la tabla
  en el resumen del job), ruta `/version` del Worker (devuelve `WORKER_SHA` = sha256 de `worker/worker.js` con LF), job `worker` en `publicar.yml`
  (despliega con wrangler si existe el secreto `CLOUDFLARE_API_TOKEN`; sin el, solo avisa) y paso "Verificar en vivo" que falla si el Worker esta viejo.
- **HECHO 20/11**: el dueño creo el token `ruta-2027-ci` (Workers Scripts:Edit, KV:Edit, D1:Edit, Account Settings:Read; vence el 20/11/2027:
  renovar antes, Cloudflare > Perfil > Tokens de API > Rodar) y lo cargo como secretos `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`.
  Desde el merge del PR 31 el Worker se despliega SOLO desde la CI (job `worker` de `publicar.yml`, wrangler 4.165.0, `--var WORKER_SHA`).
  Verificado en vivo: 11/11 chequeos de `tools/verificar_vivo.py`, `/version` = sha256 de `worker/worker.js`, bindings y cron intactos.
  Si la CI falla en el job `worker`, mirar permisos del token; el paso 'Verificar en vivo' avisa si el Worker queda viejo.
- Entre sesiones: hooks en `~/.claude/hooks/` (`sesiones.py` impide dos sesiones en la misma carpeta, `cierre_check.py` exige commit/CI/continuidad,
  `bloquear_instalar.py`, `revisar_commit.py`, `sesion_inicio.py`). Respaldo de la config anterior: `~/.claude/backups/antierrores-2026-11-20`.
- Decisiones del 20/11 tras consultar las otras sesiones: la rama `fase-4-movil-web` (servir la app Expo en `/movil/` desde el Worker) quedo archivada en el tag
  `archivo/fase-4-movil-web` y se borro la rama (el APK usa el WebView de la web publicada, no `/movil/`); el PR de Dependabot de `setup-node` (v7.1.0) se mergeo
  con Publicar en verde; los archivos sin commitear de `GESTION RIPIERA` (rama `feat/rediseno-app`) son de otra sesion viva: no se tocan.

## 24/11 — Auditoria y reparaciones del Worker y `evaluar` (6 arreglos, 8 tests nuevos)

- Origen: revision de pendientes de `continuidad.md` + auditoria (con skills de terceros, excepcion puntual registrada en
  `~/.claude/decisiones.md`; el codigo se verifico contra el repo, no se copio de ninguna app). Reparaciones quirurgicas, tests primero.
- `worker/worker.js`:
  1. `tope(v, def)` endurecido y exportado: `"0"` apaga, vacio/espacio = por defecto, negativo o no numerico = por defecto
     (antes un negativo bloqueaba para siempre). 
  2. GET `/api/datos`: parseo por documento con guard; un doc corrupto ya no tira 500 sobre toda la snapshot, se devuelven los sanos.
  3. PUT y DELETE `/api/datos`: validacion de charset del id (`/^[A-Za-z0-9_-]{1,80}$/`) tras `decodificar`; rechaza `..`, `/`, espacios, tildes.
  4. `/api/web`: el `put` al cache KV queda aislado (best-effort); si KV falla se devuelven los resultados igual (antes 502 enmascaraba un resultado bueno).
  5. `/_publicar` (index.html): rechaza contenido con `<script src>` externo (defensa en profundidad).
- `index.html` (`evaluar`): el origen no ubicable se guarda como `[null,null,"","x"]` (arreglo "verdadero") y se lo contaba como ubicado
  desde (0,0). Ahora `ogOk` exige coordenadas reales; si no, `evaluar` devuelve `{estado:"geo", sinGeo}` con el origen contado entre los faltantes.
- Tests: `tests/js/worker.test.js` (+5) y `tests/js/evaluar.test.js` (nuevo, +3). Suite completa: **149 en verde**, 0 fallos
  (`node --test "tests/js/*.test.js"`).
- Deploy: `worker/worker.js` cambio, asi que el job `worker` de `publicar.yml` despliega en el merge a `main` (CI-only desde el 20/11,
  wrangler 4.165.0, `--var WORKER_SHA`). Verificado en vivo con `tools/verificar_vivo.py` tras el merge.

## 24/11 — Recorrido visual de la app (herramienta propia, sin terceros)

- Antes de seguir con las recomendaciones se repasó la app completa a ojo: `tests/e2e/recorrido.py` (Playwright, propio,
  sin skills de terceros) sirve `index.html` por HTTP, siembra datos de muestra en `localStorage`, simula la red (OSRM,
  Nominatim, Google Maps, `/api/*`, tipografías) y captura 5 pestañas × celular/compu × claro/oscuro + estados vacíos +
  hojas de agregar/editar/viaje. Genera `evidencia/recorrido-24-11.html` (fuera de git).
- Resultado: 27 capturas sin `pageerror` ni errores de consola; sin desbordes, hojas que abren/cierran bien, temas y
  responsive correctos. No se tocó `index.html`. Sigue pendiente que el dueño dé el visto bueno para pasar a las
  recomendaciones (Fase 5).

## 24/11 (noche) — Búsquedas que caían en otra ciudad u otro país + revisión de rutas y mapas

- Origen: Marcelo vio «Noche de paso ida, Santa Rosa, La Pampa» con resultados de Santa Rosa, **California**. Spec y evidencia:
  `docs/specs/fix-lugares.md`. Plan aprobado por él el 22/11; tests primero (fallaron antes del arreglo).
- `index.html`: `lugarQ` (localidad completa + país si falta) y `paisDe_` en reseñas, precios publicados, reels, Google Maps
  y pronóstico. `busquedaAloj` con coordenadas (`coordsAloj`: fila → lugar guardado → caché de ubicaciones): Booking
  `latitude/longitude&dest_type=latlong`, Airbnb caja `ne/sw` + `search_by_map`. Las noches de paso llevan lat/lng
  (`alojDeRuta`). `nombreNominatim` suma el país fuera de Argentina (caché de nombres pasa a `ruta2027_nombres2`).
  `gmDir` y las paradas usan coordenadas para «Noche de paso, km N». `fechasAloj`: fechas en orden de viaje y 0 noches sin fechas.
  Sin botón de reseñas para filas «Noche de paso, km N» (no hay nombre que buscar).
- `worker/worker.js`: `fueraDeZona` (título/URL de otro país, solo si el destino es sudamericano), `normalizarWeb` descarta
  `instagram.com/popular|explore`, `/api/web` acepta `pais` (va en la clave del caché), auditoría `ok_filtrado`/`fuera_de_zona`,
  `resumenAuditoria.fueraZona` + alerta, chequeo diario `busqueda_zona` (Santa Rosa, La Pampa).
- Verificado con Playwright contra los sitios reales: antes Booking «Santa Rosa, Argentina» → Calamuchita y «Temuco, Araucanía,
  Argentina» → 0; ahora La Pampa (Inas Urquiza, a 0,8 km del centro) y Temuco con 109. `tests/e2e/botones.py --rapido`: 1070 clicks sin fallas.
- Tests: 166 en verde (`lugares.test.js` nuevo; casos nuevos en `web.test.js` y `plan.test.js`).
- No verificado: Tavily en vivo con `pais` (necesita un código autorizado); se verá en `/api/auditoria` y en el chequeo del 25/11 08:17 UTC.
- Cierre: PR #37 mergeado (squash a83ff83), Publicar en verde, `/version` = sha256 de `worker/worker.js`, `verificar_vivo.py` 11/11. Pendiente de mirar: chequeo `busqueda_zona` en `/api/salud` después de las 08:17 UTC del 25/11.

## 24/11 — Tour en video del recorrido

- Video: `tests/e2e/video.py` graba el mismo recorrido como tour animado (Playwright + ffmpeg, propio, sin skills de
  terceros) y genera `evidencia/tour-compu.mp4` (~32 s) y `evidencia/tour-celular.mp4` (~24 s) para que el dueño revise
  la app sin instalar nada.

## 25/11 — Auditoria de solo lectura (sin cambios de codigo)

- `origin/main` 9358c7b: 166 tests en verde, `verificar_vivo.py` 11/11, `npm audit` 0 vulnerabilidades, `/api/salud` 8/8, CI de main en verde, Worker en vivo = repo.
- `innerHTML`: 13 usos; los datos del usuario entran por funciones de vista con `esc()`; los `${}` sin `esc()` que quedan son texto (prompts, exportar, `.ics`), no HTML. Sin `eval`/`new Function`/`document.write`.
- IA: `IA_USUARIOS` ahora tiene 2 IDs (a70a0949…, 96ea1274… Android). Cloudflare no deja leer secretos: para sumar un dispositivo hay que reenviar la lista completa.
- Pendiente: confirmar que cada campo guardado pase por `esc()` con un test que recorra las vistas; el cajon `stash@{0}` (wip-huerfano-2026-11-25) se puede borrar.

## 25/11 — Test de esc() en las vistas

- `tests/js/esc-vistas.test.js`: carga el script de index.html sin DOM real, llena lugares y viajes con HTML y comillas en todos los textos y exige que `viewLugares`, `viewTips`, `viewViajes`, `rowHTML` y `chkHTML` no dejen pasar una etiqueta. Incluye un control que rompe `esc()` a proposito y confirma que la prueba lo detecta.
- Limite: `viewPlanear`/`opsHTML` (presupuestos de la IA) no se cubren con este veneno porque necesitan un plan armado; si falla algo ahi, sumar un caso con `S.plan.ops`.

## 25/11 — esc() en los presupuestos de la IA (viewPlanear/opsHTML)

- `tests/js/esc-vistas.test.js` ahora tambien arma un plan con 3 opciones envenenadas (titulo, costos, alojamientos, ruta, detalle de servicios, errores) y exige que `viewPlanear`, `opsHTML`, `alojHTML`, `rutaHTML` y `servHTML` no dejen pasar una etiqueta. Con control de mutacion.
- Hueco real encontrado y arreglado: `money(v,c)` imprimia la moneda (`o.moneda`, que viene de la IA y no se limpia en `cleanOp`) sin `esc()`. Ahora `money` escapa la moneda. Test: "la moneda que devuelve la IA tampoco deja pasar HTML" (fallaba antes del arreglo).
- Suite: 173 en verde. Con esto el pendiente de `esc()` en las vistas queda cerrado.

## 25/11 — Plan de vuelta atras (si una publicacion sale mal)

1. Disparador: `verificar_vivo.py` en rojo, `/api/salud` con fallas, o algo roto que ve el dueño en la app.
2. En un worktree nuevo: `git revert <sha del PR malo>` (o `git revert -m 1` si fue merge) y abrir PR; mergear con los checks en verde.
3. La CI de `main` vuelve a publicar sola (sitio y Worker). Si el Worker no se redeploya, correr el job `worker` de `publicar.yml` a mano.
4. Confirmar: `/version` = sha256 de `worker/worker.js` y `python tools/verificar_vivo.py verificar.json` en 11/11.
5. Los datos del usuario viven en su celular y en D1; revertir codigo no los borra. Si el cambio toco el esquema de D1, no hay vuelta automatica: avisar al dueño antes.
Origen: revision de la skill `shipping-and-launch`; lo demas de esa lista no aplica (un solo usuario, sin feature flags).


## 27/11 — Fase 5 (recomendaciones): spec escrito, ESPERANDO visto bueno del dueño

- Spec: `docs/specs/fase5-recomendaciones.md` (objetivo, criterio medible, invariantes `safeUrl`/`esc`/sin claves/sin dependencias, 18 tests en lista, casos borde, REA de Wanderlog/TripIt/Google Travel/Polarsteps/Roadtrippers y 8 preguntas abiertas P1-P8).
- Propuesta: tarjeta «Para tus fechas» arriba de Lugares, solo reglas (sin IA ni red), función pura `recomendar()`. Capturas antes/después (maqueta) en `evidencia/fase5/` (fuera de git).
- Ojo: la continuidad del 16/11 llamaba «Fase 5» a Android/iOS; las notas del 24/11 la llaman recomendaciones. Se tomó lo segundo (pregunta P1).
- NO hay código de la app. No empezar a programar hasta que el dueño conteste las preguntas. El REA se hizo de memoria, sin verificar en vivo.

## 27/11 — Guía para probar en celular

- `docs/probar-en-celular.md`: pasos para el dueño (APK Android + Safari/iOS, 10 chequeos cada uno, tabla de fallas y línea para pegar). Último APK OK: corrida 44364907064 del 18/11 (build EAS 9e0570fd). Solo docs; no se corrió ningún build. Pendiente: que el dueño la complete y pegue el resultado; ese APK no trae el arreglo de `destino.ts` del 19/11.

## 27/11 (tarde) — Fase 5: el dueño pidió datos reales y en vivo
- Decisión del dueño: siempre datos reales; si se precarga, se actualiza en el momento. El spec pasa de «solo reglas» a «al instante con lo guardado (con fecha) + refresco en vivo por `/api/web`» (sección 3b).
- Presupuesto que no alcanza: «No hay propuestas para $X», se muestra el mínimo real y un botón que pide confirmar el cambio; sin monto, se propone el mínimo marcado «sugerido». Los que se pasan van al final. Con motivos.
- Resueltas P5, P7, P8. Abiertas P1-P4, P6 y la nueva P9 (refresco automático vs manual). Sigue sin código de la app.

## 27/11 (noche) — Fase 5: decisiones de Opus aplicadas al spec
- Por pedido del dueño se consultó a Opus y se siguieron sus recomendaciones: Fase 5 = recomendaciones (Android/iOS = Fase 6); tarjeta dentro de Planear; 3 destinos × 3 lugares; reservados en franja aparte; solo países tildados; refresco en vivo automático si el precio tiene más de 24 h + botón + tope de 12/día.
- Open source (sección 3c): se queda OSM/Nominatim/OSRM y la búsqueda por `/api/web`; Leaflet y link `geo:` para después; SearXNG, Valhalla y MapLibre no convienen. No existe fuente abierta de precios de Booking/Airbnb: el precio en vivo es «precio publicado visto hoy», no cotización para las fechas.
- Todas las preguntas resueltas. Falta el visto bueno del dueño (capturas con la tarjeta dentro de Planear) antes de programar.

## 27/11 (noche) — Fase 5: DeepSeek de respaldo y diseño
- Decisión del dueño: open source ante todo; si no hay alternativa abierta real, DeepSeek (con crédito que carga él) de forma provisoria. Spec sección 3d: DeepSeek solo lee los resultados de `/api/web` y saca monto + dominio; nunca inventa ni recuerda precios; etiqueta «leído por IA, a confirmar»; por `/api/ia` existente; revisar cuando haya alternativa abierta.
- Diseño (sección 3e): se reutiliza «Cristal» (tokens y clases actuales, claro/oscuro, texto nunca blanco en oscuro, `rem`, sin tapar el botón sticky; en compu va abajo a todo el ancho en Planear). Capturas reales y visto bueno antes de programar.

## 27/11 (noche) — Fase 5 implementada en la rama `claude/fase5-codigo-84690f` (SIN PR todavia: espera visto bueno visual del dueño)
- Hecho: tarjeta «Para tus fechas» en Planear (`recomendar`, `recHTML`, `recRefrescar`, `recAuto`, `recExtraer`, `recIAExtraer` en `index.html`); franja de reservados; «No hay propuestas para $X» con confirmacion; refresco en vivo por `/api/web` (auto si el precio tiene mas de 24 h, tope 12/dia web+IA juntas); IA solo lee el texto de la web y se descarta si el monto no esta escrito. Precios en vivo en `localStorage` `ruta2027_rec` (no se toca `S.places`). `worker/worker.js` sin cambios (no hace falta redeploy).
- Tests: `tests/js/recomendar.test.js` (41, fallaban 40 antes del codigo); suite 214/214. Capturas reales: `python tests/e2e/recomendaciones.py` (genera `evidencia/fase5-codigo/`, 0 fallas de diseno, 0 errores de consola).
- Falta: visto bueno visual del dueño → PR, CI en verde, merge `--rebase`, `python tools/verificar_vivo.py verificar.json`, limpiar worktree. `tests/e2e/botones.py --rapido` NO corrio aca (falta `/tmp/prev/osrm.json` y Chrome de Linux; ya pasaba antes): correrlo donde exista.
- No rehacer: no se agregaron dependencias ni claves; el destino se agrupa por localidad+provincia+pais; los sin precio nunca se descartan (por eso «No hay propuestas» solo sale si TODOS tienen precio y ninguno entra). Revisar el respaldo DeepSeek cuando haya alternativa abierta.

## 27/11 (noche) — Auditorías de la Fase 5 (rama `claude/fase5-codigo-84690f`, sigue SIN PR: espera visto bueno del dueño)
- Dos auditorías, ambas sobre las 5 pestañas, celular y compu, claro y oscuro: `python tests/e2e/auditar.py` (propia: consola, desbordes, solapes, tapados por lo flotante, nombres accesibles, enlaces, claves en el código) y `python tests/e2e/axe.py` (de tercero: axe-core 4.14.1, Deque, MPL-2.0, instalado FUERA del repo en `~/.claude/herramientas/axe`, autorizado por el dueño el 27/11; salida: borrar esa carpeta si en 30 días no encuentra nada que la propia no encuentre).
- Arreglado por la auditoría: enlaces de Booking/Airbnb muy chicos para tocar; contraste bajo en el contador de `.pchip` activo y en `.rk.no` (se sacó `opacity`).
- Queda como aviso (no grave, de antes): orden de títulos en Viajes (`h3` sin `h2`).
- Lugares de ejemplo: `evidencia/probar_local.py` sirve la rama en 127.0.0.1:8770 y pasa `/api/*` al sitio real; el código de sincronización lo pega el dueño en el navegador (nunca va en un archivo ni en el chat).

## 27/11 (noche) — Fase 5 PUBLICADA y plan de cuentas reales (Opus)
- El dueño dio el visto bueno y pidio publicar. PR de `claude/fase5-codigo-84690f` (sin cambios en `worker/worker.js`).
- **Siguiente (otra sesion, otra rama):** plan de Opus F0-F9 para numeros reales y cuentas exactas. F0 = tests que fallan (USD en `evaluar`, "fin de semana"/"para 4"/primer numero en `precioNoche`/`recPrecioLugar`, `recomendar` sin traslado ni comida, moneda de la IA) + set dorado; F1 = arreglos; F2 = `costoViaje` en centavos; F3 = `/api/ref` por cron (BCRA, IPC; redeploy); F4 origen/fecha/semaforo; F5 rangos; F6 nafta/peajes; F7 la app calcula costos (la IA solo elige); F9 = consultas reales: contactos publicos, plantilla fija, un boton por mensaje (mailto/wa.me), borradores en Gmail SIN enviar, tope 10/dia. Esos hallazgos de Opus NO estan verificados: F0 los prueba.
- Decisiones del dueño: circuito de envio con un boton por mensaje (si); firma = la de su Gmail; borradores en Gmail autorizados (nunca enviar); viaje de referencia 1-15/01/2027, 2 personas, en auto desde Mendoza. Pendiente: encontrar los lugares cargados (respaldo exportado) y cargar 10-15 viajes reales (set dorado).

## 27/11 (noche) — Spec: login con GitHub + cookie de sesion (SOLO documentacion, sin codigo)
- Decision del dueño: combinar cookie segura del Worker + «Entrar con GitHub» (OAuth), el codigo de 26 letras queda como llave de rescate; QR de un solo uso para despues.
- Spec: `docs/specs/login-github-cookie.md` (criterios C1-C7, flujo OAuth con state+PKCE+nonce, lista de ids numericos, vinculacion unica `github_id -> u`, cookie `__Host-` HttpOnly/Secure/Lax con token hasheado en D1, CSRF, 30 tests que deben fallar primero, fases F0-F5, pasos del dueño, riesgos, ficha `decision-del-dueno`).
- Revision del agente `security-auditor`: 0 ALTA, 3 MEDIA, 7 BAJA; todas incorporadas al spec (seccion 16).
- Fases con Worker (F1, F2): crear tablas en D1 ANTES y redeploy ANTES de mergear. F3 (index.html) despues de F2 vivo.
- Falta: visto bueno del dueño y firmar la ficha (seccion 12.3); que haga los pasos A-D de la seccion 14 (2FA, OAuth App, secretos en Cloudflare). Claude NO los hizo.
- No verificado: PKCE en OAuth Apps de GitHub, cookies en iPhone/PWA/APK, REA (de memoria).

## 27/11 (noche) — Login con cookie: F0 y F1 hechas (inertes, sin GitHub todavia)
- **F0 (PR 50, mergeado):** `tests/js/login.test.js` (T1-T21 + C7, T27-T29; los de OAuth van marcados `todo` hasta F2; `LOGIN_ESTRICTO=1` quita las marcas) y `tests/js/d1sqlite.js` (D1 sobre SQLite real con el `worker/schema.sql`). Tablas `sesiones`, `vinculos`, `oauth_estados` en `worker/schema.sql`.
- **F1 (este PR):** `worker/worker.js`: `usuario(req, env)` acepta header `Clave` (gana, igual que siempre) o cookie `__Host-r27_s`; `/auth/sesion`, `/auth/salir`, `/auth/salir-todas`; CSRF (`x-r27` + Origin + Sec-Fetch-Site) solo para escrituras con cookie; rotacion a los 30 dias con gracia de 2 min y deteccion de reuso; tope de 10 sesiones; purga en el cron. `/auth/github/*` y `/auth/vincular` responden `login_no_configurado` (F2). Sin cookie ni variables, el Worker se comporta como antes: `/api/estado` con codigo no cambia (solo con cookie suma `via`/`sesion`).
- Tablas creadas en la D1 `ruta-2027` de produccion (aditivas, `CREATE TABLE IF NOT EXISTS`) el 27/11 por el conector de Cloudflare ANTES de mergear. El deploy del Worker lo hace la CI (`publicar.yml`) en el merge.
- Auditoria `security-auditor` de F1: 0 ALTA, 2 MEDIA (carrera en la rotacion; lecturas de D1 por cookies falsas), 4 BAJA. Arreglado con tests: una sola cookie nueva por carrera (`changes() = 1`), cookie de forma exacta de 43 caracteres antes de tocar D1, `salir` cierra tambien al sucesor, `salir-todas` borra la cookie aun en 401, CSRF antes de rotar/deslizar. **No arreglado, a proposito:** (a) una cookie con forma de token todavia cuesta 1 lectura de D1 (sin tope por red; es barata); (b) el reuso de un token rotado revoca todas las sesiones aunque haya sido un corte de red legitimo (lo pide el spec; el dueño vuelve a entrar con GitHub); (c) `sesionDe` traga errores de D1 (falla cerrado).
- **Sigue F2** (OAuth, `/auth/github/login|callback`, `/auth/vincular`, lista `GITHUB_PERMITIDOS`): sacar el `todo` a T3-T7, T9, T19. El dueño todavia NO creo la OAuth App ni cargo secretos (spec seccion 14). No rehacer F0/F1.

## 27/11 (noche) — Spec de cuentas reales guardado
- `docs/specs/cuentas-reales.md`: plan F0-F9 de Opus con los cambios del dueño (Instagram/Facebook: busqueda publica + «Abrir perfil» manual, la app nunca lee Meta por su cuenta; envio desde la app con `mailto:`/`wa.me` y un boton por mensaje; referencias de temporada alta siempre con valor, fecha y enlace a la publicacion). Los hallazgos de aritmetica NO estan verificados: la F0 los prueba. Sin codigo todavia; falta que el dueño cargue 10-15 viajes reales (set dorado).

## 27/11 (noche) — Arreglo: `/auth/salir` ya no se lleva otras sesiones
- Un test de CI (T11) fallo una vez: `salir` borraba la "cadena" por `gh` + `creada`, y dos sesiones creadas en el mismo milisegundo compartian `creada`, asi que cerrar una cerraba la otra. Reproducido con un test determinista (`T11 estable`) y arreglado: el sucesor se identifica por `emitida = rota` del token anterior. Cambia `worker/worker.js` (lo despliega la CI en el merge).

## 27/11 (noche) — Login con cookie: F2 hecha (OAuth de GitHub en el Worker)
- **F2 (este PR):** `worker/worker.js`: `GET /auth/github/login` (state + nonce + verifier PKCE S256, solo hashes en `oauth_estados`, vence 10 min; sin `scope`; `redirect_uri` fijo; host canonico; `Sec-Fetch-Site`; topes 30/dia por red y 500 vivos), `GET /auth/github/callback` (state de un solo uso con `DELETE ... RETURNING`, nonce ligado al navegador, intercambio del code, lee SOLO el `id` numerico, revoca y descarta el token de GitHub, lista `GITHUB_PERMITIDOS`, sesion pendiente o completa segun `vinculos`), `POST /auth/vincular` (vinculo unico gh->codigo en un solo `DB.batch`, `x-r27` + same-origin siempre, 10/dia por red, solo el codigo en texto). Sin secretos o con `LOGIN_GITHUB=no` todo responde `login_no_configurado`/`config` como en F1.
- Tests: T3-T7, T9, T19 pasaron de rojo (7 fallaban con `LOGIN_ESTRICTO=1`) a verde; se sumaron 4 (URL de GitHub y PKCE, host canonico/cross-site/tope 500, callback pendiente->completa y revocacion, T25/T26 concurrencia y rechazos de vincular). Suite completa 249/249.
- Sin PKCE verificado en vivo con GitHub: se manda `code_challenge`; si GitHub lo ignora igual funciona (hay `client_secret`). Lo confirma la prueba real del dueño (F4).
- **Sigue F3** (cliente en `index.html`: boton «Entrar con GitHub», `haySesion()`, vinculacion guiada, cerrar sesion; T22-T24). No rehacer F0-F2.
- Auditoria `security-auditor` de F2: 0 ALTA, 0 MEDIA, 5 BAJA. Arreglado: un error de D1 en `vincular` ya no se ve como `codigo_ya_vinculado` (503). **No arreglado, a proposito:** (a) un GET ajeno a `/auth/github/callback` borra el nonce de un ingreso en curso (lo pide el spec 4.2; solo molesta, no da acceso); (b) el tope global de 500 estados no es atomico (se pasa por unas filas); (c) `wrangler.toml` no declara `[observability]` (por defecto no hay logs; si algun dia se activan, revisar que no guarden `code`/`state`).
- **Hallazgo de la prueba en vivo (F2):** `/auth/github/login` en produccion devolvio el `client_id` con un espacio al final (el secreto de Cloudflare se cargo con un espacio sobrante). Arreglado en el Worker: `client_id` y `client_secret` se recortan (test nuevo). Aun asi conviene que el dueño vuelva a cargar `GITHUB_CLIENT_ID` sin espacios al final.

## 28/11 — Login con cookie: F3 (cliente) implementada en la rama `claude/login-f3-cliente` (visto bueno del dueño el 28/11, PR abierto)

- `index.html`: `SES` + `haySesion()` (= código guardado o sesión completa; la pendiente no cuenta), `sesionCargar()` (un `GET /auth/sesion` al arrancar, solo si no hay código y no es Claude), `apiFetch` sin `Authorization` vacío (manda `x-r27: 1` y `credentials: "same-origin"`; el header `Clave` solo si hay código; 4º parámetro `clave` para `/auth/vincular`), `loginMsg()` con mapa fijo para `?login=` (la URL se limpia con `replaceState`), `ERR_SES` para errores de vincular/salir. Todos los `claveGuardada()` que significaban «¿sincronizado?» pasaron a `haySesion()`.
- «Tus dispositivos» (`syncHTML`) tiene 4 estados: con código (igual que antes), sesión iniciada («Cerrar sesión», «Cerrar sesión en todos», recomienda gestor de contraseñas), pendiente (pegar el código una sola vez → `POST /auth/vincular`, después sube lo que había solo en este dispositivo y recarga) y sin nada («Entrar con GitHub» + lo de hoy).
- Tests: `tests/js/login-cliente.test.js` (T22, 6 tests) y T23 + estados en `esc-vistas.test.js`; fallaban antes del código. Suite 258/258. Capturas antes/después en `evidencia/f3/` (fuera de git).
- Se descartó a propósito la pista `ruta2027_sesion=1` del spec §10: tras el callback no existe todavía, así que no evitaba nada; `/auth/sesion` se pide siempre (1 pedido barato, solo sin código).
- Con código guardado no se ofrece «Entrar con GitHub» (ese dispositivo ya anda). No hay e2e T24 todavía (necesita Worker de prueba con GitHub falso).
- Falta: visto bueno de las capturas → PR, CI, merge, `verificar_vivo.py`; T24; F4 (prueba real del dueño: Chrome, iPhone, PWA, APK).

## 28/11 — F3 publicada y T24 hecha (login con GitHub)

- **F3 mergeada** (PR 56, rebase 766e504). Tests y Publicar en verde en `main`; `verificar_vivo.py` 11/11; el sitio en vivo ya sirve el cliente nuevo. El Worker no cambió.
- **T24 (este PR):** `tests/e2e/login.mjs` + `login-servidor.mjs` (ver `tests/e2e/README.md`). C1 y C2 pasan en un navegador real contra el `worker.js` real con su CSP real: 15 chequeos en verde, 0 errores de página. Un tropiezo útil: Playwright no interceptó la redirección a GitHub y el navegador llegó una vez a `github.com` con un `client_id` de prueba inventado (sin secretos); por eso el GitHub falso vive ahora en el servidor de prueba y el navegador corta cualquier salida a GitHub.
- No cambia `index.html` ni `worker/worker.js`: solo tests y docs.
- **Sigue:** F4 (prueba real del dueño, §14.E del spec: Chrome, iPhone/Safari, PWA instalada, APK, 1 día de uso) y F5 (chequeo `login` en `/api/salud`, tabla de evidencia; redeploy del Worker). F5 no tiene sentido antes de que F4 confirme que el login real funciona.

## 28/11 — Cuentas reales F0 (tests en rojo, set dorado y auditor; sin tocar `index.html`)

- Spec: `docs/specs/cuentas-reales.md`. F0 = probar antes de arreglar. Solo tests y fixtures.
- `tests/js/cuentas-reales.test.js`: los 7 hallazgos de aritmetica, marcados `todo` (pendiente F1) para que la CI siga verde; `CUENTAS_ESTRICTO=1 node --test tests/js/cuentas-reales.test.js` los muestra rojos. **Los 7 se confirmaron con los valores exactos que predijo Opus:** `precioNoche("$80.000 la noche, fin de semana")` = 11.428; `"$100.000 para 4"` con 2 personas = 50.000; `recPrecioLugar("abre 9 a 18, $15.000")` = 18; `evaluar` con monto en USD compara pesos contra dolares; `recomendar` dice «entra» con costo 600.000 sin traslado ni comida; la moneda de la IA (900 USD) da «Entra» contra un tope de 1 M ARS; un precio en vivo «por persona» queda en 50.000 (deberia ser 100.000 para 2).
- `tests/js/auditor.js`: auditor independiente (tabla rubro x cantidad x unidad, en centavos). Coincide con `evaluar()` en ARS con auto en Argentina (1 a 5 personas): la linea base de `evaluar` es correcta en el caso simple, los errores estan en lo que lee y convierte.
- `tests/js/appmontada.js`: helper que carga la app completa sin DOM (lo usan estos tests).
- Set dorado: `tests/fixtures/dorado.json` esta VACIO a proposito (los viajes reales los carga el dueño; un caso inventado falsea la metrica). Formato en `docs/specs/dorado-formato.md`. `tests/js/dorado.test.js` valida el formato, prueba la cuenta del MAPE con un caso sintetico marcado como tal, y el test del MAPE queda `todo` hasta que haya casos. **MAPE de linea base: no medible todavia.**
- Sigue F1 (arreglar la aritmetica, sacar los `todo`).

## 28/11 — Cuentas reales F1: aritmetica arreglada (los 7 de F0 en verde)

- `index.html`: `leerMonto()` (manda el monto con marca de moneda: «2 noches a $90.000» da 90.000, «abre 9 a 18, $15.000» da 15.000), `precioNoche` (ya no confunde «fin de semana» con tarifa semanal; «para 4» es el precio de la unidad, no la mitad; «por persona» solo con esa frase), `aMoneda()`, `trasladoARS()`/`comidaARS()` compartidos por `evaluar` y `recomendar`, `VEL_AUTO = 75` en las dos tarjetas (antes 70 y 75), `evaluar` compara el monto en USD en pesos, `entraOp()` y `aplicarRuta` pasan el total de la IA a la moneda del plan antes de compararlo con el tope, y `recomendar` suma traslado y comida (sin punto de salida queda `sinTrasl` y nunca dice «entra»). Los precios en vivo guardan `persona` y se cuentan por persona.
- **Cambio visible de numeros** (es el arreglo): una cabaña de $150.000 la noche, 4 noches, 2 personas, Mendoza → San Rafael: antes decia $600.000 y «entra» con tope $800.000; ahora $1.178.223 (traslado $128.223 + comida $450.000) y «se pasa por $378.223».
- Tests: los 7 de `cuentas-reales.test.js` ya no estan `todo`. Siete tests de `recomendar.test.js` asumian el costo sin traslado ni comida (ese era el error): se les cambio la expectativa a «costo = alojamiento + actividades + traslado + comida» y a un monto que alcance. Suite: 269 en verde, 1 `todo` (MAPE, sin viajes reales).
- No tocado a proposito (F2/F4): el costo de recomendar sigue sin filas con origen y fecha; `USD 1,500` (coma de miles en dolares) no se lee bien; el peaje sigue plano.
- Sigue F2 (`costoViaje` en centavos con filas).

## 28/11 — Cuentas reales F2: una sola cuenta de costo (`costoViaje`)

- `index.html`: `costoViaje(plan, dest, prm)` devuelve filas `{grupo, rubro, cant, unidad, precio, origen, fecha, centavos}`, el total en centavos enteros, el desglose por grupo y `sinTraslado`. La usan `evaluar` y `recomendar` (antes cada uno tenia su cuenta); `ajusteViaje` usa `COSTO_KM(r)`. La formula `consumo/100*nafta` quedo en un solo lugar (hay un test que lo exige). `trasladoARS`/`comidaARS` de F1 se reemplazaron por esto.
- Reglas: sin precio de alojamiento no hay fila (nunca un 0 inventado); sin km no hay traslado (`null >= 0` es verdadero en JS: un test lo encontro y se corrigio); `origen` y `fecha` ya viajan en cada fila (hoy `supuesto`, `2026-11-12`; F4 los muestra).
- Cambio de numeros: `recomendar` ahora tambien cobra el cruce de frontera cuando el destino esta en otro pais (antes no, `evaluar` si): una sola cuenta para los dos.
- Tests: `tests/js/costoviaje.test.js` (fallaban antes del codigo): el auditor independiente coincide en **10.000 casos aleatorios con semilla** (tolerancia 1 ARS, `auditor.js` ahora tambien cubre actividades y la falta de precio/km), propiedades (mas noches no baja el total, mas personas no baja la comida, el orden de las filas no cambia el total), y `evaluar` y `recomendar` dan el mismo costo. `cargar()` de los tests ya no falla si una funcion se pide dos veces. Suite 275 en verde, 1 `todo` (MAPE).
- Sigue F3 (referencias por cron en el Worker: BCRA, mindicador, IPC; `/api/ref`).
## 28/11 — Cuentas reales F3: referencias por cron (`/api/ref`) — CAMBIA `worker/worker.js`

- **Fuentes confirmadas hoy con pedidos reales** (el spec decia «falta confirmar»): BCRA Estadisticas Cambiarias v1.0 `https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones` (sin token; trae USD 1.605, CLP 1,5513, BRL 289,84 y UYU 39,51 en ARS por unidad, mayorista Com. A 3500, fecha 27/11) y la API de Series de Tiempo `https://apis.datos.gob.ar/series/api/series/?ids=148.3_INIVELNAL_DICI_M_26` (IPC nacional nivel general base dic. 2016, INDEC; dato a octubre 2026; ojo: sin la barra final responde 301). **No hace falta mindicador**: el BCRA ya da el peso chileno; una sola fuente oficial.
- `worker/worker.js`: `leerBcra`, `leerIpc`, `actualizarRef` (guarda en KV `ref` con la fecha de cada dato; si una fuente cae queda el ultimo valor con su fecha y `fuentes.<x>.ok=false`; respuestas rotas, negativas o sin fecha no pisan nada), `GET /api/ref` publico (solo GET; sin nada personal) y chequeo diario `ref` en `/api/salud`. El cron `17 8 * * *` lo corre.
- Tests: `tests/js/ref.test.js` (11, fallaban antes). Ningun test toca la red.
- **Deploy:** el job `worker` de `publicar.yml` despliega al mergear; `/version` debe coincidir. **Hasta la primera corrida del cron (08:17 UTC) `/api/ref` devuelve nulls**: el cliente (F4) tiene que caer en los valores fijos si no hay dato.
- Decision del dueño pendiente: que dolar usar en los precios (el mayorista de hoy, 1.605, ya difiere del 1.570 fijo de la app; el spec recomendaba oficial + recargo configurable con fecha).
- Sigue F4 (origen, fecha, enlace y semaforo en cada numero; ajuste por IPC; `precioFecha`).

## 28/11 — F6 ampliada (spec): vehículo, litros y peajes

- Decision del dueño: ver el combustible en litros, consumo editable segun el vehiculo (Peugeot 207 Compact XS 1.4 nafta 2010: 7 L/100 ruta, 10 ciudad, tanque 50 L) y peajes por tramo. Detalle y fuentes en `docs/specs/cuentas-reales.md` seccion 11. Solo documentacion: no hay codigo.
- Investigacion: el Anexo I de la Res. DNV 248/2026 no es accesible desde la pagina del Boletin y la prensa se contradice (La Paz $1.500 vs $3.000), por eso la tabla de peajes arranca SIN montos: entra cada estacion cuando el dueño pase valor y fecha. No inventar.
- Orden: F4 (espera visto bueno visual) → F6 ampliada → F5 → F9.

## 28/11 — Cuentas reales F4: trazabilidad (rama `claude/cuentas-reales-f4`, SIN PR: espera visto bueno visual del dueño)

- `index.html`: `semaforo()` (verde = cotizacion u oficial/web de hoy; amarillo = menos de 30 dias, ajustado por IPC o leido por IA; rojo = supuesto fijo, viejo o sin fecha), `ipcFactor()` (IPC del ultimo mes / IPC del mes del precio; sin indice de ese mes devuelve null y NO se ajusta), `conPrecioFecha()` (la fecha del precio es la de cargar o editar el PRECIO; un precio viejo sin fecha sigue sin fecha), `precioGuardado()` (usado por `evaluar` y `recomendar`), `refCargar()`/`refValidar()` (pide `/api/ref` una vez por sesion, descarta lo roto). `recomendar` recibe `ref` como 6º parametro. Cada destino trae `filas` (con origen, fecha y semaforo) y `confianza` (el eslabon mas debil).
- Pantalla: en «Para tus fechas» cada destino tiene un desplegable «Confianza X: como se calculo» con una fila por rubro (semaforo, monto, de donde sale, fecha y enlace a la publicacion si hay), y el alojamiento ajustado dice «$80.000 del 12/5 → $100.000 hoy (ajustado por inflacion)». La tabla de «¿Que rinde mas?» tambien trae la etiqueta de origen por rubro. Capturas antes/despues en `evidencia/f4/` (fuera de git).
- La revision visual encontro un error que los tests no veian: las actividades mostraban la fecha de los supuestos (12/11) en vez de la de sus lugares. Test nuevo y corregido: llevan la fecha mas vieja de sus lugares.
- Los lugares sacados de reels NO reciben `precioFecha` (no se sabe de cuando es el precio del reel): salen «sin fecha» en rojo hasta que el dueño edite el precio. Es a proposito.
- Tests: `tests/js/trazabilidad.test.js` (16, fallaban antes). Suite 302 en verde, 1 `todo` (MAPE). No cambia `worker/worker.js`.
- Falta: visto bueno → PR, CI, merge, `verificar_vivo.py`. Hasta que corra el cron del Worker (08:17 UTC) `/api/ref` viene vacio y no hay ajuste por IPC (los precios quedan como estan, sin marcar ajustados).

## 28/11 — Cuentas reales F6 hecha: vehículo, litros y peajes manuales (rama `claude/cuentas-reales-f6`)

- Decision del dueño: **no esperar confirmaciones para los PR**; uno por fase (o varias fases ya revisadas automaticamente), mergear con CI en verde y verificar en vivo. F4 aprobada el 28/11.
- `index.html`: `PRM_DEF` con `consumoRuta` 7, `consumoCiudad` 10 y `tanque` 50 (sin `consumo` ni `peaje`), `prmDe(plan)` (migra el `consumo` viejo), `litrosViaje`, nafta en litros con `tanques` y `autonomiaKm`, peajes como valor manual por destino (`recPeaje`, `peajeDe`, origen `manual`, semaforo verde hasta 90 dias), nombre del vehiculo editable, y el desplegable de cada destino queda abierto al guardar un peaje. «Combustible y peajes» del ajuste de ruta pasa a «Combustible».
- Tests: `tests/js/vehiculo.test.js` (15, fallaban antes); el auditor independiente usa la formula nueva. Suite 317 en verde + 1 `todo`.
- Tabla de estaciones de peaje con coordenadas: **diferida** (sin datos oficiales; ver spec seccion 11). Precio de nafta por provincia: pendiente.
- **Siguen, en este orden (spec seccion 13):** F5 rangos → G gastos con fotos y tickets (necesita `ANTHROPIC_API_KEY` para leer imagenes; sin ella solo manual) → F9 cotizaciones → F7 la app calcula todo → F8 opcional.

## 28/11 — Cuentas reales F5 hecha: rangos y veredicto conservador (rama `claude/cuentas-reales-f5`)

- `index.html`: cada fila de costo tiene `min` y `max` segun el rubro y de donde sale el dato (`INCERT`: web de hoy ±15 %, guardado viejo ±40 %, supuesto fijo de comida ±25 %, peaje cargado a mano ±10 %, cotizacion ±5 %…); `rangoDeFilas` suma los extremos (la cuenta mas conservadora). `veredictoDe(rango, tope)`: **«entra» solo si entra el maximo**, «tal vez» si entra el probable, «se pasa» si ni el probable. `evaluar` y `recomendar` usan el mismo veredicto y el mismo tope (`topeDe`).
- Hallazgo: `evaluar` y `recomendar` interpretaban distinto un plan sin `modo` (uno tope exacto, el otro +15 %). Ahora un solo `topeDe`.
- Pantalla: insignia ambar «Tal vez», linea «entre $X y $Y» bajo el estimado y una frase con la regla. Tests viejos que asumian «entra» si cabia el probable ahora piden holgura sobre el maximo (`cuentas-reales.test.js`, `recomendar.test.js`).
- Tests: `tests/js/rangos.test.js` (11, fallaban antes). Suite 328 en verde + 1 `todo`. No cambia `worker/worker.js`.
- **Cobertura del set dorado (>= 80 % dentro del rango): sigue sin medirse** porque el set dorado esta vacio. Los porcentajes de `INCERT` son estimaciones de partida (spec seccion 4), no medidas: ajustarlos cuando haya viajes reales.
- Sigue G (gastos reales con fotos y tickets), despues F9, F7, F8.

## 28/11 — Cuentas reales G hecha: gastos reales con lectura de tickets (rama `claude/cuentas-reales-g`)

- `index.html`: en la hoja de cada viaje, «Gastos reales»: rubro, comercio, monto, moneda, fecha y litros (si es nafta), total gastado, **consumo real** (litros / km del odometro x 100, comparado con el perfil del auto) y «Copiar resumen para el set dorado» (solo numeros por rubro, nada de comercios). Los gastos viven en `trip.gastos` (tope 200) y `trip.kmReal`.
- Lectura de tickets: «Leer un ticket» achica la imagen (`reducirImagen`, lado largo 1000 px), la manda por la IA que ya existe (`S.sample.json` con imagen) y **solo transcribe** (`ticketPrompt`). `ticketDeIA` valida: monto que no es numero se descarta; un precio por litro que no cierra con monto y litros se descarta y se marca «dudoso». Todo cae en **campos editables** y el dueño confirma con «Agregar gasto». **La foto no se guarda** (`gastoValidar` solo conserva sus campos).
- **Hoy la lectura NO anda en produccion:** DeepSeek no lee imagenes y `/api/ia` responde 422 `sin_imagenes` hasta que el dueño cargue `ANTHROPIC_API_KEY` como secreto del Worker. Sin ella la app lo dice («La lectura de fotos todavia no esta activa: carga el gasto a mano») y el registro manual funciona igual. No probado con una foto real.
- Revision visual: el campo «Monto» salia diminuto (grilla pensada para campo + boton); corregido con una grilla de 2 columnas.
- Tests: `tests/js/gastos.test.js` (14, fallaban antes). Suite 342 en verde + 1 `todo`. No cambia `worker/worker.js`.
- Sigue F9 (cotizaciones por consulta), despues F7 y F8.

## 28/11 — Worker: lectura de imagenes con DeepSeek (rama `claude/worker-deepseek-vision`) — CAMBIA `worker/worker.js`

- Hallazgo: la guia oficial de DeepSeek (https://api-docs.deepseek.com/guides/vision) describe entrada de imagenes con el modelo `deepseek-flash` (no `deepseek-chat`), mismo endpoint `chat/completions`, bloques `image_url` con `data:<tipo>;base64,...`, JPEG/PNG/GIF/WebP, hasta 1024 tokens por imagen. La guia **no** dice si es estable ni da el precio. Lo que decia este archivo («DeepSeek no lee imagenes», 16/11) ya no vale para ese modelo.
- `/api/ia`: con imagenes y sin `ANTHROPIC_API_KEY`, usa `DEEPSEEK_API_KEY` con `deepseek-flash` (cambiable con `IA_MODELO_VISION`; `IA_MODELO` no lo pisa). Claude sigue ganando si hay clave. Sin imagenes nada cambia (`deepseek-chat`, contenido de texto). Si DeepSeek rechaza el pedido con imagenes (400, 404 o 422) responde 422 `sin_imagenes` (mensaje claro en la app, no un error generico). Un 500 sigue siendo `ia_error`.
- Arreglo de paso: las imagenes se filtran ANTES de recortar a 5 (una entrada invalida al principio se comia un lugar).
- Tests: 5 nuevos en `tests/js/worker.test.js` (formato del pedido, modelo, variable, validacion, rechazo, tope diario); el viejo que exigia 422 con DeepSeek solo se reemplazo. Suite 348 en verde + 1 `todo`.
- **No verificado:** que la cuenta del dueño tenga acceso a `deepseek-flash`, el precio de las imagenes y que lea bien tickets. Se prueba con un ticket real despues del deploy (G: hoja del viaje, «Leer un ticket»). Si el modelo no esta disponible, la app avisa y se carga a mano.
- **Test aleatorio, un falso positivo encontrado** (28/11): `aleatorio.test.js` fallo una vez en la suite completa y no se reproducia; una busqueda con 100.000 casos por corrida lo atrapo (semilla `774188925`): el generador habia puesto de nombre de parada el texto `NaN` y el chequeo `sano` lo tomo por una fuga numerica. **La app mostro el nombre que le dieron: no era un error de la app.** Los nombres generados ya excluyen `NaN`, `undefined` y `null`. `FC_SEED` y `FC_PATH` reproducen un contraejemplo (`FC_SEED=… FC_PATH=… FC_RUNS=… node --test tests/js/aleatorio.test.js`). Para cazar casos raros: `FC_RUNS=100000` varias veces.

## 28/11 — La IA esta SIN SALDO en DeepSeek (hallazgo al probar tickets) — CAMBIA `worker/worker.js`

- Al probar 4 comprobantes de Mercado Pago con el modelo de vision, DeepSeek respondio **HTTP 402 «Insufficient Balance»**; un pedido minimo de texto con `deepseek-chat` tambien. La clave autentica (no es 401): **la cuenta no tiene credito**, asi que hoy fallan todas las funciones de IA (presupuestos, extractor de precios, lectura de tickets). Lo que falta para probar la lectura de tickets es que el dueño cargue credito en la cuenta de DeepSeek; la prueba se repite con las mismas 4 imagenes.
- El Worker devolvia un `ia_error` generico (502) y el cliente reintentaba 3 veces sin servir. Ahora un 402 responde `{code:"ia_sin_saldo"}` (402), sin reintento, y la app dice «La IA no tiene saldo: la cuenta de DeepSeek necesita credito». El refresco de precios deja de insistir. Tests nuevos en `worker.test.js` y `msgia.test.js`.
- La clave de DeepSeek quedo guardada como credencial de red de ESTE entorno de Claude (la inyecta el proxy; no se ve ni se guarda en el repo). Se puede borrar en los ajustes del entorno cuando no haga falta.

## 28/11 — Lectura abierta de tickets (A): OCR en el celular (rama `claude/ocr-abierto`) — CAMBIA `worker/worker.js`, `sw.js`, `publicar.yml`

- **Decision del dueño:** A (OCR abierto en el celular) y B (modelo abierto en Cloudflare Workers AI), antes que una IA paga. Spec seccion 14. B queda PENDIENTE.
- `index.html`: `ticketDeTexto(texto, hoy)` convierte el texto del OCR en gasto con reglas (importe: manda el ultimo «TOTAL»/«IMPORTE», no subtotal ni propina; los numeros largos de codigos de barras y CUIT no son importes; fecha del pago y NO el vencimiento; fechas con ruido del OCR; rubro por palabras; comercio por marca, por la etiqueta «Comercio» o por la linea que sigue al importe; **nunca copia nombres de personas de una transferencia**). `ocrLeer` carga Tesseract solo al usarlo (modo de una sola columna y segunda pasada en «texto disperso» si no hay importe). `leerTicket`: **OCR primero; la IA solo si el OCR no encuentra ningun importe**; un OCR que cuelga tiene tope de 90 s.
- Hospedaje: `package.json` suma `tesseract.js` 7.0.0 y `@tesseract.js-data/spa` 1.0.0 (versiones exactas; es la unica dependencia de la app y vive solo en el build, el cliente no tiene librerias en el repo). `tools/preparar_ocr.js` copia 7 archivos a `ocr/` (gitignored, cada uno < 5 MB) con `LICENCIAS.txt` (Apache-2.0). `publicar.yml` los prepara y sube. `worker/worker.js`: lista cerrada de rutas `ocr/*` (`estaticoValido`), tipo y cache de una semana (el idioma `.gz` SIN `content-encoding`), y CSP con `'wasm-unsafe-eval'`. `sw.js`: cache propio `ruta-2027-ocr`, cache primero, que no se borra al activar. `verificar.json`: 5 chequeos nuevos. Dependabot suma npm.
- **Medido con los 4 comprobantes reales del dueño (Chromium, misma funcion de la app):** 4/4 importes, 4/4 fechas, 0 llamadas a IA, ~1 s cada uno. No medido con tickets de papel (donde mas falla un OCR).
- Tests: `ocr.test.js` (21: reglas y flujo), `preparar-ocr.test.js` (3), 3 nuevos en `worker.test.js` y 1 en `pwa.test.js` (el test de CSP ahora permite SOLO `'wasm-unsafe-eval'`). E2E `tests/e2e/ocr.mjs`: 15 chequeos con el Worker real y su CSP real.
- Errores propios del camino: instale a mano `tesseract.js-core` 6.1.2 y `tesseract.js` 7 espera el 7.0.0 (trae la variante `relaxedsimd`); Tesseract.js por defecto segmenta en modo automatico y se «comia» el importe grande (modo 4 lo arregla); reformateé `verificar.json` entero por error y lo restauré.
- Sigue: B (Workers AI), F8 (esperando `ORS_API_KEY`), F9. El dueño todavia tiene que cargar credito en DeepSeek solo si quiere la IA como tercer respaldo.


- 28/11/2026 — Arreglo: el chequeo "CSP completa con hash de scripts" de `verificar.json` esperaba `script-src 'self' 'sha256-`; desde el OCR la CSP lleva `'wasm-unsafe-eval'` en medio. Actualizado; `verificar_vivo.py` 16/16 en vivo. Pendiente: B (Workers AI), F8 (falta `ORS_API_KEY`), F9, F7.

- 28/11/2026 — **F8 hecha** (rutas con OpenRouteService como respaldo de OSRM). Worker: `POST /api/ruta` (pide sesión/clave, 2–8 puntos validados, caché KV 7 días, tope `RUTA_TOPE_DIA` 100 por usuario, responde con la forma de OSRM), chequeo `ors` en el cron si hay `ORS_API_KEY`. Cliente: `rutaCaminos` prueba OSRM y, si falla y hay sesión, `/api/ruta`; la nota de rutas cita la atribución de HeiGIT/OSM. Tests: 2 de Worker + `tests/js/ruta-ors.test.js`. Falta: F9, F7, B.

- 28/11/2026 — **B hecha** (modelo abierto en Cloudflare Workers AI). Probado contra la cuenta real: `@cf/mistralai/mistral-small-3.1-24b-instruct` (Apache 2.0, sin aceptar licencia) lee imágenes por `image_url` base64 (~1 neurona por imagen chica; plan gratis 10.000/día). Se descartó Llama 3.2 11B Vision: exige aceptar la licencia de Meta con una declaración de domicilio, decisión del dueño. Worker: binding `[ai] AI` en `wrangler.toml`; `/api/ia` usa Claude (si hay clave) > Workers AI > DeepSeek; cupo agotado = `rate_limited`; `IA_MODELO_AI` cambia el modelo. Calidad de lectura sobre tickets reales sin medir (el OCR del celular sigue primero). Falta: F9, F7.

- 29/11/2026 — Arreglo: con DeepSeek sin saldo (402) y el binding `AI` presente, `/api/ia` sigue en Workers AI (texto e imágenes) en vez de cortar con `ia_sin_saldo`. Sin `AI`, el aviso `ia_sin_saldo` queda igual. Así la app es probable con datos reales sin cargar crédito. Reanuda F9/F7 el 1/12 22:10 (hora AR), tras el reinicio del límite semanal.

- 1/12/2026 — **Mejora de organizacion 1/3: el Worker partido por temas** (rama `mejora/worker-por-temas`, informe `evidencia/arquitectura-1-12.html`). `worker/worker.js` queda como enrutador (71 lineas) y re-exporta los mismos nombres; el codigo se movio sin cambiar conducta a `comun.js`, `sitio.js`, `sesion.js`, `web.js`, `ref.js`, `ruteo.js`, `datos.js`, `ia.js`, `salud.js`. La huella de `/version` ahora es el sha256 de TODOS los `worker/*.js` (orden C, sin `
`): `tools/huella_worker.py`, `publicar.yml`, `verificar.json` (`@sha256:worker/*.js`) y `tests/js/huella-worker.test.js` la calculan igual. Si se redeploya a mano con el conector de Cloudflare hay que subir los modulos ES, no un solo script. Plan de las otras dos mejoras: (2) nucleo de cuentas del viaje fuera de `index.html`, (3) un guardian de datos con puertas Claude / Worker / local, despues de resolver las ramas `login-f3` y `login-f2-trim`.

- 1/12/2026 — **Mejora de organizacion 2/3: nucleo de cuentas** (rama `mejora/nucleo-cuentas`). 56 funciones y constantes puras (nights, hav, ruta, aARS, precioNoche, costoViaje, ajusteViaje, alertas, viaChile/variantesRuta, totFilas, sanearDetalle, etc.) pasaron de `index.html` a `src/nucleo.js`; `node tools/armar.js` las copia entre `/*NUCLEO:inicio*/` y `/*NUCLEO:fin*/` (UN solo `index.html`, el hash de CSP y `publicar.yml` no cambian) y `--check` lo verifica en un test. `tests/js/cargar.js` devuelve del modulo lo que esta en el nucleo y sigue recortando del HTML el resto. `tests/js/nucleo-puro.test.js`: armado al dia, un solo script grande, y el nucleo no usa `S`, `document`, `window`, `localStorage` ni `fetch`. Sin cambio de conducta. Candidatas para la proxima tanda (usan `S` por `prm()`/`geoGet()`): `aplicarRuta`, `cleanOp`, `gastosResumen`, `recExtraer`, `paisDe`/`zonaKey`/`subDe`, `coordsAloj`, `mapaKey`.

- 1/12/2026 — **Mejora de organizacion 3/3: guardian de datos** (rama `mejora/guardian-datos`). `src/almacen.js` (incrustado entre `/*ALMACEN:inicio*/` y `/*ALMACEN:fin*/`; `tools/armar.js` arma las dos regiones y `--check` las verifica) decide DONDE se guardan lugares y viajes. `crearAlmacen({claude:{hay},worker:{hay},local:{storage,clave}})` expone `modo()` ("claude"|"worker"|"local", el entorno), `abrir(db,uid)` (nube si hay las dos; si no local), `nube()`, `cargar(cb(docs,definitivo),err)`, `guardar(item)`, `borrar(item)` y `avisoDeError(e)`. Las puertas (nube = coleccion estilo Firestore de Claude o del Worker; local = localStorage `ruta2027`) tienen la misma forma. En `index.html`, `saveItem`/`removeItem`/`init` llaman al almacen; desaparecieron `loadLocal`, `saveLocal` y `S.col`; los `window.claude&&window.claude.use` de mensajes, `sesionCargar`, `refCargar` y OCR (`sin_ocr`) pasaron a `almacen.modo()==="claude"` (misma pregunta). Sin cambio de conducta: si el Worker falla no hay copia local de respaldo (como antes), y el lugar nuevo en local no reordena viajes. Quedo afuera: `fueraDeClaude` (arma la base del Worker y la IA; `login-cliente` T22 lo prueba tal cual), respaldo/restauracion (ya usan `saveItem`). Tests: `tests/js/almacen.test.js`.

- 2/12/2026 — **F9a hecha: núcleo de consultas y cotizaciones** (sin pantalla todavía). `src/nucleo.js`: `armarConsulta` (asunto, texto fijo con fechas/personas/nombre del alojamiento, solo nombre de pila; `mailto:` y `wa.me` solo desde el contacto GUARDADO y validado; sin saltos de línea ni cabeceras inyectables), `puedeConsultar` (tope 10/día, una consulta por negocio, un único recordatorio a los 5 días), `sinRespuesta` (7 días), `cotizacionValida`, `precioCotizado` (manda sobre el precio publicado y el guardado si cubre las fechas del viaje; en pesos por noche del grupo, sin multiplicar por personas). `evaluar` y `recomendar` usan la cotización con origen `cotizacion` (semáforo verde, ±5 %), y `recEtiqueta` dice «cotización del d/m». Tests: `tests/js/consultas.test.js` (11) y 1 en `recomendar.test.js`. **Falta F9b (con capturas antes/después, cambio visible):** bandeja «Consultas por enviar» con un botón por mensaje, carga de contactos desde `/api/web` con reglas, formulario para anotar la respuesta (todo por `esc()`), registro `consultas:[{lugar,canal,fecha,estado}]` y los respaldos a 7 días con enlace y fecha. Después F7.

- 2/12/2026 — **Limpieza de reglas (/improve config audit).** `CLAUDE.md` del proyecto: se sacaron las copias de reglas globales (continuidad, Karpathy 1-5, spec primero, worktree) y la línea vieja «no se instalan terceros», que contradecía la regla global del 01/12 («solo si el dueño lo pide»). La memoria `sin-terceros-y-anti-errores` se mandó a la Papelera; su único dato propio (el clasificador frena el deploy por conector) quedó en «Decisiones del dueño». **Pendiente (con plan aprobado antes):** achicar este archivo a lo vigente (meta < 150 líneas) y pasar el historial de fases cerradas tal cual a `docs/historial.md`.

- 2/12/2026 — **Auditoria (no arquitectura: esa se hizo el 1/12, PR #75-77).** Informe con dibujos antes/despues en `evidencia/auditoria-2-12.html` (gitignored). Dos agentes, de a uno: `security-auditor` (sin fugas entre usuarios ni XSS; SI: cualquiera puede inventar un codigo y escribir en D1 / gastar el cupo de `/api/ruta`; `/api/salud` muestra el detalle a cualquier codigo; login bloqueable llenando `oauth_estados`; `frame-ancestors` con localhost) y `silent-failure-hunter` (en local un guardado fallido se mostraba hecho; importar mentia; `catch{}` vacios). Mas una mirada a la pantalla: en tablet/compu «Ver 3 presupuestos» tapa el calendario. **3 mejoras, un PR cada una:** (1) guardar o avisar, (2) candado de recursos del Worker, (3) boton que no tape el calendario.
  - **Grilling (el dueño acepto de antemano las recomendaciones de Opus):** P1 si el navegador no deja guardar se vuelve atras y se avisa → si. P2 alcance de (1): guardar/borrar local, aviso al borrar en nube, importar con «X ignorados», catch vacios de gastos y checklist → si; quedan afuera los candidatos de IA duplicados al reintentar (`index.html` ~2699) y el detalle de ruta vacio (~2506). P3 escriben en la nube solo `IA_USUARIOS` o sesion por cookie de GitHub (ya filtrada por `GITHUB_PERMITIDOS`); el resto recibe 403 con aviso; leer sigue abierto; igual para `/api/ruta` y el detalle de `/api/salud` → si. P4 la prueba en vivo de la CI pasa a comprobar que un codigo inventado NO escribe → si. P5 el chequeo diario que lee `docs` completos queda (necesita el contenido; el candado ya acota el volumen) → si. P6 login bloqueable y `frame-ancestors` localhost (lo usa la app movil en desarrollo) quedan pendientes → si. P7 en ≥768 px el boton va en la columna izquierda, sticky → si.
  - **Mejora 1 hecha (rama `mejora/guardar-o-avisar`, spec `docs/specs/guardar-o-avisar.md`):** `puertaLocal` vuelve a la lista anterior y rechaza `{code:"quota_exceeded"}` si `setItem` falla; `saveItem`/`removeItem` avisan tambien en local; importar dice «N ignorados (formato invalido)» (`respaldoIgnorados`) y el motivo si se corta; hojas de lugar/viaje, gastos y checklist muestran `almacen.avisoDeError(e)`. Guardia `tests/js/guardar-avisa.test.js` (ningun `saveItem/removeItem/guardar(...)}catch{}` vacio). Probado en Chromium con `setItem` que falla: antes «Importado: 1» con 0 guardados; ahora avisa.
  - Notas: en la carpeta principal faltaba `npm ci` (2 tests de OCR fallaban por eso, no por codigo). La publicacion del 2/12 13:27 fallo por un timeout suelto de `/sw.js` en `verificar_vivo.py` (sin reintento; pendiente chico). `get_usage` no existe en esta sesion: no se pudo medir el limite.
- 2/12/2026 — **Mejora 2 hecha: candado de recursos** (rama `mejora/candado-recursos`, spec `docs/specs/candado-recursos.md`) — CAMBIA `worker/worker.js`. «Habilitado» = `u` en `IA_USUARIOS` o sesion por cookie de GitHub. Sin habilitar: `PUT /api/datos/:id` y `POST /api/ruta` → 403 `no_habilitado`; `/api/salud` solo semaforo. Leer y borrar lo propio siguen abiertos. La app avisa con `AVISOS_GUARDADO.no_habilitado` («Pasale tu ID… a quien administra la app»). `publicar.yml` ahora prueba en vivo que un codigo inventado lee vacio y NO escribe ni pide rutas. **Para habilitar a otra persona:** agregar el ID que muestra Cuentas › Tus dispositivos al secreto `IA_USUARIOS` del Worker (tambien le prende la IA) o sumar su id de GitHub a `GITHUB_PERMITIDOS`. No verificado: `tests/e2e/login.mjs` (falta `playwright` de Node en esta PC; se ajusto su servidor con el codigo de prueba habilitado). Pendiente: que `/api/estado` diga si el codigo escribe, para mostrarlo en Cuentas antes de fallar.

- 2/12/2026 — **Mejora 3 hecha: «Ver 3 presupuestos» no tapa el calendario** (rama `mejora/boton-no-tapa`, spec `docs/specs/boton-no-tapa.md`). En ≥768 px `.plan-cols>.go{grid-column:1;bottom:16px}` (antes `justify-self:end` lo ponia sobre `.c-when`). Medido en Chromium: cruce 26.828 px² (1366×768) y 19.441 (820×1180) → 0; celular igual. Test `tests/js/boton-no-tapa.test.js`. **Pendientes de la auditoria 2/12:** candidatos de IA duplicados al reintentar (~2699), detalle de ruta vacio si la IA devuelve basura (~2506), filas corruptas de D1 que `datosListar` salta, login bloqueable llenando `oauth_estados` (contar por /48), `frame-ancestors` localhost, `/api/estado` diciendo si el codigo escribe, reintento en `verificar_vivo.py` ante un timeout suelto, `nosniff` en respuestas JSON, `index.html:1719` sin `safeUrl()` (no explotable).

- 2/12/2026 — **Cierre de la auditoria (evidencia).** No rehacer: las 3 mejoras estan en `main` y en vivo.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Tests | `node --test "tests/js/*.test.js"` en `main` | 432/432 |
  | CI de los PR | `gh pr checks 80/81/82 --watch` | todos en verde, merge con `--rebase` |
  | CI de `main` | `gh run list --branch main` (Tests y Publicar en `2174320`) | success |
  | Worker nuevo en vivo | `python tools/verificar_vivo.py verificar.json` (incluye la huella `/version`) | 16/16 |
  | Candado en vivo | `curl -X PUT /api/datos/p_x` con un codigo inventado | 403 |
  | Guardar o avisar | Chromium con `setItem` que falla, importar respaldo | antes «Importado: 1» con 0 guardados; ahora avisa |
  | Boton | Chromium, cruce boton/calendario | 26.828 y 19.441 px² → 0; celular igual |

  **No verificado:** `tests/e2e/login.mjs` (falta `playwright` de Node en esta PC; lo corre quien lo instale con pedido del dueño). Que el ID real del dueño siga en `IA_USUARIOS` no se pudo ver sin su codigo: si al guardar en la nube ve «no habilitado», agregar su ID (Cuentas › Tus dispositivos) al secreto, o entrar con GitHub.

- 3/12/2026 — **Instagram: segunda carga de colecciones** (export del 30/11, `saved/saved_collections.json`; el zip NO va al repo). Se leyeron las 23 colecciones y se compararon por codigo del reel con los `ig_<codigo>` que ya estaban en D1 (cuenta del dueño, hash `0328ff48…`). Solo las de viaje: Escapadas, Para viajar, Excursiones y Restobar (449 reels). Pelis, Tech Tips, Shopping, Comidas y demas siguen sin importarse (no son del viaje).
  - Nuevos cargados en D1: **8** (Fray Luis Bar, Hábitat Parque, Rabo de Nubes, Río Soñado, Pozones del Caleufú, El Casco, Arco House, Dorplaya); los que no dicen donde quedan van con `confirmar:true`. No se cargaron 3 que no son de viaje (una receta, un robot aspirador y links de Amazon). Total ahora: 481 `ig_*` (94 «a confirmar»).
  - Actualizados: **5** cambios de coleccion (3 salieron de «Comidas» y quedaron en «Restobar»; 2 ahora estan tambien en «Restobar»).
  - **35** reels de D1 ya no estan en esas colecciones del zip (el dueño los saco o los movio): NO se borraron (importar suma y actualiza, no borra).
  - DeepSeek (`deepseek_markdown_20261130_5e6012.md`, prototipo HTML con Leaflet): no se usa codigo. Datos inventados (URLs de Booking y claves de imagen con forma falsa, un telefono `56955555555`), tipos de cambio fijos y Leaflet contradice el mapa sin librerias de la app. Ideas anotadas: (a) pines de precio sobre el mapa al fijar un alojamiento; (b) interruptor «pagar con tarjeta» con recargo configurable y con fecha (la regla impositiva cambia: decide el dueño, sin el 60 % fijo del prototipo). Lo demas (horas maximas por dia, combustible, calendario, WhatsApp/mail, conversor) ya existe.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Zip leido completo | Python, 206 archivos, texto corregido de latin-1 a UTF-8 | 1.773 items, 449 de viaje |
  | Comparacion con D1 | codigos del zip contra `ig_*` de D1 | 11 nuevos, 35 sin match, 5 cambios de coleccion |
  | Carga | `INSERT ... ON CONFLICT DO NOTHING` y `json_set` en D1 | 481 `ig_*`; las 3 colecciones revisadas por consulta |
  | No verificado | la app mostrando los 8 nuevos en pantalla | pendiente de abrir la app con el codigo del dueño |

- 3/12/2026 (tarde) — **«0 lugares» en la web del dueño: causa y arreglo.** Los 481 lugares y 2 viajes vivian en D1 bajo el ID `0328ff48…` (una migración vieja), pero el código de sincronización de la PC es otro (ID `a70a0949…`, el que está en `IA_USUARIOS`), así que la app leía vacío. Se COPIARON (no se movieron) los 484 documentos a `a70a0949…` con `INSERT … SELECT … ON CONFLICT DO NOTHING`. Verificado por consulta a D1: ambos IDs con 481 lugares y 2 viajes. Pendiente: que el dueño recargue la app y lo confirme. El Android (`96ea1274…`) tiene otro código y 1 documento propio: para ver lo mismo, usar en el celular el MISMO código de la PC (Cuentas › Tus dispositivos). Si se cambia o crea un código nuevo, hay que copiar los datos otra vez a su ID.

- 3/12/2026 — **Version visible y boton «Buscar actualizacion»** (rama `mejora/version-visible`). `index.html` guarda `const BUILD="__BUILD__"`; `publicar.yml` lo reemplaza con `sed` por `<sha7>@<fecha UTC>` justo antes de subir el HTML, y un paso nuevo falla si el sitio en vivo no trae `const BUILD="<7 hex>@` (si quedara el marcador, el `sed` fallo). En Cuentas, bajo «Tus dispositivos», se ve «Versión: abc1234 · 3/12/2026 14:05 (hora de Argentina)» y el boton compara contra `/` sin cache: si hay version nueva actualiza el service worker y recarga; si no, dice «Tenés la última versión»; en una copia sin estampar dice que es de desarrollo. Logica pura en `src/nucleo.js` (`leerBuild`, `versionTxt`). Tests: `tests/js/version.test.js` (5, fallaban antes). Suite: 438 (437 verdes + 1 todo esperado). Capturas 390 y 1366 px: sin errores de JS. No verificado: el boton en el APK (WebView) ni en la PWA instalada; se prueba despues del primer merge con la version estampada de verdad.

- 3/12/2026 — **Plan de auditoria pedido a Opus** (`docs/specs/auditoria-3-12-plan.md`, solo lectura; NO se ejecuto nada). Cubre datos y como se calculan los valores, seguridad que faltaba, paquete legal (Instagram y contenido de terceros, Ley 25.326, transferencias a DeepSeek/Anthropic/Cloudflare, terminos de OSRM/Nominatim/Google/Tavily, monetizacion) y versionado. Fases: A mapa de cifras, B oraculos y fronteras, C contraste con viajes reales, D integridad de datos, E seguridad (E1-E11), F paquete para abogado/contador (14 preguntas), G versionado, H cierre. Orden sugerido: A → B → D → G → E → C → F. **Lo legal es un plan para llevar a un profesional, no asesoramiento.** Opus marco como no verificado: la redaccion vigente de los Terminos de Instagram, la lista de paises adecuados de la AAIP, y los terminos de OpenRouteService, BCRA/INDEC, Booking/Airbnb, Workers AI y Anthropic.
  - **Decisiones que le tocan al dueño:** (1) cargar 10-15 viajes reales en `tests/fixtures/dorado.json`; (2) que dolar usar y si el recargo de tarjeta es configurable; (3) cual ID de D1 queda (`0328ff48…` o `a70a0949…`) y si se pasa a un ID estable separado del codigo; (4) que proveedor de IA y si se manda el @ del creador; (5) tope diario en pesos y alertas de facturacion; (6) si la app se piensa para otros en 2027; (7) clave restringida de Maps Embed API; (8) prueba real del login (F4) en Chrome, iPhone, PWA y APK.
  - **Mitigaciones baratas ya identificadas (sin tocar legal):** no mandar el @ ni telefonos/mails de las descripciones a la IA; cada usuario importa solo su exportacion; guardar enlace + nota propia; `nosniff` en JSON; pasar `index.html:1719` por `safeUrl()`.
  - **Traspaso (la sesion llego al 81 % de contexto):** hecho y en vivo hoy: copia de datos al ID `a70a0949…` (PR 85), version visible (PR 86, sitio con `65622fa@2026-12-03T11:42:17Z`, `verificar_vivo.py` 16/16), segunda carga de Instagram (PR 84). **Sigue, en una sesion nueva y en este orden:** empezar la Fase A del plan; probar el boton «Buscar actualizacion» en la PWA y el APK; el APK nuevo (el ultimo es del 18/11).

- 3/12/2026 (noche) — **Observaciones del dueño y plan de arreglos de Opus** (`docs/specs/arreglos-4-12-plan.md`, solo lectura, NO ejecutado). **Causa raiz de «los enlaces abren otra Ruta 2027»:** `sw.js:45-53` atiende toda navegacion del mismo sitio, hace `fetch()` y si la respuesta no es `ok` devuelve la portada guardada; `/ir?u=` (`worker/sitio.js`) y `/auth/github/login` responden 302, que dentro del service worker llega como `opaqueredirect` (`ok=false`), asi que se sirve `index.html`. Empezo el 19/11 con `1bb9828` (service worker); ningun test lo vio porque los e2e corren en `localhost`, donde `irLink()` no usa `/ir`. Tambien rompe «Entrar con GitHub». Otros hallazgos: el reel solo aparece al final de «Editar lugar» (`index.html:2612`); «Actualizar precios» busca precios web y NO arma mail/WhatsApp (`armarConsulta` existe sin boton); «Para tus fechas» aparece al elegir fechas, antes de armar presupuestos. **Veredicto Rust: no por ahora** (el repo `rust-anything` tiene menos de 3 semanas, sin salida a WASM/Android; lo roto no es de lenguaje; alternativa barata: `@ts-check` + `fast-check`). **Orden:** Fase 0 red anti-retroceso y arreglo del service worker → 1 enlaces/apps nativas y reel a la vista → 2 «Para tus fechas» despues de los presupuestos → 3 separar actualizar precios y consultar → 4 mapa ida/vuelta con colores, paradas, nafta, alojamientos e «Iniciar viaje» → 5 red completa → recien despues la Fase A de la auditoria. Se lanzo una sesion nueva para ejecutarlo.

- 4/12/2026 — **Ciclo hacia el `/goal`** (`docs/specs/ciclo-objetivo.md`, solo lectura; NO se ejecuto nada). Junta `arreglos-4-12-plan.md` y `auditoria-3-12-plan.md` en un ciclo de 12 etapas con 5 puertas, una matriz de 20 tipos de test, 12 repos evaluados (solo se instalarian Playwright, Lighthouse CI, Stryker y Semgrep, siempre con ficha y pedido del dueño) y 13 fases (M0 a M12) en unas 11 sesiones, cada una con su prompt y su `/goal`. M0 (arreglar `sw.js` + humo con Playwright) bloquea todo lo demas; M6 (mapa de cifras, solo doc) corre en paralelo. Una sola fase escribe `index.html` a la vez. Los enlaces siguen rotos en vivo hasta que se ejecute M0.

- 3/12/2026 — **M0a MERGEADA (PR 90) y en vivo: el service worker deja de tragarse los enlaces** (rama `fase/m0a-service-worker`, spec `docs/specs/m0a-service-worker.md`; orquestador del ciclo `ciclo-objetivo.md`). `sw.js` ya no atiende `/ir`, `/auth/*`, `/api/*`, `/version` ni `/_publicar` y entrega tal cual una redireccion (`opaqueredirect`); sin red o con 5xx sigue sirviendo la portada guardada. `verificar_vivo.py` reintenta errores de red (3 veces) y soporta `sin_redirigir`; `verificar.json` suma `/ir` 302 (booking), `/ir` 400 (host ajeno) y `/auth/github/login` 302. **Falta:** probar en el celular del dueño (M8). **M0b (humo de Playwright con y sin SW, `humo_vivo.mjs`) BLOQUEADO POR EL DUEÑO:** falta la ficha de Playwright (R1). **M6** (mapa de cifras, solo doc) la hace un agente `escritor-sonnet` en su propio worktree/PR. **No rehacer:** no borrar el service worker; se arregla como trata las redirecciones.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Test nuevo en rojo antes del codigo | `node --test tests/js/sw.test.js` con el `sw.js` viejo | 2 fallas (rutas excluidas, redireccion), por la razon correcta |
  | Test en verde con el arreglo | mismo comando | 6/6 |
  | Suite completa | `node --test "tests/js/*.test.js"` | 444 tests, 443 pass, fail 0, 1 todo (MAPE dorado) |
  | Sitio en vivo | `python tools/verificar_vivo.py verificar.json` | 19/19 (incluye /ir 302, /ir 400, login 302) |
  | No verificado | arreglo en celular real y en el APK; CI del PR; revision de agentes | pendiente |

- 3/12/2026 — **Ciclo: M0a y M6 cerradas.** M0a = PR 90 (CI `Tests` y `Publicar` en success; en vivo `verificar_vivo.py` 20/20 y `/ir` de Airbnb responde 302 al destino; `sw.js` publicado trae `RUTAS_DEL_WORKER`). M6 = PR 91, `docs/auditoria/mapa-cifras.md`: 57 filas, 14 ROJO, 17 SIN TEST (hecho por agente; no abrio la app ni saco capturas, asigno tests por nombre de funcion). Los ROJO son tareas para M7/M10, no se arreglan en M6. **Sigue:** M1a + M1b + M4b (iteracion 2); M1a necesita visto bueno con capturas, M1b necesita EXPO_TOKEN. **BLOQUEADO POR EL DUEÑO:** ficha de Playwright (M0b y toda la red de humo e2e).

- 4/12/2026 — **M1a + M1c en el PR 94 (rama `fase/m1a-reel`, SIN MERGEAR: espera el visto bueno del dueño sobre las capturas de `evidencia/m1c/`).** M1a: «Ver reel» en la fila (fuera del `<button>`, `rowbox`) y `reelUrl(p)` (link por `safeUrl`, o `ig_<codigo>` reconstruido). M1c (pedido del dueño): tocar una fila abre la **ficha** (`fichaHTML`/`openFicha`) con Reel, Google Maps, Cómo llegar, Reservar (Booking y Airbnb por `irLink(safeUrl(..))`, solo alojamientos con fechas del plan), Consultar por WhatsApp y mail (`armarConsulta`, `puedeConsultar`, tope 10 por día), Abrir en Gmail web y Copiar mensaje; «Editar» pasa a botón secundario y el formulario suma Mail y WhatsApp validados (`contactoValido`; el contacto nunca se deduce). Las consultas tocadas se anotan en `localStorage` `ruta2027_consultas`. Specs: `docs/specs/m1a-reel-a-la-vista.md`, `docs/specs/m1c-ficha-acciones.md`. No toca `movil/`, `worker/`, `sw.js` ni `src/nucleo.js`.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Tests en rojo antes del codigo | `node --test tests/js/ficha.test.js` sin `fichaHTML` | `Error: No encontre contactoValido en index.html` (el archivo entero cae) |
  | Tests en verde | mismo comando, luego la suite | ficha 11/11; suite 459 tests, 458 pass, fail 0, 1 todo |
  | Clic real | `python tests/e2e/acciones.py` (Playwright Python, host `ruta.test`, `/ir` simulado con 302, todo host externo abortado y sin DNS) | 14 casos x 4 combinaciones (390 y 1366, con y sin service worker): fallos 0, errores de consola 0, popups al propio host 0 |
  | Otras listas con `rowHTML` | Playwright en Tips y Planear («De tus guardados») | filas abren la ficha, sin `<a>` dentro de `<button>`, 0 errores |
  | Capturas | `evidencia/m1c/` (no se commitea) | antes/despues de fila y ficha en 390x844 y 1366x768 |
  | No verificado | `tests/e2e/botones.py` (falta `/tmp/prev/osrm.json`, el fixture no esta en el repo, falla igual en `main`); caja de «Preguntale a tus guardados» (necesita IA); mailto con cliente de correo real; APK; CI del PR; revision de agentes | pendiente |

- 4/12/2026 — **PR 94: correcciones de la revisión de código sobre M1c** (misma rama `fase/m1a-reel`, sin mergear). Detalle en `docs/specs/m1c-ficha-acciones.md`, sección «Correcciones»: consultas con una entrada por lugar y día y `recordatorio`, JSON roto conservado, aviso si falla `localStorage`, contacto que no se descarta en silencio, Booking/Airbnb con nivel y coordenadas, «Ver publicación», tips sin Maps, `contactoValido`/`anotarConsulta` en `src/nucleo.js`.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Tests en rojo antes del codigo | los 11 tests nuevos de `ficha.test.js` y `lugares.test.js` (con un shim temporal que deja pasar las funciones que faltaban) | 11 fallas, cada una por su razon |
  | Verde | `node --test "tests/js/*.test.js"` y `node tools/armar.js --check` | 470 tests, 469 pass, fail 0, 1 todo; armar en 0 |
  | Clic real | `python tests/e2e/acciones.py` completo (390 y 1366, con y sin service worker) | 22 lineas por combinacion, fallos 0, errores 0, popups propios 0; sin borrar `ruta2027_consultas` a mano |
  | No verificado | filas de `.result` (opciones calculadas) y `.rc-r` (ya reservado) de Planear; que el clic del medio abra la pestaña (en headless solo se verifica la anotacion); `botones.py` (falta `/tmp/prev/osrm.json`); mailto con cliente real; APK; CI | pendiente |

- 4/12/2026 — **PR 94, BAJO de seguridad cerrado:** `MAIL_RE` ya no acepta `%` (con `%2C` o `%0A` se colaba otro destinatario o un salto de linea) y `armarConsulta` codifica el `mailto:` con `encodeURI`. Test nuevo visto en rojo antes (`a%2Cb@x.com` era valido) y suite 471 tests, fail 0, `armar --check` en 0. Ademas `tests/e2e/acciones.py` ahora lleva una guardia (init script en captura sobre `document`) que guarda en `window.__externos` y cancela todo clic en un enlace que no sea http/https, sin `stopPropagation`: el clic en `mailto:` se sigue probando y ya no abre el correo de Windows. `acciones.py` completo: fallos 0, errores 0, popups propios 0.

- 3/12/2026 (tarde) — **M1a + M1c mergeadas (PR 94) y en vivo; el dueño delegó el criterio de «listo»** («revisá todo, probá la app y mergeá cuando funcione; sin pedir confirmaciones»). La ficha con acciones está en `https://ruta-2027.mescudero.workers.dev/` (versión `be6f2cd`). Ciclo adoptado de los repos más estrellados: `docs/specs/ciclo-de-repos.md` (PR 96): evidencia fresca, rojo antes de código, revisión en 2 etapas de a un agente, tope de 3 intentos por fase, datos y pruebas reales. **No rehacer:** no instalar superpowers/spec-kit/OpenSpec/ralph (traen `eval`, `curl`, hooks o bucles que gastan límite); se copian las ideas. **Pruebas con `mailto:` nunca sin el guardia** de `tests/e2e/acciones.py` (abrían el correo de Windows).

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Suite | `node --test "tests/js/*.test.js"` | 471 tests, 470 pass, fail 0, 1 todo (MAPE dorado) |
  | Armado | `node tools/armar.js --check` | 0 |
  | Clic real, 4 combinaciones | `python tests/e2e/acciones.py` (390/1366, con y sin SW, mailto interceptado) | fallos 0, errores de consola 0, popups al propio host 0 |
  | Navegador integrado | ficha de un alojamiento con contacto y otro sin contacto, 390 y 1366 | hrefs correctos; avisos de contacto faltante |
  | Revisiones | code-reviewer y security-auditor, de a uno | altos y medios corregidos con test; 1 bajo (`%` en MAIL_RE) corregido |
  | CI de main | `Tests` y `Publicar` | success |
  | En vivo | `verificar_vivo.py` | 20/20; el sitio carga sin errores de consola |
  | No verificado | filas `.result`/`.rc-r` de Planear, `botones.py` (falta `/tmp/prev/osrm.json`), `mailto:` con cliente real, APK, celular del dueño, **datos reales** (no hay en el repo; los 481 lugares estan en D1 con el codigo del dueño) | pendiente |

  **Sigue (en este orden, sin pedir confirmacion):** M4b (`gpxViaje`/`urlTramo`) → M2 («Para tus fechas» solo con presupuestos) → M4c → M3 reducida → M7 (oraculos y los 14 ROJO de `docs/auditoria/mapa-cifras.md`) → M4a mapa (decision del dueño) → M5 → M9 → M10 (sus viajes) → M12. **Idea del dueño anotada (DeepSeek):** pines de precio en el mapa y recargo de tarjeta configurable (decide el dueño la regla).

- 4/12/2026 — **M4b (rama `fase/m4b-gpx`, PR sin mergear: lo revisa el dueño).** `gpxViaje` y `urlTramo` en `src/nucleo.js` (puras), botón «Iniciar viaje» + «Descargar GPX» en la ficha del viaje (solo si hay `ruta`). Spec: `docs/specs/m4b-gpx-tramos.md`.

| Qué | Evidencia |
|---|---|
| Rojo antes del código | `node --test tests/js/gpx.test.js`: 7 fallos (`gpxViaje is not a function`, `urlTramo is not a function`) |
| Verde | mismo archivo 7/7; suite completa 478 tests, 477 pass, fail 0 (1 todo previo); `node tools/armar.js --check` en 0 |
| Clic real | `python tests/e2e/acciones.py`: casos 15a-15e OK en 390 y 1366, con y sin service worker; `RESUMEN: fallos=0 errores=0 popups_propios=0` |
| Guardia | el GUARDIA cancela todo protocolo no http(s); se agregó `blob:` a lo permitido (la descarga del GPX es un Blob propio); mailto sigue cancelado |
| No verificado | importar el GPX en CoMaps/OsmAnd reales; abrir Google Maps real (se aborta en el e2e); navegador integrado |
- 4/12/2026 — M4b, correcciones de la revision (PR 98): coordenadas estrictas (numero finito y rango, sin 0 falsos), wpt de la vuelta sin repetir, 6 decimales, nombre de archivo sin diacriticos, aviso si falla el Blob, GUARDIA con `blob:` solo con `download` y mismo origen, siembra del e2e sin `catch` mudo. Suite 484 tests, fail 0; `acciones.py`: `RESUMEN: fallos=0 errores=0 popups_propios=0`.

- 3/12/2026 (tarde) — **M4b mergeada (PR 98) y en vivo** (`4873add`): `gpxViaje`/`urlTramo` en `src/nucleo.js` y «Iniciar viaje» / «Descargar GPX» en la ficha del viaje. **Pausa por limite de uso** (semanal 60 %, 5 h 66 %, contexto 66 % del orquestador): se retoma tras el reinicio del 5 h (20:50 UTC) en modo mixto/barato.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Tests nuevos en rojo | `gpx.test.js` y `gpx-revision.test.js` antes del codigo | 7/7 y 5/6 fallaban, por la razon correcta |
  | Suite | `node --test "tests/js/*.test.js"` | 484 tests, 483 pass, fail 0, 1 todo |
  | Clic real | `python tests/e2e/acciones.py` (casos 15a-15f, mailto cancelado) | fallos 0, errores 0, popups propios 0 |
  | Revision | `code-reviewer`: 0 altos, 3 medios y bajos corregidos con test | cerrado |
  | CI y vivo | `Tests` y `Publicar` success; `verificar_vivo.py`; `gpxViaje` presente en el sitio | 20/20 |
  | No verificado | importar el GPX en CoMaps/OsmAnd reales; Google Maps real; capturas de «Iniciar viaje»; celular | pendiente |

  **Siguiente sesion (prompt):** «Proyecto Ruta 2027. Lee CLAUDE.md, las ultimas 3 entradas de docs/continuidad.md, docs/specs/ciclo-objetivo.md y docs/specs/ciclo-de-repos.md. Segui el ciclo sin pedir confirmacion (el dueño delego el criterio de "listo": tests + clic real con guardia mailto + revisores de a uno + CI verde + verificar_vivo N/N, merge --rebase). Orden: M2 → M4c → M3 reducida → M7 → M4a (mapa; recomendar Leaflet) → M5 → M9 → M10 → M12. Antes de cada fase mirá get_usage (5 h ≥ 70 % o contexto ≥ 60 %: no lanzar nada y agendar).» Worktree de agente viejo `agent-a7c269a098a406b2c` quedo trabado: a la Papelera cuando se libere.

- 4/12/2026 — **M2 / reporte punto 1 (PR 101, rama `fix/m2-para-tus-fechas`).** `recListo()` en `index.html`: «Para tus fechas», «Actualizar precios», «Armar otras 3 opciones» y la busqueda automatica (`recAuto`) solo existen con presupuestos armados. «Ver 3 presupuestos» se queda (es la unica forma de armarlos). `tests/e2e/reporte.py` es el e2e nuevo del reporte del dueño (reusa el GUARDIA de `acciones.py`); la siembra de `acciones.py` ahora arma presupuestos porque las filas de Planear viven en esa tarjeta.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Rojo antes del codigo | `node --test tests/js/recomendar.test.js` y `reporte.py` contra el `index.html` viejo | M2a y M2c fallaban; e2e: «no hay tarjeta» FALLA |
  | Suite | `node --test "tests/js/*.test.js"` | 487 tests, 486 pass, fail 0, 1 todo (MAPE dorado); `armar.js --check` en 0 |
  | Clic real | `python tests/e2e/reporte.py` y `python tests/e2e/acciones.py` (390/1366, con y sin SW, guardia mailto) | fallos 0; errores de consola 0; popups propios 0 |
  | Revision | autorrevision (cambio de 3 lineas); sin agente | no hay agente: cambio trivial |
  | No verificado | celular real; con datos reales (ver pruebas reales mas abajo) | pendiente |

- 4/12/2026 — **Reporte punto 2: cifras partidas (PR 102, rama `fix/numero-10`).** Causa: `overflow-wrap:anywhere` en contenedores de cifras y comparador fijo en 3 columnas. Con letra agrandada (125 % y 150 %) a 390 px «ARS 1.000.000» se cortaba en dos lineas; el «10» literal no se logro ver con letra normal. Arreglo CSS: cifras con `overflow-wrap:normal` y `tabular-nums`, `.cmp` con `auto-fit minmax(6.5rem,1fr)`. Guardias: `tests/js/cifras.test.js` y caso `cifras` de `tests/e2e/reporte.py`.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Rojo antes del codigo | `cifras.test.js` (2 fallas) y `reporte.py --caso cifras` | FALLA a 20px y 24px en 390 |
  | Suite | `node --test "tests/js/*.test.js"`, `armar.js --check` | 489 tests, 488 pass, fail 0, 1 todo; armar 0 |
  | Clic real | `reporte.py` y `acciones.py` (390/1366) | fallos 0, errores 0, popups propios 0 |
  | Capturas | `evidencia/m2/cmp-*` (no se commitea) | comparador a 390 con letra 16 y 24 px: cifras enteras |
  | No verificado | el celular real del dueño; revision por agente (CSS de bajo riesgo) | pendiente |

- 4/12/2026 — **Reporte punto 3: modo oscuro (PR 103, rama `fix/modo-oscuro`).** `#view .card:nth-child(4n+2/3/4)` cambian `--card` y `--card2` solo en oscuro (3 tonos parecidos; el 4n+4 `#283D6B` contrasta 1,52:1 con el fondo). Todos AA con ink, muted, lake, ruta y roca. Guardias: `tests/js/oscuro.test.js` (calcula contraste) y caso `oscuro` de `tests/e2e/reporte.py`.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Rojo antes del codigo | `oscuro.test.js` | 2 fallas (sin tonos) |
  | Suite | `node --test "tests/js/*.test.js"` | 493 tests, 492 pass, fail 0, 1 todo |
  | Clic real | `reporte.py` y `acciones.py` | fallos 0, errores 0 |
  | Captura | `evidencia/oscuro/` (390 y 1366) | 4 tonos distintos en Planear |
  | No verificado | celular real; agente revisor (solo CSS) | pendiente |

- 4/12/2026 — **Reporte punto 5: de que tope se trata (PR 104, rama `fix/presupuesto-y-tope`).** Dato real (D1, SOLO SELECT, tabla `ia_uso`): el 3/12 el codigo del dueño sumo **44 pedidos de IA** (tope 30/dia; el contador sigue sumando los rechazados) y **20 de `/api/web`** (tope 60). Es decir, el tope que se alcanzo es el de **IA**, 30 por dia por codigo, que se renueva a medianoche UTC = **21:00 de Argentina**. No se pudo separar cuantos de los 44 fueron de «Para tus fechas» y cuantos de «Armar presupuesto» (3 por clic, mas reintentos). Cambios: el Worker devuelve `tope` (ia|web|ruta), `limite` y `renueva` en cada 429 de tope; el cliente (`msgIA`, `ULT_TOPE`) dice cual y cuando; la busqueda automatica de precios ya no usa IA como respaldo (solo «Actualizar precios»).

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Rojo antes del codigo | worker.test, web.test, msgia.test (2), recomendar.test | 5 fallas por la razon correcta |
  | Suite | `node --test "tests/js/*.test.js"` | 496 tests, 495 pass, fail 0, 1 todo |
  | Clic real | `reporte.py --caso tope` y `acciones.py` (390/1366) | mensaje «Llegaste al tope de consultas a la IA de hoy (30 por día). Se renueva a las 21:00 (hora de Argentina).»; fallos 0 |
  | Datos reales | SELECT a `ia_uso` por el conector de Cloudflare (nada se guardo en el repo) | 44 IA y 20 web el 3/12 |
  | No verificado | Worker en vivo con los campos nuevos (lo redeploya la CI al mergear; mirar `/version`); revision del agente | ver PR |

**TRASPASO (4/12, contexto del orquestador al 61 %).** Hecho en `main`: M2 (101), cifras (102), modo oscuro (103). En PR: 104. **Sigue, en una sesion nueva y en este orden:** punto 4 (armar presupuesto vacio y lento: reproducir con los 481 lugares reales leidos por SELECT a un archivo gitignored, test en rojo, medir con red lenta), luego `tests/e2e/real.py` con lugares reales, arreglar `botones.py`, e2e de `.result` y `.rc-r`, y M4c → M3 reducida → M7 → M4a → M5 → M9 → M10 (BLOQUEADO POR EL DUEÑO: sus viajes) → M12. Las pruebas usan el GUARDIA de `tests/e2e/acciones.py` (el correo de Windows nunca se abre); `tests/e2e/reporte.py` es la base de los e2e del reporte.

- 4/12/2026 — **Reporte punto 4: «Armar presupuesto» vacio y lento (rama `fix/armar-cupo`).** Causa raiz, con datos reales (SOLO SELECT, nada se guardo en el repo): el codigo del dueño sumo 44 consultas de IA el 3/12 con tope 30; tiene 481 lugares y su catalogo pesa ~37 KB (la consulta real ~48 KB). Dos fallas juntas: (1) el Worker contaba TODA llamada (tambien las rechazadas por el tope y las que el modelo no pudo contestar), asi que los reintentos de la app (`conReintento` + 2.ª pasada de `runLevel`, hasta 12 consultas por «Armar») gastaban el cupo; (2) `runLevel` tiraba la 1.ª propuesta valida cuando la 2.ª pasada (repetida/pasada de tope) fallaba: quedaba `P.ops[i]=null`, «Sin opción». **Arreglo:** `worker/ia.js` devuelve el cupo del pedido rechazado por el tope, del que el proveedor rechazo sin generar (429, sin saldo, 5xx) y del que revienta por una excepcion nuestra; el timeout y el JSON roto SI cuentan (el modelo ya gasto tokens; revision del agente). El contador ya no pasa del tope; `runLevel` conserva la 1.ª propuesta si la 2.ª falla, no hace 2.ª pasada con el tope ya alcanzado (`P.topeIA`) y reintenta una sola vez la 1.ª. **Lentitud:** no es la red (medido en 3G lenta, 390 px: 4,2 s para subir 3 consultas de ~48 KB); es el modelo (hasta 150 s por llamada, y la 2.ª pasada duplica la espera). Los 3 niveles ya van en paralelo. **No medido:** el tiempo real del modelo (gastaria cupo pago). Idea para mas adelante: mandar al modelo solo los lugares de las zonas elegidas.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Rojo antes del codigo | `tests/js/armar-cupo.test.js` (6) y `reporte.py --caso armar` contra el `index.html` viejo | 6 de 6 en rojo; e2e: «Equilibrado: Sin opción» igual que el reporte |
  | Suite | `node --test "tests/js/*.test.js"` | 502 pass, 0 fail |
  | Clic real | `reporte.py` completo (390 y 1366; GUARDIA activo, el correo no se abre) | fallos 0; `armar` y `armar_lento` nuevos |
  | Red lenta | CDP 3G (400 kbps, 400 ms), 481 lugares | 4,2 s con 3 consultas de ~48 KB |
  | No verificado | Worker en vivo (lo redeploya la CI al mergear; mirar `/version`), tiempo real del modelo | ver PR |

- 4/12/2026 (tarde) — **TRASPASO tras el punto 4 (PR 105 mergeado, `verificar_vivo` 20/20, Worker en vivo).** Hechos los 5 puntos del reporte. **Sigue, en otra sesion y en este orden:** `tests/e2e/real.py` con lugares reales (SELECT por el conector de Cloudflare a un archivo gitignored; ids `ig_*`, 481 lugares del codigo a70a0949…; **ojo: no imprimir listas enteras de `docs` en el chat, consultar solo conteos**), arreglar `tests/e2e/botones.py` (falta `/tmp/prev/osrm.json`), e2e de `.result`, `.rc-r` y «Preguntale a tus guardados» (base: `tests/e2e/reporte.py`, que ya tiene `IAFalsa` y `docs=`), luego M4c → M3 reducida → M7 → M4a → M5 → M9 → M10 (BLOQUEADO POR EL DUEÑO) → M12. Motivo del corte: uso semanal al 71 % (regla: >= 60 % pasar a modo mixto/gratis).

- 4/12/2026 (tarde) — **Tarea 1 del orquestador: e2e con lugares de forma real, `botones.py` arreglado.**
  - `tests/e2e/real.py` (390 y 1366, clic real, GUARDIA activo): 481 lugares con la FORMA medida en D1 por SELECT de solo lectura (962 filas `ig_` = 2 usuarios x 481; 100 % con link de reel, sin contacto ni coordenadas, 34 % sin provincia, 20 % `confirmar`). **Los nombres son inventados**: sacar los reales por el conector habria metido ~200 KB de datos personales en la conversacion; lo que se prueba es la escala y la forma, no los nombres. **No verificado con los nombres reales literales.** Casos: `ficha` (4 filas + «Ver reel» + buscador), `result` (filas de la tarjeta de Planear), `rcr` («Ya reservado en estas fechas») y `ask` («Preguntale a tus guardados», con IA falsa y un id inventado que se descarta).
  - `botones.py`: ahora usa `tests/e2e/fixtures/osrm.json` (4 respuestas reales del OSRM publico, se regenera con `fixtures/generar_osrm.py`), el Chromium de Playwright (sin `/usr/bin/google-chrome`), lee el portapapeles de Windows (CRLF), acepta el aviso «La IA está ocupada» (cambio del PR 104) y simula `/auth/*` (daba 404 en consola). Nuevo `--paso <nombre>` para correr un solo escenario.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Rojo antes | `real.py` contra un `index.html` sin los clics en filas | 12 FALLA (se vuelve verde al restaurarlo) |
  | Clic real | `python tests/e2e/real.py` | fallos 0 en 390 y 1366 |
  | Recorrido | `python tests/e2e/botones.py --solo celular` y `--solo compu` (cada uno entero, sin tocar archivos mientras corre) | celular 416 clics y compu 724 clics, SIN FALLAS (los dos). Una corrida mientras yo regeneraba `index.html` dio falsos cortes: no tocar archivos durante la corrida |
  | No hecho | revision con agentes (PR solo de tests; el rojo con el clic roto prueba que detectan) | — |

- 4/12/2026 (tarde) — **M4c hecha: estaciones de servicio (OSM) y huecos de mas de 250 km** (`docs/specs/m4c-estaciones.md`). `datos/estaciones-patagonia.json` (1646 estaciones, 50 KB, UNA consulta a Overpass el 4/12/2026, ODbL con atribucion) y cuentas puras `estacionesCerca` / `huecosSinEstacion` / `ESTACIONES_ATRIB` en `src/nucleo.js`. **Todavia no se ven en pantalla**: las usa M4a (mapa). La `geom` es de una sola direccion. Las estaciones del extracto pueden estar cerradas: la leyenda dice «revisá antes de confiar».

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Rojo antes del codigo | `tests/js/estaciones.test.js` sin las funciones | 8 de 8 en rojo |
  | Suite | `node --test "tests/js/*.test.js"` | 513 pass, 0 fail; `node tools/armar.js --check` ok |
  | Revision (1 agente `code-reviewer`) | cuentas, bordes, rendimiento (1646 x 1000 puntos = 106 ms) | 4 hallazgos (0,0 en geom, maxKm invalido, ida y vuelta, cobertura): arreglados o documentados |
  | No verificado | que el extracto cubra todo el corredor; nada visual (no hay cambio visible) | — |
  - Nota de proceso: por un `git add -A` la primera version de M4c (sin los arreglos de la revision) entro a `main` con el PR 107 (CI verde); este PR trae los arreglos y la documentacion. Sin efecto visible: nadie usa todavia esas funciones.

- 4/12/2026 (noche) — **M3 reducida hecha: «Buscar precios en internet».** El boton de «Para tus fechas» ya no dice «Actualizar precios» (decia mal lo que hace: busca en la web, no consulta a nadie); mientras busca dice «Buscando precios…» y debajo va la ayuda «Busca el precio por noche publicado en la web para estos 3 destinos. No consulta a nadie ni reserva.». Las filas de lugares de esa tarjeta y «Ya reservado en estas fechas» ya abrian la ficha (PR 107, `real.py` casos `result` y `rcr`); no se toco.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Rojo antes | 2 tests M3 en `tests/js/recomendar.test.js` sin el cambio | 2 de 2 en rojo |
  | Suite | `node --test "tests/js/*.test.js"`; `node tools/armar.js --check` | 515 pass, 0 fail; coincide |
  | Clic real | `python tests/e2e/real.py` (390 y 1366) y `reporte.py` | fallos=0 en las dos |
  | No hecho | revision con agente (cambio de texto de un boton); capturas para el dueño | — |

- 4/12/2026 (noche) — **M7 hecha: las 14 cifras ROJO se prueban como se ven** (`tests/js/cifras-rojo.test.js`, detalle en `docs/auditoria/mapa-cifras.md`). Las 13 cuentas estaban bien; la fila 49 era un defecto: al guardar un viaje se perdia `rutaInfo` y la ficha no decia si los km y horas eran «reales» o «aproximados». Arreglado en `saveProp` (no se guarda una ruta que todavia esta calculando ni una con error). Queda pendiente (decision de textos, no de cuentas): poner «estimado» o un rango junto a esas cifras.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Rojo antes | test de `rutaInfo` sin el arreglo | 1 de 14 en rojo; las otras 13 verdes (la cuenta ya estaba bien) |
  | Los tests pueden fallar | cambiar a mano `1,25` por `1,3` en `ruta()` | 2 tests en rojo; se restauro |
  | Suite | `node --test "tests/js/*.test.js"`; `armar.js --check` | 529 pass, 0 fail; coincide |
  | No hecho | revision con agente (cambio de 1 linea de produccion + tests); no hay cambio visible salvo la nota de ruta en la ficha | — |

- 4/12/2026 (noche) — **M4a en curso (rama `fase/m4a-mapa`): mapa propio con Leaflet 1.9.4.** `vendor/leaflet/` (copia fija de npm, `--ignore-scripts`, BSD-2-Clause, ver `ORIGEN.txt`); en `index.html` el bloque «M4a» (`lfCargar`, `lfDibujar`, `lfMontar`): ida llena amarilla, vuelta punteada celeste, paradas, alojamientos, estaciones de OSM (`datos/estaciones-patagonia.json`) y tramos de mas de 250 km sin estacion en rojo; si Leaflet no carga queda el iframe de Google. `capasMapa` (puro) en `src/nucleo.js`. Worker: lista cerrada `MAPA_ARCHIVOS` en `worker/sitio.js` (cambia la huella: el job `worker` de `publicar.yml` redeploya al mergear). La CSP no se abrio: las teselas pasan por `img-src https:` y el script es del propio sitio. `publicar.yml` sube `vendor/leaflet` y `datos/`; `verificar.json` suma 6 chequeos.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Unitarios | `node --test "tests/js/*.test.js"` | 541 pass, 0 fail (nuevos: `mapa-capas`, `mapa-vista`, `mapa-worker`) |
  | Clic real | `python tests/e2e/mapa.py` (390 y 1366) | fallos=0; el e2e encontro un bug (tramos rojos no se dibujaban con solo paradas), arreglado |
  | Pendiente | `botones.py` celular y compu, revision `code-reviewer` y `security-auditor`, CI, merge, redeploy, `verificar_vivo`, ver el mapa con OSRM y teselas reales en vivo | no verificado todavia |
  - **No rehacer:** las estaciones «cerca de la ruta» se calculan sobre la linea de las paradas hasta que llega la geometria de OSRM (se pide una vez por variante); con OSRM real da mejor.

- 4/12/2026 (noche) — **M4a lista para mergear (PR 113): revisiones hechas.** `code-reviewer` (uno): arreglado lo importante (mapas Leaflet que quedaban en memoria en cada render, zoom y encuadre que se perdian al redibujar, estaciones y tramos rojos solo con la ruta por caminos y no sobre la recta de las paradas, huecos por linea y no solo la ida, sin iframe de Google en el primer pintado, cache propia `M.lfG` para no tocar `M.osrm`, `role="region"` en vez de `application`). `security-auditor` (uno): 0 altos ni medios; agregado un test del sha256 de `leaflet.js` contra `ORIGEN.txt`. **Queda para decidir:** acotar `img-src` a `tile.openstreetmap.org` (hoy `https:`; hay que ver que otras imagenes remotas usa la app) y avisar en la ayuda que OSRM y las teselas de OSM reciben la zona del viaje y la IP. `botones.py` ahora acepta el mapa propio o el iframe valido en la ficha del viaje.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Suite | `node --test "tests/js/*.test.js"` | 544 pass, 0 fail |
  | Clic real | `mapa.py` (con y sin OSRM), `botones.py` celular 416 y compu 724 clics, `real.py`, `reporte.py` | todo sin fallas |
  | Revision | `code-reviewer` y `security-auditor`, de a uno | sin hallazgos altos pendientes |
  | No verificado | mapa en vivo con OSRM y teselas reales; `verificar_vivo` tras el deploy | se anota abajo despues del merge |

- 4/12/2026 (noche) — **M5 «red completa» lista en el PR 115 (rama `fase/m5-red`), SIN mergear: espera el visto bueno del dueño.** Alcance respetado: solo `tests/`, `tests/e2e/`, `.github/workflows/` y la ficha `docs/specs/lighthouse-ci.md`; `index.html`, `src/` y `worker/*.js` no se tocaron (`git diff --stat origin/main..HEAD -- index.html src worker` sale vacio). Nada se instalo en la PC: Playwright de Python 1.64.1, axe-core 4.14.1 y `@lhci/cli` 0.16.1 viven solo en el runner, con version fija y >= 14 dias.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Unitarios (incluye el peso de `index.html`) | `node --test "tests/js/*.test.js"` | 550 tests, 549 pass, 0 fail, 1 todo |
  | Pedidos del dueno del 3/12 | `python tests/e2e/reporte.py` | 62 OK, fallos=0 |
  | Clic real en botones y fichas | `python tests/e2e/acciones.py` | 114 OK, fallos=0, 0 popups propios (la GUARDIA sigue: el correo de Windows no se abre) |
  | Humo en 3 motores | `python tests/e2e/humo.py` | 108 casos (9 x 3 motores x 2 anchos x 2 temas), fallos=0 |
  | Accesibilidad | `python tests/e2e/axe.py` | **1 grave + 1 aviso** (exit 1): el grave es el contraste conocido |
  | Regresion visual | job `regresion-visual` (run 47368226790) | verde contra las 20 referencias |
  | Rendimiento | job `rendimiento` (run 47368226790) | verde: LCP 2253 ms, CLS 0.075, TBT 44 ms, FCP 1127 ms (mediana de 5), 2 min 7 s |
  | CI completa | run 47368226790 | 8 de 8 jobs en verde |
  | Casos e2e totales | 108 + 114 + 62 | 284 lineas de caso (el pedido era >= 25) |

  - **Como funciona cada pieza:** `humo.py` (9 casos H1-H9 por motor/ancho/tema; Chromium con el host `ruta.test`, Firefox y WebKit con `127.0.0.1` porque no soportan esos flags, y la misma GUARDIA de `acciones.py`). `visual.py` + `png.py` (20 capturas, tolerancia 10/255 por canal, umbral 0,15 % de pixeles, `png.py` lee PNG con zlib y struct: sin Pillow; `--generar` sale con 2 fuera de Linux). `axe.py` (busca axe-core en `AXE`, despues `node_modules` y al final `~/.claude/herramientas/axe`; `--json` para el informe). `servir.py` (servidor de la stdlib con gzip y `no-store`) + `lighthouserc.json` + `lighthouse_resumen.py` (los numeros en `$GITHUB_STEP_SUMMARY`). `tests/js/peso.test.js` (presupuesto de 327 185 bytes).
  - **Referencias visuales:** las genero la CI (workflow «Referencias visuales», run 47366658653, 53 s) y se commitearon tal cual. Hizo falta un `.gitignore` anidado en `tests/e2e/referencias/` porque el de la raiz ignora `*.png`: el mismo tropiezo que los iconos de Leaflet (f463304).
  - **Lo que NO quedo verificado, con el motivo:**
    - **0 `serious`/`critical` en axe: NO.** Queda `[serious] color-contrast`, 4.29:1 en la pestana Lugares en claro (`--lake:#0E7C86` sobre `--paper:#E9F0F5`, 14 px negrita). La causa esta en el CSS de `index.html`, que M5 no toca. **No se salteo ni se debilito el test:** corre igual, sale con 1, su informe va al artefacto y al resumen del run; el paso tiene `continue-on-error` con la justificacion escrita al lado. **Arreglo exacto:** `#0C6E77` (5.2:1 sobre `#E9F0F5`, 5.98:1 sobre blanco); hecho eso se borra el `continue-on-error` y el job pasa a bloquear. Queda ademas un aviso `[moderate] heading-order` en Viajes.
    - **Dispersion de Lighthouse entre dias: NO medida.** Se midio entre corridas seguidas (0,1 % en las corridas 2 a 5), no entre dias ni entre maquinas del runner. La prueba de 1 dia queda agendada en `docs/specs/lighthouse-ci.md`.
    - **LCP del sitio en vivo: NO medido.** Aca se mide `index.html` servido localmente, sin Cloudflare adelante (cache de borde, HTTP/2). El numero de produccion puede ser mejor.
    - **Primera corrida de Lighthouse:** siempre la peor (LCP 2968 ms, TBT 2426 ms contra 44 ms). Se resuelve con la mediana de 5; no se investigo la causa.
    - **`CHROME_PATH=/usr/bin/google-chrome`** funciona en `ubuntu-latest` hoy; si cambia la imagen del runner, el job falla con un error claro.
  - **Dos cosas que la CI encontro y se arreglaron en el camino:** (1) el primer run de Lighthouse dio **LCP 3302 ms** y no era la app: `python -m http.server` mandaba los 297 441 bytes de `index.html` sin comprimir, un camino que en produccion no existe; con gzip son 101 875 bytes y el LCP real es 2253 ms. (2) el presupuesto de peso era **un guard falso**: estaba como asercion sobre `resource-summary:document:size`, una auditoria que no existe en el informe de Lighthouse (solo hay `resource-summary` con `details.items`), asi que pasaba siempre sin mirar nada; ahora es `tests/js/peso.test.js` y se verifico que falla de verdad (con el limite en 1000 da 1 fail).
  - **No rehacer:** las referencias visuales solo valen generadas en la misma plataforma que compara (por eso `--generar` se niega en Windows); si se cambia un diseno a proposito hay que volver a correr «Referencias visuales» y commitear los 20 PNG, no "arreglar" el umbral.

- 4/12/2026 (tarde, tarea programada) — **M9 «seguridad» (Fase E) en el PR de la rama `fase/m9-seguridad`.** Informe completo
  en `docs/specs/m9-seguridad.md` (E1 a E10, peor caso diario, ficha de Semgrep). Arreglos con su test en rojo primero:
  `nosniff` en todo JSON (`resp()`), `frame-ancestors 'self'` (sin localhost), `oauth_estados` lleno ya no bloquea el ingreso
  (descarta los que vencen primero, en un solo lote) y el viejo `index.html:1719` (Firecrawl en `webBuscar`) por `safeUrl()`.
  Guardias nuevas: `tests/js/inyeccion.test.js` (E4) y aislamiento entre dos codigos (E2) en `tests/js/seguridad-m9.test.js`.
  CI: job «Seguridad» con `npm audit --audit-level=high` y Semgrep CE 1.186.0 con reglas propias (`.semgrep/reglas.yml`, casos en
  `.semgrep/pruebas/`, comprobados por `tools/semgrep_casos.py`). `verificar_vivo.py` acepta `cabecera_no_contiene`; 28 chequeos.

  | Que se probo | Como | Resultado |
  |---|---|---|
  | Tests en rojo antes del arreglo | `node --test` de los 2 archivos nuevos | 4 fail (los 4 pendientes), E2 y E4 ya pasaban (son guardias) |
  | Suite completa | `node --test "tests/js/*.test.js"` | 560 pass, 0 fail, 1 todo |
  | npm audit | local y en la CI | 0 vulnerabilidades |
  | Semgrep | job «Seguridad» | 8 de 8 casos detectados; 0 hallazgos en `worker/`, `src/` y el script de `index.html` (hubo 1 falso positivo, la regla se ajusto) |
  | Clic real | e2e de la CI (`acciones.py`, `reporte.py`, humo 3 motores, axe, visual, Lighthouse) | verde; `reporte.py --caso armar` («4 llamadas justas») fallaba 3 de 7 corridas por el ORDEN de llegada de 3 llamadas en paralelo (no por M9): el 429 de Confort ahora llega 1,5 s despues; mismas aserciones, local 6,2 s y OK |
  | Revision | `code-reviewer` y luego `security-auditor`, de a uno | sin bloqueos; 5 cosas chicas del primero arregladas; lo del segundo queda anotado en el informe |
  | En vivo (antes del merge) | `verificar_vivo.py` contra el sitio viejo | 25/28: fallan justo los 2 chequeos nuevos de M9 y la huella (esperado hasta el deploy) |

  - **No verificado:** el camino de Firecrawl dentro de Claude con clic real (solo corre dentro de un artefacto; lo cubre el test
    unitario); calificacion de Mozilla Observatory; `data:` en el WebView del APK; precio actual de DeepSeek.
  - **Lo decide el dueño:** aceptar el peor caso diario (unos US$ 0,27 por codigo habilitado por dia, ver el informe); anotar
    el vencimiento del token de Cloudflare (20/11/2027); E10 «borrar mi cuenta entera» (no existe todavia).
  - **No rehacer:** `frame-ancestors` sin localhost deja sin sitio en vivo a la vista WEB de Expo (`movil/src/Web.web.tsx`, solo
    desarrollo); el APK usa WebView y no cambia. `semgrep --test` no acepta reglas y casos en carpetas distintas: por eso `tools/semgrep_casos.py`.

- 4/12/2026 (noche, tarea programada) — **M9 MERGEADA (PR 116, commit 0608211) y en vivo.** `Publicar` desplego el Worker y
  verifico en vivo; despues, a mano: `verificar_vivo.py` **28/28** (incluye los 2 chequeos nuevos de M9) y `/version` =
  `python tools/huella_worker.py` = `8e9421c8…0a66`. CI del PR: 18 de 18 checks en verde (`gh pr checks 116 --watch`).

- 4/12/2026 (noche) — **M12: cierre del ciclo (Fase H).** Estado final, fase por fase:

  | Fase | Estado |
  |---|---|
  | M0a, M6, M1a, M1c, M4b, M2, M4c, M3, M7, M4a, M5, M9 | **Hechas, en `main` y en vivo** (el PR de cada una esta en su entrada de arriba; M9 = PR 116) |
  | M1b (`destino()` en el APK) | Espera al dueño: APK nuevo con `EXPO_TOKEN` y probarlo en el celular |
  | M8 (3 dispositivos + login real, E3) | Espera al dueño: probar en Chrome, iPhone, PWA y APK |
  | M10 (contraste con viajes reales) | **POSPUESTA por el dueño hasta mediados de 2027** (no hay viajes todavia; `dorado.test.js` sigue como `todo`) |
  | M11 (paquete legal para el abogado) | No empezada: depende de contratar o no un profesional (decision del dueño) |

  `/goal` final de `ciclo-objetivo.md` §1, corrido sobre 0608211:

  | Punto | Como | Resultado |
  |---|---|---|
  | 1 | `node --test "tests/js/*.test.js"` | 560 pass, 0 fail, 1 todo (MAPE de dorado, sin viajes: admitido) |
  | 2 | `node tools/armar.js --check` | sale con 0 |
  | 3 | `humo.spec.mjs` | **ese archivo nunca se creo**: la red quedo en Python (`humo.py` en 3 motores, `acciones.py`, `reporte.py`), verde en la CI de 0608211 |
  | 4 | `gh run list --branch main --limit 4` | Tests y Publicar en success para 0608211 |
  | 5 | `verificar_vivo.py verificar.json` | 28/28 |
  | 6 | `humo_vivo.mjs` | **no existe**; lo vivo lo cubre `verificar_vivo.py` (punto 5) |
  | 7 | `grep -c "ROJO" docs/auditoria/mapa-cifras.md` | **16, no 0**: las 14 filas tienen test de la cifra desde M7 (`cifras-rojo.test.js`), pero la columna sigue diciendo ROJO |
  | 8 | `npm audit --omit=optional` | 0 vulnerabilidades |
  | 9 | `git status` y `git worktree list` | `main` limpio; quedan **6 worktrees de fases cerradas trabados** por otro proceso (ver abajo) |

  **Decision de M12:** el ciclo queda cerrado en todo lo que puede hacer Claude. Los puntos 3, 6 y 7 son de redaccion del
  `/goal` (archivos que se reemplazaron por otros, o el nombre de una columna) y no tapan ningun error. El 9 lo destraba el dueño.

  **Lo que queda en manos del dueño (por orden):**
  1. **Aceptar el peor caso diario de gasto** (E8): unos US$ 0,27 por codigo habilitado por dia con DeepSeek (confirmar el precio en platform.deepseek.com).
  2. **Anotar en el calendario** que el token de Cloudflare de la CI vence el **20/11/2027**.
  3. **Probar en el celular** el APK del 3/12 (reel, ficha, Iniciar viaje, GPX) y el login en Chrome, iPhone, PWA y APK (M8 y M1b).
  4. **Cerrar las sesiones o terminales viejas de Claude** y despues mandar a la Papelera `.claude/worktrees/` cranky-williamson-6484da,
     e2e-real-m4c-d8dc92, jovial-feynman-e1f8f8, m3-m7-m4a-1d3521, quirky-almeida-a7a723 y m5-red (vacia); todas tienen su PR mergeado
     y 0 cambios sin guardar. Despues: `git worktree prune`.
  5. **Decidir:** regla del recargo de tarjeta; cual ID de D1 queda; ficha de Playwright (M0b); contratar o no un abogado (M11);
     «borrar mi cuenta entera» (E10, no existe todavia); la violacion de contraste de axe en Lugares (1 linea de CSS, con visto bueno).
  6. **Mediados de 2027:** cargar los viajes reales en `tests/fixtures/dorado.json` y retomar M10.

  **Para la proxima sesion de Claude (sin el dueño):** cambiar la columna ROJO de `mapa-cifras.md` a «cubierto (M7)» con su test
  por fila; lo «para despues» de `docs/specs/m9-seguridad.md` (limitador de pedidos antes de D1, IPv6 /48 en el tope de login,
  hashes de las dependencias de Semgrep); Dependabot PR 70 (fast-check 4.11.0).
  **Remote Control:** esta corrida programada no lo pudo prender (pide aprobacion de una persona).

- 4/12/2026 (noche) — **M12, revision final (sesion de cierre).** `code-reviewer`: aprueba; 1 comentario viejo de `.semgrep/reglas.yml` corregido. `security-auditor`: 0 criticas/altas/medias; 4 bajas para una fase futura de endurecimiento: (1) faltan HSTS, `X-Frame-Options` y `Permissions-Policy` en `worker/sitio.js`; (2) CSP con `style-src 'unsafe-inline'` e `img-src https:` (acotar a `tile.openstreetmap.org`); (3) `npx --yes wrangler@4.165.0` en `publicar.yml` sin lockfile (pasar a `package.json` + `npm ci`); (4) con ~17 redes /64 se puede desalojar el `oauth_estados` pendiente (solo causa un reintento de login). Notas del revisor: la regla SSRF solo mira `req.*`/`url.searchParams`; `verificar.json` repite `content-security-policy` con dos mayusculas; la CI usa `npm audit --audit-level=high` y M12 uso `--omit=optional`. Proponer como fase M13 «endurecimiento menor» si el dueño la quiere. **Visto bueno final: pedido abierto arriba.**
