# Números reales y cuentas exactas (fases F0–F9)

Estado: **Plan aprobado en lo grueso por el dueño (27/11/2026); sin código todavía.** Una fase por sesión y por PR. Los hallazgos de la sección 3
salen de una lectura de Opus y **NO están verificados**: la F0 los prueba con tests que fallan antes de tocar nada.

## 0. En simple (para el dueño)

La app hoy mezcla números buenos (lo que cargaste, los precios que lee en vivo) con supuestos fijos (nafta, peajes, dólar, comida) y, en los
3 presupuestos de Planear, con costos que inventa la IA. Este plan hace tres cosas: (1) cada número dice **de dónde sale y de qué fecha es**,
(2) todas las cuentas pasan por **una sola función** que se prueba por otro camino, (3) se piden **cotizaciones reales** a los alojamientos,
con borradores que mandás vos. El error se **mide** contra viajes reales que cargues a mano.

## 1. Objetivo y criterio de éxito (medible)

| # | Criterio | Cómo se mide |
|---|---|---|
| 1 | Ningún número en pantalla sin origen, fecha y enlace (si hay publicación) | test de etiquetas + test de veneno (`esc`, `safeUrl`) |
| 2 | La IA no aporta ningún monto al total de los presupuestos; solo elige lugares e itinerario | test: el total no cambia si la IA devuelve otros montos |
| 3 | Un solo `costoViaje` en centavos usado por `evaluar`, `recomendar` y `ajusteViaje` | auditor independiente coincide en 100 % de 10.000 casos aleatorios (tolerancia 1 ARS) |
| 4 | Error medido contra el set dorado: MAPE del total < 15 %; ≥ 80 % de los casos dentro del rango mín–máx | `tests/js/dorado.test.js` falla si el MAPE empeora más de 2 puntos |
| 5 | 0 envíos de consultas sin aprobación del dueño | test (F9) |

## 2. Reglas que no se negocian

- Gratis y abierto primero. DeepSeek solo **extrae** texto de resultados reales (spec Fase 5, 3d); nunca inventa ni recuerda precios.
- Sin dependencias nuevas en la app. Claves solo como secretos del Worker. Todo texto por `esc()`, todo link por `safeUrl()`.
- Las fuentes nuevas se consultan **desde el cron del Worker**, se guardan en KV con fecha y el cliente las lee por un endpoint propio
  (la CSP del cliente no cambia y no se gasta el tope de 12/día).
- Nada de scraping de Booking ni Airbnb (violan sus términos). Google Maps API es paga: descartada.
- Todo cambio visible se muestra antes con capturas celular y compu y espera el visto bueno (regla 6 del proyecto).

## 3. Diagnóstico (lo que dice Opus; **sin verificar** — F0 lo prueba)

Referencias a `index.html` en el estado del 27/11 (pueden haberse movido).

| # | Hallazgo | Dónde | Error estimado |
|---|---|---|---|
| 1 | Costos de los 3 presupuestos los inventa la IA («Costos realistas de hoy») | ~1711 | ±30–60 % |
| 2 | Nafta, peaje, dólar, CLP y comida son valores fijos del 12/11, iguales en todo el país | ~828 | +10 % por trimestre; Chile ±50 % |
| 3 | Peaje plano de 1.500 ARS cada 100 km | ~828, 878 | ±100 % del rubro |
| 4 | Km y horas = línea recta ×1,25 a 75 km/h (en cordillera o ripio el factor real es 1,4–1,8) | ~837, 878 | ±20–40 % |
| 5 | Dos tarjetas con velocidades distintas: `recomendar` 70 km/h, `evaluar` 75 km/h | ~998 vs ~878 | 7 % |
| 6 | `evaluar` con monto en USD compara pesos contra dólares | ~894 | ×1570 |
| 7 | `precioNoche`: «fin de semana» coincide con `/semana/` y divide por 7 | ~848 | −86 % |
| 8 | `precioNoche`: «para 4» multiplica por `rooms×0,5` (con 2 personas da la mitad) | ~847 | −50 % |
| 9 | Primer número del texto: «2 noches a $90.000» toma el 2; «abre de 9 a 18, $15.000» se lee como 9 | ~843, ~983 | 100 % |
| 10 | `recomendar` no suma traslado ni comida: puede decir «entra» cuando falta un 30–50 % | ~1031 | 30–50 % |
| 11 | Moneda de la IA sin forzar (`cleanOp`) y moneda no verificada en `recIAExtraer` | ~1714, ~1078 | mezcla de monedas |
| 12 | Precio en vivo = mínimo entre resultados; no distingue por persona de por habitación | ~1061 | −50 % |
| 13 | La fecha del precio guardado es `createdAt`, falsa si el precio se editó después | ~1029 | — |
| 14 | Sin cálculo en enteros: USD→ARS→USD acumula flotantes | varios | centavos |

## 4. Fuentes de datos (recomendada / respaldo; **falta confirmar URLs e IDs**)

| Rubro | Recomendada | Respaldo | Error esperado |
|---|---|---|---|
| Dólar AR | API BCRA Estadísticas Cambiarias v1.0 (sin token) | carga manual con fecha | < 1 % |
| Peso chileno | mindicador.cl (datos del BCCh; tercero, límites sin verificar) | API BDE del BCCh (pide registro) | < 1 % |
| Inflación | API Series de Tiempo (`apis.datos.gob.ar/series`; **falta el ID exacto del IPC**) | IPC de mindicador (Chile) | precio de 6 meses: de −15 % a ±5 % |
| Nafta AR | dataset «Precios en surtidor» de la Secretaría de Energía en datos.gob.ar (**falta la URL del CSV**; se procesa en el cron y se guarda el promedio por provincia) | valor manual por provincia | ±5 % |
| Nafta CL | Bencina en Línea (CNE; **API con token no confirmada**) | valor manual en CLP | ±5 % |
| Peajes | tabla manual por tramo y cabina con la norma de origen (ej.: DNV Res. 248/2026) | peaje plano de hoy | ±15 % |
| Rutas y tiempos | OSRM cuando exista (el demo prohíbe uso intensivo) | OpenRouteService gratis, 2.000 rutas/día, clave como secreto del Worker | ±5 % km, ±15 % horas |
| Alojamiento | precio publicado en página oficial vía `/api/web` + el guardado ajustado por IPC | Chile: ADR regional del INE como piso y techo | ±25 % (rango) |
| Actividades | página oficial vía `/api/web` | guardado + IPC | ±20 % |
| Comida | `comAR`/`comCL` ajustados por IPC «Restaurantes y comidas fuera del hogar» (**falta el ID**) | valor manual | ±25 % (es un supuesto) |

## 5. Cómo achicar y medir el error

1. Cada número es `{v, min, max, fuente, fecha, enlace, tipo}` con `tipo` ∈ `cotizacion | oficial | web | ia | guardado | supuesto`.
   Semáforo: verde = cotización recibida u oficial/web de hoy; amarillo = menos de 30 días o ajustado por IPC; rojo = supuesto fijo o sin fecha.
2. Precio viejo × IPC(mes actual) / IPC(mes del precio), mostrado como «$80.000 del 12/05 → $95.000 hoy (ajustado por inflación)».
3. Rango mínimo–probable–máximo. «Entra» solo si el **máximo** ≤ monto; «tal vez» si el probable ≤ monto < máximo (política conservadora).
4. Dos fuentes que se controlan: si web y guardado+IPC difieren más de 35 %, amarillo y se muestran las dos.
5. **Set dorado**: `tests/fixtures/dorado.json` con 10–15 viajes reales cargados a mano por el dueño con lo que pagó (km reales, nafta, peajes,
   noches, comida). Métrica: MAPE por rubro y total, y % de casos dentro del rango.

## 6. Pruebas de matemática

- Dinero interno en **centavos** (entero); la conversión de moneda se hace una vez, en `aARS`, con `Math.round`.
- Propiedades (fast-check, ya está en `tests/js/aleatorio.test.js`): total = suma exacta de filas; más noches nunca baja el total; más
  personas nunca baja la comida; el mismo plan en ARS y USD da el mismo `entra`; el orden de las filas no cambia el total; mín ≤ probable ≤ máx;
  precio 0 o ilegible = «sin dato», nunca 0.
- Auditor independiente `tests/js/auditor.js`: recalcula por otro camino (tabla rubro × cantidad × unidad) y compara con `evaluar`, `recomendar` y `ajusteViaje`.
- Casos borde: 0 noches, 1 persona, 5 personas (habitaciones impares), plan en USD, destino en Chile con origen en AR, «por semana», «fin de semana»,
  «para 4», «por persona», «desde $X hasta $Y», «USD 1,500», «$ 45.000,50», «gratis», texto con horarios.
- **Tests que deben FALLAR antes del arreglo (F0):** (1) `evaluar` con plan USD 1.000 y total 1,2 M ARS dice «no entra»; (2) `precioNoche("$80.000 la noche, fin de
  semana")` da 11.428; (3) `precioNoche("$100.000 para 4", pers=2)` da 50.000; (4) `recPrecioLugar("abre 9 a 18, $15.000")` da 18; (5) `recomendar` dice «entra» si
  solo entra sin contar la nafta; (6) moneda de la IA ≠ moneda del plan altera `entra`; (7) un precio en vivo «por persona» se cuenta como por habitación.

## 7. Fases (una por sesión y por PR)

| # | Objetivo | Éxito medible | Archivos | ¿Worker? | Depende de |
|---|---|---|---|---|---|
| F0 | Set dorado + auditor + los 7 tests en rojo, sin arreglar nada | los 7 rojos documentados y MAPE de línea base | `tests/js/auditor.js`, `dorado.test.js`, `tests/fixtures/dorado.json` | no | — |
| F1 | Arreglar la aritmética (hallazgos 5–9, 11) | los 7 en verde y la suite en verde | `index.html` | no | F0 |
| F2 | `costoViaje(plan, destino, prm)` en centavos, filas `{rubro, cant, unidad, precio, origen, fecha}`; `recomendar` suma traslado y comida | el auditor coincide en 100 % | `index.html` | no | F1 |
| F3 | Datos de referencia por cron: BCRA, mindicador e IPC en KV con fecha; `/api/ref` | `/api/ref` devuelve `{usd, clp, ipc[], fecha}`; si una fuente cae queda el último valor con su fecha | `worker/worker.js` | **sí, ANTES de mergear** | — |
| F4 | Origen, fecha, enlace y semáforo en cada número; ajuste por IPC; guardar `precioFecha` al editar un precio | ningún número sin etiqueta | `index.html` | no | F2, F3 |
| F5 | Rangos y «entra / tal vez / se pasa» | cobertura del set dorado ≥ 80 % | `index.html` | no | F4 |
| F6 | Nafta por provincia + tabla de peajes por tramo | MAPE de nafta+peajes < 15 % | `worker/worker.js`, `index.html` | **sí** | F3 |
| F7 | La app calcula todos los costos; la IA solo elige lugares e itinerario | 0 montos de la IA en el total | `index.html` | no | F2, F4 |
| F8 | OpenRouteService como respaldo de OSRM (opcional) | rutas con km reales en ≥ 90 % | `worker/worker.js` | **sí** | F3 |
| F9 | Cotizaciones reales por consulta (sección 8) | ≥ 60 % de los alojamientos con contacto, 0 envíos sin aprobación, ≥ 5 cotizaciones en el set dorado | `index.html`, `tests/js/consultas.test.js` | no | F1 (F9b: F2 y F4) |

F1 y F3 pueden ir en paralelo. No mezclar F2 con F4 en un mismo PR. El riesgo mayor es F7 (cambia cómo se arman los presupuestos): capturas antes y después.
Qué NO hacer: pedirle precios a la IA; scrapear Booking o Airbnb; llamar fuentes nuevas desde el cliente (cambiaría la CSP); bajar el CSV de nafta en cada visita.

## 8. F9 — cotizaciones reales por consulta

Viaje de referencia: **1 al 15 de enero de 2027, 2 personas, en auto, saliendo de Mendoza** (o alternativas que lleven al mismo resultado).

1. **Contactos.** De cada lugar guardado (`nombre`, `localidad`, `provincia`, `cuenta`, `link`, `nota`) se busca por `/api/web` («nombre localidad sitio oficial contacto»; cuenta para el
   tope de 12/día). Se aceptan: la web propia, la ficha en un registro oficial de turismo y el perfil público que el propio negocio enlaza. Mail (`mailto:` o patrón de mail),
   WhatsApp (`wa.me/` o teléfono marcado como WhatsApp) y formulario se extraen **con reglas**; si no alcanzan, DeepSeek solo lee ese mismo texto y un contacto que no está escrito se
   descarta. **Nunca se deduce** un contacto («info@dominio»). Se guarda en el lugar `contacto:{mail, wa, web, fuente, fecha}`, visible y editable.
2. **Instagram y Facebook (decisión del dueño 27/11: no descartar).** La app deja de excluirlos para **buscar contactos**: lee solo lo que el buscador ya muestra público (biografía,
   teléfono, mail, link a WhatsApp), sin iniciar sesión. Botón **«Abrir perfil»**: abre la publicación en otra pestaña; **el dueño mira con su cuenta (la de Facebook casi sin uso,
   con una presentación verdadera, p. ej. «Planifico viajes por Argentina») y pega el contacto**. La app **nunca** lee Instagram/Facebook por su cuenta ni automatiza una sesión:
   Meta lo prohíbe y puede bloquear la cuenta. Claude no entra a las cuentas del dueño.
3. **Mensaje fijo y corto.** Asunto «Consulta disponibilidad 1–15/01/2027, 2 personas». Texto: «Hola, ¿cómo están? Quería consultar disponibilidad del 1 al 15 de enero de 2027 (o
   parte de esas fechas) para 2 personas. ¿Me podrían pasar la tarifa por noche, si incluye desayuno, el anticipo que piden y la política de cancelación? Muchas gracias. [firma]».
   Solo el nombre de pila, sin teléfono ni DNI; la IA no lo redacta, solo completa fechas, personas y nombre del alojamiento.
4. **Envío desde la app (decisión del dueño 27/11).** Bandeja «Consultas por enviar». **Un botón por mensaje**, no existe «enviar todos»: «Enviar por mail» abre la **app de correo
   predeterminada** con un enlace `mailto:` (destinatario, asunto y texto ya escritos; la firma es la de su Gmail) y «Enviar por WhatsApp» abre `wa.me/<número>?text=…`. **Aprieta Enviar el
   dueño.** Claude, con el conector de Gmail, solo puede crear **borradores** (`create_draft`), nunca enviar. Máximo 10 por día, una consulta por negocio, un recordatorio como máximo a los 5 días;
   se registra `consultas:[{lugar, canal, fecha, estado}]`.
5. **Respuestas.** El dueño anota monto, moneda, fechas cubiertas, desayuno, anticipo, cancelación y fecha de la respuesta (todo por `esc()`). Se guarda como
   `precio:{tipo:"cotizacion", v, cur, fecha, canal, desde, hasta}`: es el **semáforo verde fuerte** y manda sobre el precio publicado, el guardado con IPC y el promedio regional.
   Entra en `costoViaje`; las cotizaciones y los gastos reales del viaje de enero se suman al set dorado.
6. **Si no contestan en 7 días** (en este orden): (a) **tarifa de temporada alta publicada por el negocio, mostrada con valor, fecha y enlace a la publicación** (ej.: «Referencia de temporada
   alta: $120.000 la noche. Publicado el 14/11 en turismo.mendoza.gob.ar. Ver publicación.»); (b) precio guardado con IPC y recargo de enero confirmado por el dueño; (c) en Chile, ADR regional
   del INE como piso y techo; (d) rango mín–probable–máx en amarillo o rojo con la leyenda «sin respuesta». **Ningún valor sin su enlace y su fecha; sin publicación, «sin dato».**
7. **Privacidad (Ley 25.326 en Argentina, Ley 19.628 en Chile).** Solo contactos comerciales que el propio negocio publica para recibir consultas, usados solo para eso; no se arman bases fuera de la
   app, no se comparten y se borran si el negocio lo pide. WhatsApp: uno a uno desde la cuenta personal; nada de difusión masiva ni herramientas automáticas.
8. **Tests que deben fallar antes del código:** ningún mensaje se arma sin aprobación; un contacto que no está en el texto de la web se descarta; el tope de 10/día se respeta; una cotización recibida
   reemplaza al precio publicado; HTML pegado en una respuesta no sale crudo; ninguna lectura de Instagram/Facebook se hace sin el dueño; ningún valor de referencia sin enlace y fecha.

## 9. Lo que le toca al dueño

| Decisión o tarea | Estado |
|---|---|
| Circuito de envío con un botón por mensaje | **Aprobado** (27/11) |
| Firma | la de su Gmail |
| Borradores en su Gmail (nunca enviar) | **Autorizado** (27/11) |
| Instagram/Facebook: variante (búsqueda pública + «Abrir perfil» manual, sin que la app lea Meta) | propuesta; el dueño ofreció usar su cuenta de Facebook casi sin uso |
| Cargar 10–15 viajes reales con lo pagado (set dorado) | **pendiente**; el único modo de medir el error |
| Qué dólar usar para precios en USD (recomendado: oficial del BCRA + recargo configurable con fecha) | pendiente |
| Token gratis de la CNE (nafta de Chile) y clave gratis de OpenRouteService | opcionales, cuentas a su nombre |
| Política de rangos: «entra» solo si entra el máximo | recomendada |
| Fecha de revisión del respaldo DeepSeek | escribirla en `docs/continuidad.md` |

## 10. Dónde se está

- Login con GitHub + cookie: spec en `docs/specs/login-github-cookie.md` (otra tarea, otra rama).
- Esta serie arranca cuando el dueño dé el orden. Hasta entonces: nada de código.

## 11. F6 ampliada: vehículo, litros y peajes (decisión del dueño, 28/11/2026)

El dueño pidió que el combustible se vea en **litros**, que el **consumo sea editable según el vehículo** y que los **peajes** reflejen que en Argentina son pocos.

**Perfil del vehículo** (editable; el de partida es el del dueño):

| Campo | Valor de partida | De dónde sale |
|---|---|---|
| Vehículo | Peugeot 207 Compact XS 1.4 nafta, 5 puertas, 2010 | dueño |
| Consumo en ruta | 7 L/100 km | dueño (aproximado) |
| Consumo en ciudad | 10 L/100 km | dueño (aproximado) |
| Tanque | 50 L | Autocosmos Argentina, ficha del 207 Compact 1.4 (**confirmar en el manual del auto**) |
| Combustible | nafta | dueño (súper: **confirmar**) |

Referencias del modelo, solo para contrastar (cifras de homologación, siempre optimistas; no se usan para calcular): km77, 207 5p 1.4i 75 CV: 8,6 urbano / 4,9 extraurbano; km77, 207 XS 1.4 16v 88 CV: 6,4 mixto; Autocosmos, una versión Compact sin identificar: 9,7 ciudad / 6,0 ruta. Los 7 y 10 del dueño quedan por encima del catálogo, lo esperable en un auto de 15 años. **No hay una medición confiable que distinga el 1.4 del 1.6 16v.**

**Cuenta.** `PRM_DEF.consumo` (un solo número) se reemplaza por `consumoRuta` y `consumoCiudad`, más `tanque`. Litros = 2 × km × consumoRuta / 100 + 40 km × (noches − 1) × consumoCiudad / 100 (el recorrido de ida y vuelta va en ruta y los 40 km diarios del destino en ciudad, como hoy). La fila de nafta pasa a mostrar **litros** (`cant`) y el precio por litro; se informa la autonomía (tanque / consumoRuta × 100, unos 700 km con los valores de partida) y cuántas cargas hacen falta. Migración: un plan con `prm.consumo` guardado usa ese valor para ruta y ciudad hasta que el dueño cargue los dos.

**Peajes.** Se elimina el supuesto plano de $1.500 cada 100 km (sobrestima donde casi no hay peajes). Entra una tabla `PEAJES` de estaciones `{nombre, ruta, lat, lng, cat1, fuente, fecha, estado}` con `estado` ∈ `oficial | prensa | a confirmar`. Una estación cuenta si queda a 15 km o menos del recorrido y se cobra ida y vuelta. Si ninguna estación del recorrido está en la tabla, la fila dice «sin peajes conocidos en este tramo» y **no suma ni inventa un 0**. Nunca se carga un monto sin fuente y fecha.

**Lo verificado el 28/11 (y lo que no).**
- Resolución DNV 248/2026 (Boletín Oficial, 24/02/2026): aprueba los cuadros de los Corredores Viales Nacionales Tramos I a X en el Anexo I `IF-2026-18452702-APN-DNV#MEC`. **La página del Boletín no trae el anexo, así que no hay tabla oficial por estación.** Rige desde que se da a conocer a los usuarios.
- La prensa coincide en $1.500 para la categoría 1 en esos corredores desde el 26/02/2026, pero C5N también publica $650 y $750 para la misma categoría: sin el anexo no se puede dirimir.
- La Paz (Ruta 7, Mendoza): hay fuentes con $1.500 y con $3.000. Las ofertas de la concesión de la Ruta 7 (entre $3.000 y $3.740) son propuestas, no tarifas vigentes. La Ruta 153 tiene un peaje físico provincial. Los peajes de Ruta 40 (Acceso Sur) y Ruta 143 (San Rafael) están anunciados, no en funcionamiento.
- **Conclusión: la tabla arranca sin montos y cada estación entra cuando el dueño pase el valor visto o el anexo oficial.**

**Tests que deben fallar antes del código:** litros = fórmula con ruta y ciudad; el perfil editable cambia el total; autonomía y cargas; el plan viejo con `prm.consumo` sigue andando; un recorrido sin estaciones conocidas no suma peaje y lo dice; una estación cercana suma ida y vuelta, una lejana no; ningún valor sin fuente y fecha; el auditor independiente coincide; todo texto del perfil pasa por `esc()`.

**Pendiente del dueño:** confirmar el tanque (50 L) y el tipo de nafta; pasar los peajes que vaya a cruzar con valor y fecha (o el Anexo I, descargable desde la edición web del Boletín); la fuente del precio de nafta por provincia (dataset de Energía, URL por confirmar).

### 11.1 Qué se implementó en F6 (28/11) y qué cambió respecto de lo escrito arriba

- Hecho: perfil del vehículo (consumo en ruta y en ciudad, tanque, nombre; el de partida es el del dueño), nafta en litros con tanques y autonomía, y `prmDe(plan)` con la migración del `consumo` viejo. Se eliminó el peaje plano de $1.500 cada 100 km.
- **Cambio de diseño:** la primera versión de los peajes es un **valor manual por destino (ida y vuelta)**, editable en la tarjeta y con recálculo, en lugar de una tabla de estaciones con coordenadas. Motivo: no hay valores oficiales confiables ni coordenadas (ver «Lo verificado»), y el dueño pidió poder cargarlos después. Sin valor: «sin peajes conocidos en este tramo», sin fila y sin un 0 inventado. El semáforo del valor manual: verde hasta 90 días, amarillo hasta un año, rojo si es más viejo o no tiene fecha. La tabla de estaciones con corredor de 15 km queda **diferida** hasta que haya datos.
- Pendiente de F6: precio de la nafta por provincia (dataset de Energía, URL por confirmar; hoy es un valor fijo editable).

## 12. Gastos reales con fotos y tickets (decisión del dueño, 28/11/2026)

Pedido: poder **sumar fotos** a los gastos y que la app **lea tickets o consumos desde una captura de compra**.

- **Qué es:** un registro de gastos del viaje (rubro, monto, moneda, fecha, comercio y, si es nafta, litros y precio por litro). Alimenta dos cosas: el consumo real del auto (litros cada 100 km, con el odómetro como dato opcional) y el set dorado, que hoy está vacío y es lo único que mide el error de las cuentas.
- **Lectura de tickets:** la IA lee la foto o captura y **solo transcribe lo que está escrito**; nunca estima ni completa. El resultado va a campos **editables** y el dueño confirma antes de guardar. Una lectura que no coincide con lo escrito se descarta (mismo criterio que `recIAExtraer`).
- **Dependencia que hoy no existe:** leer imágenes necesita un modelo con visión. DeepSeek no las lee y `/api/ia` responde 422 `sin_imagenes`; hace falta que el dueño cargue `ANTHROPIC_API_KEY` como secreto del Worker. **Hasta entonces el registro funciona a mano, sin lectura automática.** Cuenta contra el tope diario de IA.
- **Privacidad:** un ticket puede traer datos de la tarjeta o personales. La foto se reduce en el cliente (lado largo de 800 px, JPEG liviano) y **no se guarda por defecto**: se manda a leer y se descarta; se guardan solo los campos confirmados. Guardar la imagen (miniatura en R2) es opcional y de una fase posterior; hoy no hay R2 ni espacio en los documentos (tope de 200 KB).
- **Tests que deben fallar antes del código:** la lectura nunca inventa un monto que no está en el texto; un campo editado manda sobre la lectura; sin clave de visión el registro manual sigue andando; nada de la foto queda en `localStorage` ni en el documento; todo texto del comercio por `esc()`; el tope diario se respeta.

## 13. Orden de las próximas fases (decisión del dueño, 28/11/2026)

El dueño pidió **no esperar confirmaciones**: se hace un PR por fase (o uno por varias fases ya revisadas de forma automática), se mergea con la CI en verde y se verifica en vivo. Los cambios visibles llevan capturas antes/después en el PR.

1. **F5** rangos «entra / tal vez / se pasa» (política: «entra» solo si entra el máximo).
2. **G** gastos reales con fotos y tickets (sección 12).
3. **F9** cotizaciones por consulta (sección 8), después de G porque las cotizaciones y los gastos alimentan el mismo set dorado.
4. **F7** la app calcula todos los costos y la IA solo elige lugares (la más riesgosa: capturas antes y después).
5. **F8** OpenRouteService como respaldo (opcional, necesita una clave del dueño).

## 14. Lectura abierta de tickets: OCR en el celular, modelo abierto de respaldo (decisión del dueño, 28/11/2026)

El dueño pidió una opción de código abierto para leer tickets y comprobantes, y eligió **A y B** en lugar de depender de una IA paga. Orden de lectura en «Leer un ticket»:

1. **A. OCR en el celular (hecho).** Tesseract (`tesseract.js` 7.0.0, Apache-2.0, y `@tesseract.js-data/spa`, MIT) corre en el navegador y el texto se convierte en gasto con **reglas** (`ticketDeTexto`), sin IA. **La foto no sale del teléfono.** Los archivos (motor WebAssembly en 3 variantes, worker, idioma español «best») los arma `tools/preparar_ocr.js` desde `node_modules` (versiones exactas en `package.json`/`package-lock.json`, no se commitean) y la CI los sube a `/ocr/` del propio sitio; la política de seguridad suma solo `'wasm-unsafe-eval'` (compilar WebAssembly, sin eval de JavaScript). Se bajan **solo al tocar «Leer un ticket»** (~6 MB la primera vez) y el service worker los guarda aparte.
2. **B. Modelo abierto en Cloudflare Workers AI (pendiente).** Respaldo para fotos que el OCR no logra leer (papel térmico, fotos torcidas): Llama 3.2 Vision con la cuenta de Cloudflare del dueño, gratis hasta 10.000 neurons por día. Requiere un binding `AI` en el Worker y no está verificado cómo lee números.
3. **C. DeepSeek (existe, hoy sin saldo).** `deepseek-flash` por `/api/ia`; solo se usa si A no encuentra ningún importe.

**Medido con 4 comprobantes reales de Mercado Pago (28/11):** 4 de 4 importes y 4 de 4 fechas, 0 llamadas a la IA, ~1 s cada uno. Son capturas digitales limpias: **no se midió con tickets de papel**, donde este tipo de OCR falla más. El texto que lee el OCR trae ruido (p. ej. «27/[noviembre/2026» o el ícono del comercio leído como «Cc»): las reglas lo toleran y hay tests con textos sintéticos que lo reproducen.

**Decisión de inversión (dueño):** si más adelante conviene pagar, la prioridad es la infraestructura que ya se usa, Cloudflare (Workers Paid, más cuota de IA y almacenamiento) o GitHub, antes que una IA de terceros.

