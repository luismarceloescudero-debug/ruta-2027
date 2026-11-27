# Fase 5 — Recomendaciones («Para tus fechas»)

Estado: **Preguntas resueltas el 27/11 (decisiones tomadas con Opus, por pedido del dueño). Falta el visto bueno de las capturas antes de codear. No hay código.** Spec del 27/11/2026.

## 0. Qué es la Fase 5

**Resuelto 27/11:** Fase 5 = recomendaciones. Android/iOS pasa a **Fase 6 — app instalable** (ya tiene su guía de prueba del
APK y no depende de este código; una fase por sesión).

## 1. Qué existe hoy (para no duplicar)

- **Planear** ya arma 3 presupuestos con IA (`runLevel`): elige `o.lugares` entre los guardados según fechas, zonas,
  monto, transporte y personas. Cuesta una llamada a la IA, tiene tope diario y tarda.
- **Lugares** lista todo agrupado por región, con filtros de región/tipo/estado y un buscador. No ordena por fechas ni
  por plata.
- Datos reales que alcanzan para recomendar sin IA: `estado` (`quiero`/`reservado`/`visitado`), `tipo`, `region`,
  `localidad`/`provincia`, `precio` (texto libre, `precioNoche` ya lo interpreta para alojamientos), coordenadas en la
  caché `geoGet(p)`, `S.plan` (`salida`, `desde`, `hasta`, `monto`, `moneda`, `personas`, `transporte`, `horas`,
  `paises`, `zonas`), `FINDES`/`FERIADOS`, `alertas(o)` (paso cerrado en invierno, finde largo), `enZonas`, `excluido`.
- No existe ninguna pantalla de «sugerencias». Esto es nuevo.

## 2. Objetivo

Que, con las fechas y el presupuesto ya cargados en Planear, la app le muestre al dueño **qué destinos de sus lugares
guardados le convienen ahora**, con el motivo de cada uno y **con precios reales y actualizados** (decisión del dueño
27/11: «siempre preferir datos reales, en vivo o con demora; si se precarga, que se actualice en el momento»).
La tarjeta sale al instante con lo guardado (cada precio con su fecha) y **se refresca sola con precios en vivo**.

En palabras simples: hoy hay que pedirle a la IA que arme el viaje. Esto es la lista corta de «mirá, de lo que ya
guardaste, esto entra en tus fechas y en tu plata», que se ve al instante y después se corrige con precios de hoy.

## 3. Alcance (decidido 27/11)

- Una tarjeta **«Para tus fechas»** dentro de **Planear**, debajo de fechas, monto y zonas (ahí el botón «Probar con $X» cambia el monto y se ve al toque; Lugares se abre seguido y gastaría búsquedas sin estar planeando).
- Lee `S.plan`. Se muestra solo si hay fechas; sin fechas no aparece.
- Agrupa por **destino** (localidad+provincia), no por lugar suelto: hasta **3 destinos**, cada uno con hasta **3
  lugares guardados** y 1 línea de motivos («a 310 km · entra en tu presupuesto · finde largo»).
- Máximo 3 destinos × 3 lugares, sin «ver más» (entra en 390 px y mantiene el refresco en 3 consultas).
- Tocar un lugar abre el mismo detalle de hoy (`openPlace`). Botón «Armar presupuestos con este destino» que fija
  `S.plan.zonas`/`foco` y abre Planear (usa lo existente, no una IA nueva).
- Función pura `recomendar(S.places, S.plan, geo, hoy)` → arreglo ordenado. Sin DOM, testeable.

### Reglas de puntaje (todas deterministas)

1. **Se descartan**: `tipo==="tip"`, `estado==="visitado"`, `excluido(p)`, fuera de `enZonas(p)`.
2. **Distancia** (siempre local, sin red; OSRM solo se usa al abrir la ruta de un destino): con coordenadas, `hav(origen, lugar)×1,25` km; se descarta si pasa de `horas × 70 km/h` ×1 día por
   sentido (tope = lo que el dueño dijo aguantar). Sin coordenadas: no se descarta, pierde puntos y dice «ubicación a
   confirmar». Sin origen: se omite el filtro y se avisa.
3. **Presupuesto**: costo estimado = `precioNoche × noches × habitaciones` (alojamientos) + `precio` por persona/entrada de
   los demás cuando se pueda leer; **solo se compara con el monto si hay precio**. Sin precio → «sin precio cargado»,
   nunca se inventa. Pasa de `monto` → baja o se marca «se pasa por $X» (P5).
4. **Fechas/temporada**: `alertas` existentes (paso cerrado en invierno, finde largo). Una alerta de bloqueo saca el
   destino; una informativa suma un chip.
5. **Estado**: los `reservado` dentro de fechas y zonas van en una franja aparte **«Ya reservado en estas fechas»** (una línea cada uno). No cuentan en los 3 destinos ni se refrescan en vivo (su precio ya está fijado). `quiero` normal.
6. Desempate: más lugares `quiero` en el destino, luego orden alfabético (resultado estable).

## 3b. Datos en vivo (decisión del dueño, 27/11)

Regla: **un precio nunca se muestra como actual si no lo es.** Cada precio lleva su etiqueta: «de hoy 14:05» (en vivo),
«hace 3 h» (caché) o «guardado el 12/10» (precarga vieja).

0. Etiquetas de frescura: «visto hoy 14:05 en <dominio>», «visto hace 3 h», «guardado el 12/10». Un precio de la web es **precio
   publicado orientativo, no una cotización para tus fechas**: el precio exacto se ve con el link de `busquedaAloj` (Booking/Airbnb con
   check-in/check-out), que va siempre al lado.
1. **Al instante** (0 red): se calcula con los precios guardados, cada uno con su fecha de carga.
2. **Después, en segundo plano** (política P9: automático solo si el precio del destino tiene más de 24 h, una vez por día; botón **Actualizar precios** que respeta la caché de 1 h; tope propio del cliente de 12 consultas por día para recomendaciones, para no comerse las 60 que comparte con Planear; nada se refresca al cambiar filtros o monto): para los destinos mostrados (máx. 3) se piden precios actuales por `/api/web` (Tavily, ya
   existente, con caché KV de 1 h y tope diario `WEB_TOPE_DIA`) y se recalcula. Manda el precio en vivo; si falla o no hay
   resultado, queda el guardado **marcado como viejo**, nunca escondido.
3. Se prefieren páginas oficiales (municipio, parque, bodega) a resúmenes de buscadores, y se muestra el dominio. Un precio en vivo solo se acepta si pasa `fueraDeZona` y `safeUrl` y trae un monto legible (nada de inventar).
4. El precio en vivo hallado se **guarda con fecha** (precarga que se actualiza al abrir): la próxima vez sale al instante
   y se vuelve a refrescar.
5. Costo: pocas consultas por vista y respetan el tope diario. Si se agota, la tarjeta sigue con los guardados y lo dice.
6. ¿Cambia el Worker? Probablemente no (se reutiliza `/api/web`). Si hiciera falta, redeploy ANTES del merge.

### Presupuesto que no alcanza (decisión del dueño)

- Si **ningún** destino entra en el monto: **«No hay propuestas para $800.000»**, con el mínimo real («lo más barato hoy:
  $1.050.000 en Luján de Cuyo, de hoy 14:05») y un botón **«Probar con $1.050.000»** que carga ese monto en Planear y
  **pide confirmación** antes de cambiarlo.
- Sin monto cargado: se **propone el mínimo estimado**, marcado «sugerido», y se confirma con un toque (no cambia en silencio).
- Los que se pasan del monto, habiendo otros que entran, van **al final** con «se pasa por $X».
- Cada destino lleva su **motivo** en palabras corrientes.

## 3c. Fuentes abiertas (P10, decisión 27/11)

Honestidad primero: **no existe fuente abierta de precios de Booking ni Airbnb** (APIs solo para socios; scrapear viola sus términos).
OSM dice qué alojamientos hay, casi nunca el precio. Con `/api/web` sí se consiguen tarifas publicadas en páginas oficiales
(campings, parques, bodegas, entradas) y «desde $X» orientativos. Con Tavily sin clave el límite es compartido y a veces falla:
«quedó el guardado, con fecha» será el caso común, no la excepción.

- **Se adopta ahora (sin dependencias nuevas, CSP igual):** distancia haversine ×1,25 local; OSRM público solo al abrir una ruta;
  Nominatim/OSM como hoy (una consulta por segundo, desde la caché `geoGet`; sin geocodificar en lote); búsqueda por `/api/web`
  (la clave queda en el Worker y el proveedor es intercambiable sin tocar el cliente).
- **Para después (cada una con ficha `decision-del-dueno`):** mapa abierto con Leaflet copiado dentro de `index.html` y teselas de
  OSM u OpenFreeMap; link `geo:` «Abrir en mi app de mapas» (Organic Maps, OsmAnd; mejor en Android que en iOS).
- **No conviene:** SearXNG autoalojado (necesita servidor con mantenimiento, no corre en el plan gratis de Cloudflare, solo
  reenvía a Google/Bing, y las instancias públicas son terceros sin verificar); Valhalla público (no suma sobre OSRM); MapLibre
  (pesado para un solo archivo).

## 3d. Respaldo provisorio con DeepSeek (decisión del dueño, 27/11)

Regla del dueño: **open source ante todo; si no hay alternativa abierta real, usar la API de DeepSeek** (el dueño carga algo
de crédito) **de forma provisoria**.

- Qué es abierto y qué no: los modelos de DeepSeek son de pesos abiertos (licencia permisiva), pero la **API es un servicio
  pago de un tercero**. Por eso es un respaldo provisorio, con fecha de revisión, y no la base del diseño.
- Para qué se usa: **solo para leer** el texto que ya trajo `/api/web` y sacar de ahí un monto y su origen. **DeepSeek no
  navega ni conoce precios de hoy**: sin resultados de la web no hay precio, y nunca se le pide que «recuerde» o «estime» uno.
- Orden de fuentes de un precio: 1) tarifa publicada en página oficial (extracción por reglas, sin IA); 2) si las reglas no
  alcanzan, extracción por DeepSeek del mismo texto; 3) el precio guardado, marcado como viejo.
- Etiqueta honesta: lo sacado con IA dice «leído por IA de <dominio>, a confirmar», nunca «precio de hoy» a secas.
- Va por `/api/ia` existente (clave en el Worker, `IA_USUARIOS`, tope diario `IA_TOPE_DIA`=30). El tope propio del cliente
  para recomendaciones (12/día) cuenta consultas web **y** de IA juntas.
- Plata: antes de una corrida grande se mira el saldo del dueño; sin saldo o con tope agotado, la tarjeta sigue con lo
  guardado y lo dice, sin errores en pantalla.
- Revisión: cuando exista una alternativa abierta autoalojable sin mantenimiento (o un modelo abierto en Workers AI de
  Cloudflare, ya evaluado en la Fase 3), se reemplaza. Anotar la fecha de revisión en `docs/continuidad.md`.

## 3e. Diseño (últimas decisiones del dueño, a respetar)

La tarjeta **no inventa estilo**: reutiliza el diseño vigente «Cristal» (16/11, `impeccable`, comando `adapt`).

- Tokens y clases existentes (`.card`, `.chip`, `.pill`, `.hint`, `.region`); **sin colores ni sombras nuevos fijos**.
- Modo claro y oscuro: **texto nunca blanco en oscuro**; badges y bloques sólidos (no translúcidos).
- Tamaños en `rem` con la base fluida actual; nada en `px` para texto.
- Teléfono (<768): barra de pestañas inferior y el botón fijo «Ver 3 presupuestos» sobre ella; la tarjeta **no los tapa** y
  deja espacio abajo. Tablet (≥768): riel lateral. Compu (≥1200): menú lateral y, en Planear, formulario arriba y resultados
  **abajo a todo el ancho** (decisión del 17/11): la tarjeta va ahí, no en una columna fija.
- Sin scroll horizontal (`overflow-x:clip`, no `hidden`, para no romper el botón sticky).
- Textos largos (dominios, nombres) parten en vez de ensanchar la página (`overflow-wrap`).
- Antes de implementar se muestran capturas **reales** (celular 390×844 y compu 1366×768, claro y oscuro, vacío/«sin
  fechas»/«no hay propuestas») y se espera el visto bueno del dueño (regla del proyecto, punto 6).

## 4. Criterio de éxito (medible)

1. Con los datos de muestra de `tests/e2e/recorrido.py` (plan Mendoza, 24–28/03/2027, $800.000), `recomendar` devuelve
   solo destinos de Cuyo cercanos; **ningún** `visitado`, `tip` ni fuera de zona.
2. Mismo `S.places`+`S.plan` → **misma salida** (determinista, orden estable).
3. Tiempo: 455 lugares reales (volumen del dueño) en **< 100 ms** el primer pintado (tope de test 500 ms para no ser frágil).
4. Primer pintado: **0 llamadas** de red. Refresco: **como máximo 3** consultas a `/api/web` por vista, sin bloquear la
   pantalla; si fallan, sigue con los precios guardados marcados con su fecha (el test cuenta `fetch`).
4a. El segundo pintado del mismo día, con precios de menos de 24 h, hace 0 consultas.
4b. Ningún precio se muestra sin etiqueta de frescura; un precio en vivo reemplaza al guardado y queda guardado con fecha.
4c. Si nada entra: «No hay propuestas para $X», mínimo estimado y botón; el monto no cambia sin confirmación.
5. Cobertura de la tarjeta en celular 390×844 y compu 1366×768: sin scroll horizontal, sin errores de consola.
6. La suite sigue en verde (hoy 173) + los tests nuevos de la sección 6.

## 5. Invariantes (rompen el merge si fallan)

- Todo link pasa por `safeUrl()` antes de guardarse o mostrarse (los lugares traen `link`).
- Todo texto que entra a `innerHTML` pasa por `esc()` (nombre, localidad, motivos, moneda). Test de veneno como
  `esc-vistas.test.js`, con control de mutación.
- Lo leído por IA se rotula «leído por IA de <dominio>, a confirmar»; DeepSeek solo extrae de resultados de `/api/web`, nunca inventa ni recuerda precios.
- La clave de DeepSeek vive solo en el Worker (ya existe); el cliente no la ve.
- Ningún precio se rotula como cotización para las fechas: solo «precio visto», con fecha y dominio.
- La Fase 5 no geocodifica en lote ni consulta OSRM para ordenar.
- Los precios en vivo entran por `/api/web` (ya filtrado); el cliente no llama a buscadores nuevos (la CSP no cambia).
- Sin claves en el cliente. Sin dependencias nuevas (`package.json` de la raíz sigue siendo solo de tests).
- Idealmente sin cambios en `worker/worker.js` (se reutiliza `/api/web`); si hay que tocarlo, redeploy antes del merge.
- Nunca se inventa un precio, una distancia ni una ciudad: sin dato, se dice «sin dato».
- No se modifica ni borra ningún dato guardado (solo lectura de `S.places`).
- `index.html` sigue siendo un solo archivo y los datos nunca salen del dispositivo para esta función.
- La CSP del Worker no cambia (no hay hosts nuevos).

## 6. Tests que deben fallar antes del código (solo lista; no se implementan en esta sesión)

Archivo previsto: `tests/js/recomendar.test.js`.

1. Sin `desde`/`hasta` → devuelve `{estado:"sin_fechas"}` y ninguna recomendación.
2. Descarta `visitado`, `tip`, `excluido` y fuera de `enZonas`.
3. Respeta la distancia máxima (`horas`); un lugar a 1.200 km queda afuera con 7 h/día.
4. Lugar sin coordenadas: no se descarta, aparece con «ubicación a confirmar» y puntaje menor.
5. Sin origen (`salida` vacía): no filtra por distancia y devuelve el aviso.
6. Presupuesto: alojamiento que no entra queda marcado/descartado según P5; sin precio nunca se descarta ni se inventa.
7. `precio` en USD/CLP se convierte con `aARS` igual que en `precioNoche` (no se duplica la lógica: se reutiliza).
8. Alerta de paso cerrado en invierno saca el destino; finde largo suma el chip.
9. Los `reservado` salen en la franja aparte y no ocupan los 3 destinos.
10. Agrupa por destino: máx. 3 destinos × 3 lugares; el resto no aparece.
11. Determinismo: mezclar el orden de `S.places` no cambia la salida.
12. Rendimiento: 455 lugares < 500 ms.
13. Veneno: HTML/comillas en nombre, localidad, moneda y nota → ninguna etiqueta en la vista (con mutación de `esc()`).
14. Veneno: `link` con `javascript:` no se renderiza (`safeUrl`).
15. Primer pintado sin `fetch`; el refresco hace como máximo 3 y no bloquea.
15b. Con `fetch` simulado que devuelve un precio de hoy: reemplaza al guardado, queda con fecha y la etiqueta dice «de hoy».
15c. Con `fetch` caído o tope diario agotado: se ven los guardados con «guardado el …», sin error en pantalla.
15d. Precio en vivo con monto ilegible o de otro país: se descarta y queda el guardado.
15e. Ningún destino entra: «No hay propuestas para $X», mínimo y botón; el monto no cambia sin confirmar.
15f. Sin monto cargado: propone el mínimo «sugerido»; confirmar lo guarda, ignorar no cambia nada.
15k. Extracción por IA con `fetch` simulado: devuelve monto + dominio y la etiqueta dice «leído por IA… a confirmar».
15l. Si la respuesta de la IA no trae un monto que aparezca en el texto de la web, se descarta (nada inventado).
15m. Sin resultados web no se llama a la IA para «adivinar» un precio.
15n. IA sin saldo / `ia_no_autorizada` / `tope_diario`: la tarjeta sigue con lo guardado, sin error visible.
15o. El tope de 12 por día cuenta web + IA juntas.
15p. Diseño: sin texto blanco en oscuro, sin `px` en `font-size` de la tarjeta, sin scroll horizontal a 390 y 1366 px, y no tapa el botón sticky (Playwright).
15h. Con el precio de menos de 24 h no hay `fetch` automático; el botón «Actualizar precios» sí consulta.
15i. Se respeta el tope de 12 consultas por día del cliente.
15j. La etiqueta incluye el dominio y nunca dice «precio para tus fechas».
15g. Los que se pasan del monto van al final con «se pasa por $X».
16. Catálogo vacío / un solo lugar / todos visitados → mensaje vacío claro, sin excepción.
17. Fechas invertidas (`hasta < desde`) o 0 noches → `{estado:"fechas_invalidas"}`.
18. Un doc corrupto (campos `null`, `nombre` numérico) no rompe la lista.
E2E (Playwright, extender `tests/e2e/recorrido.py`): capturas de la tarjeta en celular y compu, claro y oscuro, estado vacío
y estado «sin fechas»; 0 `pageerror`.

## 7. Casos borde

- Plan sin monto → se muestra sin comparar plata (no se asume 0).
- Moneda USD en el plan y precios en ARS (o al revés): se convierte con `aARS`; si no hay tipo de cambio, «sin dato».
- Precio por persona vs por noche vs por semana: reutilizar la interpretación de `precioNoche`; lo ilegible = «sin precio».
- Lugares fuera de Argentina con `paises` que no los incluye: no aparecen (es `enZonas`).
- Dos localidades con el mismo nombre en distinta provincia (caso Santa Rosa): el destino se agrupa por localidad **y**
  provincia/país, nunca solo por nombre (lección de `fix-lugares.md`).
- 0 resultados tras filtrar: decir **por qué** («ninguno entra en 7 h de manejo; probá con más horas»).
- Fechas en el pasado: avisar, no recomendar.
- Fecha dentro de un feriado puente aún no decretado (`FERIADOS` incompleto, pendiente del 14/11): la tarjeta no inventa
  puentes.
- Datos en D1 vs `localStorage`: se lee `S.places` ya cargado; si `S.mode==="loading"`, no se calcula.
- Cambiar tema claro/oscuro y pantalla ancha: usa los tokens existentes, sin colores nuevos fijos.

## 8. REA — cómo lo resuelven otras apps (ideas, nunca código ni textos)

Revisión de memoria sobre el comportamiento conocido de cada app; **no se verificó en vivo en esta sesión** (ahorro de
límite). Si el dueño quiere, se re-verifica antes de construir.

| App | Qué hace | Se copia | Se descarta y por qué |
|---|---|---|---|
| **Wanderlog** | Guarda lugares en listas por destino, los ordena en mapa/día y sugiere sumar lugares cercanos a los que ya elegiste | Agrupar por destino y mostrar cercanía a lo ya guardado | Sugerir lugares *nuevos* de su catálogo: acá solo se recomienda lo que el dueño ya guardó (sus reels) |
| **TripIt** | Arma el itinerario a partir de reservas (mails) y avisa conflictos de fechas | Tratar `reservado` como dato firme y avisar si pisa las fechas | Leer mails: pide acceso a la casilla y datos de terceros |
| **Google Travel / Explore** | Con fechas y presupuesto muestra destinos con precio estimado y distancia | «Fechas + plata → destinos» como entrada principal; chip con el motivo | Precios en vivo de hoteles: no hay fuente abierta; se usa el precio publicado visto en la web más el link con fechas |
| **Polarsteps** | Diario y mapa del viaje hecho, estadísticas de lo recorrido | Marcar `visitado` y no volver a sugerirlo | La parte social/seguimiento en vivo: no es el objetivo y expone ubicación |
| **Roadtrippers** (extra) | Filtra paradas por desvío máximo de la ruta | Tope de distancia según horas de manejo | Rutas con paradas pagas: ya existe el mapa propio |

Idea transversal tomada: **mostrar siempre el porqué** de cada sugerencia (distancia, plata, fecha). Descartada: una
puntuación numérica visible («87 %»), porque no explica nada y se discute.

## 9. Preguntas (todas resueltas el 27/11)

- **P9.** RESUELTA 27/11 (Opus): refresco automático solo si el precio del destino tiene más de 24 h (una vez por día), botón «Actualizar precios», tope del cliente de 12 por día.
- **P10.** RESUELTA 27/11 (Opus): ver sección 3c.

- **P1.** RESUELTA 27/11 (Opus): sí, Fase 5 = recomendaciones; Android/iOS pasa a Fase 6.
- **P2.** RESUELTA 27/11 (Opus): dentro de Planear, debajo de fechas, monto y zonas.
- **P3.** RESUELTA 27/11 (Opus): 3 destinos × 3 lugares, sin «ver más».
- **P4.** RESUELTA 27/11 (Opus): los reservados van aparte, en la franja «Ya reservado en estas fechas».
- **P5.** RESUELTA 27/11: se muestra al final con «se pasa por $X»; si nada entra, «No hay propuestas para $X» + mínimo + botón de confirmar.
- **P6.** RESUELTA 27/11 (Opus): solo los países tildados en Planear (`enZonas`).
- **P7.** RESUELTA 27/11: NO es solo con reglas. Datos reales: al instante con lo guardado (con fecha) y refresco en vivo por `/api/web`. «Sugerir con IA» queda para después.
- **P8.** RESUELTA 27/11: sí, con motivos en palabras corrientes.

## 10. Fuentes

- Reglas de uso de Nominatim (1 consulta/s, sin lote) y del servidor demo de OSRM (sin garantía); `busquedaAloj` ya existe en `index.html` y se reutiliza.
- `docs/continuidad.md` (Fases 0–4, notas 16–25/11), `docs/specs/fix-lugares.md`, `index.html` (`recomendar` no existe; se
  apoyará en `enZonas`, `excluido`, `precioNoche`, `aARS`, `hav`, `geoGet`, `alertas`, `FINDES`).
- Wanderlog, TripIt, Google Travel, Polarsteps, Roadtrippers: conocimiento general sobre su funcionamiento (sin copiar
  código, marcas ni textos).
