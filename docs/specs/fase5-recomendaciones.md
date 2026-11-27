# Fase 5 — Recomendaciones («Para tus fechas»)

Estado: **BORRADOR, esperando el visto bueno del dueño. No hay código.** Spec del 27/11/2026.

## 0. Una aclaración que necesita decisión

`docs/continuidad.md` (16/11) llama «Fase 5» a «Android como TWA; iOS después». Las notas del 24/11 en cambio dicen
«pasar a las recomendaciones (Fase 5)». Este spec toma lo segundo (es lo que pidió el dueño). La tarea de Android/iOS
queda aparte (guía de prueba del APK). Ver pregunta P1.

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
guardados le convienen ahora**, con el motivo de cada uno, **sin gastar IA ni red** y en menos de 100 ms.

En palabras simples: hoy hay que pedirle a la IA que arme el viaje. Esto es la lista corta de «mirá, de lo que ya
guardaste, esto entra en tus fechas y en tu plata», instantánea y gratis.

## 3. Alcance propuesto (a confirmar, ver preguntas)

- Una tarjeta **«Para tus fechas»** arriba de la pestaña **Lugares** (P2: o en Planear).
- Lee `S.plan`. Sin fechas → no muestra recomendaciones, muestra «Elegí tus fechas en Planear».
- Agrupa por **destino** (localidad+provincia), no por lugar suelto: hasta **3 destinos**, cada uno con hasta **3
  lugares guardados** y 1 línea de motivos («a 310 km · entra en tu presupuesto · finde largo»).
- Tocar un lugar abre el mismo detalle de hoy (`openPlace`). Botón «Armar presupuestos con este destino» que fija
  `S.plan.zonas`/`foco` y abre Planear (usa lo existente, no una IA nueva).
- Función pura `recomendar(S.places, S.plan, geo, hoy)` → arreglo ordenado. Sin DOM, testeable.

### Reglas de puntaje (todas deterministas)

1. **Se descartan**: `tipo==="tip"`, `estado==="visitado"`, `excluido(p)`, fuera de `enZonas(p)`.
2. **Distancia**: con coordenadas, `hav(origen, lugar)×1,25` km; se descarta si pasa de `horas × 70 km/h` ×1 día por
   sentido (tope = lo que el dueño dijo aguantar). Sin coordenadas: no se descarta, pierde puntos y dice «ubicación a
   confirmar». Sin origen: se omite el filtro y se avisa.
3. **Presupuesto**: costo estimado = `precioNoche × noches × habitaciones` (alojamientos) + `precio` por persona/entrada de
   los demás cuando se pueda leer; **solo se compara con el monto si hay precio**. Sin precio → «sin precio cargado»,
   nunca se inventa. Pasa de `monto` → baja o se marca «se pasa por $X» (P5).
4. **Fechas/temporada**: `alertas` existentes (paso cerrado en invierno, finde largo). Una alerta de bloqueo saca el
   destino; una informativa suma un chip.
5. **Estado**: `reservado` sube (ya está comprometido; se muestra primero con «reservado»), `quiero` normal.
6. Desempate: más lugares `quiero` en el destino, luego orden alfabético (resultado estable).

## 4. Criterio de éxito (medible)

1. Con los datos de muestra de `tests/e2e/recorrido.py` (plan Mendoza, 24–28/03/2027, $800.000), `recomendar` devuelve
   solo destinos de Cuyo cercanos; **ningún** `visitado`, `tip` ni fuera de zona.
2. Mismo `S.places`+`S.plan` → **misma salida** (determinista, orden estable).
3. Tiempo: 455 lugares reales (volumen del dueño) en **< 100 ms** (test con tope generoso de 500 ms para no ser frágil).
4. **0 llamadas** a `/api/*`, OSRM, Nominatim o `fetch` al mostrar la tarjeta (el test cuenta `fetch`).
5. Cobertura de la tarjeta en celular 390×844 y compu 1366×768: sin scroll horizontal, sin errores de consola.
6. La suite sigue en verde (hoy 173) + los tests nuevos de la sección 6.

## 5. Invariantes (rompen el merge si fallan)

- Todo link pasa por `safeUrl()` antes de guardarse o mostrarse (los lugares traen `link`).
- Todo texto que entra a `innerHTML` pasa por `esc()` (nombre, localidad, motivos, moneda). Test de veneno como
  `esc-vistas.test.js`, con control de mutación.
- Sin claves en el cliente. Sin dependencias nuevas (`package.json` de la raíz sigue siendo solo de tests).
- Sin cambios en `worker/worker.js` (así no hay redeploy ni riesgo en producción).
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
9. `reservado` queda antes que `quiero` con igual puntaje.
10. Agrupa por destino: máx. 3 destinos × 3 lugares; el resto no aparece.
11. Determinismo: mezclar el orden de `S.places` no cambia la salida.
12. Rendimiento: 455 lugares < 500 ms.
13. Veneno: HTML/comillas en nombre, localidad, moneda y nota → ninguna etiqueta en la vista (con mutación de `esc()`).
14. Veneno: `link` con `javascript:` no se renderiza (`safeUrl`).
15. Cero `fetch` al calcular y renderizar.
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
| **Google Travel / Explore** | Con fechas y presupuesto muestra destinos con precio estimado y distancia | «Fechas + plata → destinos» como entrada principal; chip con el motivo | Precios en vivo de vuelos/hoteles: requiere API paga y red; acá se usa lo cargado, sin inventar |
| **Polarsteps** | Diario y mapa del viaje hecho, estadísticas de lo recorrido | Marcar `visitado` y no volver a sugerirlo | La parte social/seguimiento en vivo: no es el objetivo y expone ubicación |
| **Roadtrippers** (extra) | Filtra paradas por desvío máximo de la ruta | Tope de distancia según horas de manejo | Rutas con paradas pagas: ya existe el mapa propio |

Idea transversal tomada: **mostrar siempre el porqué** de cada sugerencia (distancia, plata, fecha). Descartada: una
puntuación numérica visible («87 %»), porque no explica nada y se discute.

## 9. Preguntas abiertas para el dueño

- **P1.** ¿«Fase 5» son las recomendaciones (este spec) o Android/iOS? Este spec asume recomendaciones.
- **P2.** ¿Dónde se ve? Propuesta: tarjeta arriba de **Lugares**. Alternativa: dentro de **Planear** debajo de las fechas.
- **P3.** ¿Cuántos destinos mostrar? Propuesta: 3 destinos × 3 lugares.
- **P4.** ¿Los `reservado` van primero, o se muestran aparte («Ya reservado») para no mezclarlos?
- **P5.** Si no entra en la plata, ¿se oculta, o se muestra marcado «se pasa por $X»? Propuesta: marcado, al final.
- **P6.** ¿Los destinos fuera de Argentina entran por defecto? Propuesta: solo los países tildados en Planear.
- **P7.** ¿Se acepta que sea **solo con reglas** (gratis, instantáneo, sin IA) en esta fase, y que «sugerir con IA» quede
  para una fase posterior? Propuesta: sí.
- **P8.** ¿Querés que la tarjeta tenga texto de «por qué» en lenguaje corriente («está a 4 h, entra en tu plata y es finde
  largo»)? Propuesta: sí.

## 10. Fuentes

- `docs/continuidad.md` (Fases 0–4, notas 16–25/11), `docs/specs/fix-lugares.md`, `index.html` (`recomendar` no existe; se
  apoyará en `enZonas`, `excluido`, `precioNoche`, `aARS`, `hav`, `geoGet`, `alertas`, `FINDES`).
- Wanderlog, TripIt, Google Travel, Polarsteps, Roadtrippers: conocimiento general sobre su funcionamiento (sin copiar
  código, marcas ni textos).
