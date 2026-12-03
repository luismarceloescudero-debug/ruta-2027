# Plan de arreglos y mejoras de Ruta 2027 (4/12)

*Escrito el 3/12/2026 en modo solo lectura sobre `main` (`5fd1fcb`). No se cambió código ni se tocó producción. Las referencias `archivo:línea` son de ese commit. Las fuentes web se leyeron el 3/12/2026.*

---

## Resumen

1. **Los enlaces de Booking y Airbnb abren otra Ruta 2027 por culpa del service worker.** Esto se confirmó leyendo el código. `sw.js:45-53` atiende toda navegación del mismo sitio. Hace `fetch()` y, si la respuesta no es `ok`, devuelve la portada guardada. Pero `/ir?u=…` (`worker/sitio.js:31-41`) responde con una redirección 302, y dentro del service worker eso llega como `opaqueredirect`, con estado 0 y `ok=false`. Por eso la app se sirve a sí misma.
2. **El mismo error rompe «Entrar con GitHub».** El botón apunta a `/auth/github/login` (`index.html:742`), que también es una redirección.
3. **Empezó el 19/11** con el commit `1bb9828` (service worker). `/ir` existía desde el 16/11. Ningún test lo vio porque los e2e corren en `localhost`, y ahí `irLink()` (`index.html:2446`) no usa `/ir`.
4. **Los enlaces a Google Maps, Instagram y reseñas sí funcionan en la web**, pero en el APK abren una pestaña del navegador y no la app. En el celular, Google Maps acepta como máximo 3 paradas intermedias desde el navegador.
5. **El reel existe, pero está escondido.** Solo aparece al final de la hoja «Editar lugar» (`index.html:2612`). La fila de la lista es un botón sin enlace (`index.html:637`).
6. **«Actualizar precios» busca precios en la web** para los 3 destinos de «Para tus fechas» (`index.html:1663`, `1675` y `1562-1577`). No arma ningún mail ni WhatsApp. El borrador de consulta (`armarConsulta`, `src/nucleo.js:313`) existe, pero todavía no tiene botón.
7. **«Para tus fechas» aparece apenas elegís fechas** (`index.html:2011` y `1666-1667`), antes de que haya presupuestos.
8. **Prioridad 1 (Fase 0):** arreglar el service worker y armar la red anti-retroceso con Playwright, en la CI y contra el sitio en vivo.
9. **Prioridad 2:** que el reel y Google Maps se abran en sus apps, con la ficha del lugar a la vista.
10. **Prioridad 3:** un mapa de ida y vuelta con colores, paradas, nafta y alojamientos, más un botón «Iniciar viaje» y la descarga GPX.

---

## 1. Enlaces: hipótesis ordenadas y cómo confirmarlas sin tocar producción

| # | Hipótesis | Probabilidad | Qué afecta | Prueba mínima (local) |
|---|---|---|---|---|
| H1 | El service worker cambia la redirección de `/ir` por `index.html`. `sw.js:47-53`: `fetch(e.request)` en una navegación usa `redirect:"manual"`, y la respuesta `opaqueredirect` no es `ok`, así que se devuelve `caches.match("/")` | **Muy alta (confirmada en el código)** | «Buscar en Booking/Airbnb» (`2463`), «Ver en Booking con tus fechas / Ver en Airbnb» (`1648`). En la PWA instalada se abre en la misma ventana de la app. | Servidor local con un host que **no** sea `localhost` (por ejemplo `127.0.0.2.nip.io` o un `/etc/hosts` como `ruta.test`), para que `irLink` use `/ir`, más un `/ir` simulado que haga 302. Playwright: cargar, esperar `navigator.serviceWorker.controller`, hacer clic en «Buscar en Booking» y ver que el popup termina en `index.html` (falla) y no en `booking.com`. Contraprueba: el mismo clic con `serviceWorkers:"block"` funciona. |
| H2 | Pasa lo mismo con `/auth/github/login` y `/auth/github/callback` (302 en `worker/sesion.js:122-134` y `173-176`) | Muy alta | «Entrar con GitHub» recarga la app en la web, la PWA y el APK (`destino.ts:20` deja `/auth/` «adentro» del WebView, que también tiene service worker) | La misma prueba, con un clic en «Entrar con GitHub» contra un `/auth/github/login` simulado que redirige a un host falso |
| H3 | En el APK, `/ir` se abre en una pestaña de Chrome (`Web.tsx:16`, `openBrowserAsync`). Esa pestaña comparte el service worker de Chrome si el dueño abrió alguna vez el sitio ahí | Alta, si usó el sitio en Chrome | Mismo síntoma que H1 dentro del APK | En el celular: Chrome › Configuración › Configuración de sitios › Datos almacenados › borrar los de `ruta-2027…`. Después tocar un enlace de Booking desde el APK: si funciona, era esto. No cambia nada en producción. |
| H4 | En el APK, Instagram, Google Maps y `wa.me` son `https`, así que `destino()` los manda a «navegador» (`destino.ts:17`). Se abre una pestaña web en lugar de la app, y Maps en el navegador del celular acepta como máximo 3 paradas intermedias | Media (no es un enlace roto, pero se siente así) | Reel, «Abrir en Google Maps» y WhatsApp en el APK | Test unitario de `destino()` con esas URL (hoy devuelve `"navegador"`) |
| H5 | `safeUrl()` (`index.html:484`) descarta los `http:` y los enlaces sin punto, así que algunos reels importados quedan sin enlace | Baja | Solo el reel | Contar en D1 los `ig_*` cuyo `link` está vacío o no es `https://www.instagram.com/…` (solo lectura) |
| H6 | La CSP del 20/11 (`worker/sitio.js:61-75`) no restringe navegar con `<a>`: no existe `navigate-to` y `form-action` no aplica a enlaces | Muy baja | — | Se descarta leyendo la CSP. El e2e de la Fase 0 la cubre igual, porque se sirve con la misma cabecera. |

**Arreglo (Fase 0):**
- En `sw.js`, el service worker no atiende navegaciones a `/ir`, `/auth/`, `/api/`, `/version` ni `/_publicar`: hace `return` sin `respondWith`.
- Para el resto devuelve la respuesta de la red tal cual llegue, incluida la `opaqueredirect`. La portada guardada se usa **solo** cuando `fetch` falla por falta de conexión.
- Se mantiene `skipWaiting` y `clients.claim`: el navegador baja el `sw.js` nuevo en la próxima navegación (`no-cache` en `worker/sitio.js:93`).
- No hace falta tocar `irLink` ni el Worker.

---

## Fase 0: red anti-retroceso y arreglo de enlaces (primero; bloquea todo lo demás)

**Objetivo:** todo enlace y todo botón de la app quedan probados con clics reales antes de publicar y después de publicar.

**Pasos (en este orden, en el worktree `arreglo/enlaces-sw`):**
1. **Tests que fallan antes:**
   - `tests/js/sw.test.js` (Node). Carga `sw.js` con un `self` simulado y dispara un `fetch` de navegación:
     - a `/ir?u=…` y a `/auth/github/login`: el service worker **no** llama a `respondWith`;
     - a `/`, cuando la red devuelve `opaqueredirect`: se devuelve esa respuesta y no la de la caché;
     - sin red: se devuelve la caché.
   - Hoy fallan los 3 primeros.
2. **`tests/e2e/humo.spec.mjs` (Playwright de Node, Chromium).**
   - Sirve el repo con un servidor de Node mínimo (`tests/e2e/servidor-humo.mjs`) en `http://ruta.test:<puerto>` (con `--host-resolver-rules`), es decir, un host que no es `localhost`. Así `irLink` usa `/ir` y el service worker se registra.
   - El servidor importa `ir()` y `cspPara()` reales de `worker/sitio.js`, para probar el 302 y la CSP de verdad.
   - Datos sembrados: los de `tests/e2e/recorrido.py`, más un lugar con reel y un alojamiento con mail y teléfono guardados.
   - Toda salida a internet se intercepta con `context.route` y se responde con un 200 vacío. Se registra la URL final.
   - **Corre dos veces:** primero con el service worker activo (se espera a `controller`) y después con `serviceWorkers:"block"`.
   - Viewports de **390×844 y 1366×768**.
3. **Casos de humo (cada uno es un clic real que espera `popup` o `request`):**

   | Enlace o botón | Dónde | Destino esperado |
   |---|---|---|
   | Buscar en Booking | Planear › presupuesto › Dónde dormir | host `www.booking.com`, con `checkin` |
   | Buscar en Airbnb | ídem | `www.airbnb.com.ar` |
   | Ver en Booking con tus fechas | Para tus fechas | `www.booking.com` |
   | Ver en Google Maps (alojamiento, parada, servicios) | Dónde dormir, paradas, `servHTML` | `www.google.com/maps/search/` |
   | Abrir en Google Maps / Ver la ida / Ver la vuelta | mapa y ruta | `www.google.com/maps/dir/` con `api=1` |
   | Satélite y OpenStreetMap | Zona de la base | `google.com/maps/@` y `openstreetmap.org` |
   | Abrir el reel en Instagram / Tu reel guardado | ficha del lugar, Dónde dormir | `www.instagram.com/reel/` |
   | @cuenta | Cuentas | `www.instagram.com/<cuenta>/` |
   | Ver reseñas → resultado | Dónde dormir (con `/api/web` simulado) | la URL simulada |
   | Ver fuente / ver publicación | Para tus fechas | la URL del precio |
   | Comisión Nacional de Fronteras | mapa, con cruce a Chile | `PASOS_URL` |
   | Consultar por mail / WhatsApp (Fase 3) | ficha del alojamiento | `mailto:` y `https://wa.me/` (se lee el `href`, no se envía nada) |
   | Entrar con GitHub | Cuentas | `github.com/login/oauth/authorize` (simulado) |
   | Cada pestaña de la barra | barra | cambia la vista, sin errores de consola |

4. **Arreglo de `sw.js`** (descrito arriba) hasta que todo dé verde.
5. **CI:**
   - Un job nuevo `humo` en `tests.yml`, que es obligatorio. `publicar.yml` ya llama a `tests.yml` con `workflow_call`, así que corre antes de publicar.
   - Playwright instalado con versión fija en `devDependencies` (`npm ci`, `npx playwright install --with-deps chromium`). Necesita la ficha del dueño (ver «Decisiones»).
6. **Después de publicar:**
   - `tools/humo_vivo.mjs` (Playwright) contra `https://ruta-2027.mescudero.workers.dev`. Solo lee: abre la app sin código, siembra datos en `localStorage`, hace clic en Booking, Maps y reel, y verifica el `popup.url()` **sin** cargar los sitios externos (se aborta la petición al ver el host).
   - Además, agregar a `verificar.json` que `/ir?u=https://www.booking.com/x` responda 302 con `location` hacia booking, y que `/ir?u=https://evil.com` responda 400.

**Criterio de aprobado (medible):**
- `sw.test.js`: 4/4.
- Humo: 100 % de los casos de la tabla en los 2 viewports × (con y sin service worker), 0 errores de consola y 0 popups cuyo host sea el del propio sitio.
- `verificar_vivo.py`: 100 % (18/18 con los nuevos).
- `humo_vivo.mjs`: 100 % después de publicar.

**Evidencia:** la salida de cada suite, el antes y después del clic en Booking (captura del popup) y la tabla de `cierre-con-evidencia`.

**Esfuerzo:** M. **Archivos:** `sw.js`, `tests/js/sw.test.js`, `tests/e2e/humo.spec.mjs`, `tests/e2e/servidor-humo.mjs`, `tools/humo_vivo.mjs`, `.github/workflows/tests.yml`, `package.json`, `verificar.json`. No toca `index.html`.

---

## Fase 1: enlaces en el APK (apps nativas) y reel a la vista

**Objetivo:** el reel abre Instagram, Maps abre Google Maps y WhatsApp abre WhatsApp, y el reel se ve sin tener que entrar a «Editar».

**Cambios:**
- **`movil/src/destino.ts`.** Nuevo destino `"app"` para hosts fijos: `www.instagram.com`, `instagram.com`, `www.google.com/maps*`, `maps.google.com`, `maps.app.goo.gl` y `wa.me`. `Web.tsx` lo abre con `Linking.openURL(url)`, y Android entrega el `https` a la app instalada (App Links). Si no está instalada, se abre en el navegador. Así no hace falta un esquema `instagram://`, que no está documentado públicamente como estable.
- **`index.html` (`rowHTML`, `:634`).**
  - Si `safeUrl(p.link)` existe, la fila suma al costado un enlace chico «Ver reel». Va **fuera** del `<button>`, porque no puede haber un `<a>` dentro de un botón. Por ejemplo, la fila pasa a ser un `<div>` con el botón y el enlace.
  - Además, en `openPlace` (`:2612`) el enlace al reel sube arriba del formulario, como botón grande: «Ver el reel original».
  - Si un lugar `ig_<codigo>` no tiene `link`, se reconstruye `https://www.instagram.com/reel/<codigo>/` en `sanear` (`:489`) y se pasa por `safeUrl()`.
- **Instagram y otras fuentes:** si el `link` no es de Instagram (blog, Google Maps), el texto pasa a ser «Ver la fuente original».

**Tests primero:**
- `movil/tests` (o `tests/js/destino.test.js`): la lista de URL y el destino esperado. Fallan hoy.
- `tests/js/lugares.test.js`: `rowHTML` de un lugar con link incluye un `<a>` con `href` igual a `safeUrl(link)`, que no está dentro de un `<button>`. `javascript:` y `http:` no generan enlace.
- Humo: «Ver reel» desde la lista.

**Criterio:** humo en verde; en el APK, el reel abre la app de Instagram (prueba manual del dueño, con video corto).

**Evidencia:** capturas de la lista y de la ficha en 390 y 1366 px, **mostradas al dueño antes de publicar**.

**Esfuerzo:** S (web) + S (APK, que necesita un APK nuevo: el último es del 18/11).

**Paralelo:** la parte de `movil/` puede ir en otro worktree al mismo tiempo que cualquier fase que toque `index.html`.

---

## Fase 2: «Para tus fechas» solo después de armar los presupuestos

**Dónde está:** `viewPlanear()` mete `${recVista()}` en `index.html:2011`. `recVista()` (`:1666-1670`) solo pide fechas. `recBind()` (`:1677`) además dispara `recAuto`, que **gasta búsquedas web** apenas elegís fechas.

**Cambio mínimo:**
- En `recVista()`, agregar `if(!P.ops)return "";`.
- En `recBind()`, no llamar a `recAuto` sin `P.ops`. Se cortan así las búsquedas automáticas que hoy corren antes de tiempo.
- Mover el `${recVista()}` debajo de los presupuestos (dentro de `plan-out`, después de `opsHTML()`), con el título «Otros lugares que guardaste y entran».

**Estado vacío:** sin presupuestos, no se muestra nada de esta tarjeta. El panel «Tus 3 presupuestos van acá» (`:2016`) ya explica qué hacer. Con presupuestos y sin destinos, se mantiene el `porQue` actual.

**Tests primero:** en `tests/js/recomendar.test.js` se suman 3 casos:
- con fechas y sin `ops`, el HTML no contiene `id="rec"`;
- con `ops`, sí lo contiene y aparece después de `.plan-out`;
- sin `ops`, `recAuto` no se llama (espía de `fetch` a `/api/web`: 0 llamadas).

**Criterio:** los 3 tests en verde y el humo en verde.

**Evidencia:** capturas de Planear antes y después de «Ver 3 presupuestos», en 390 y 1366 px, para el visto bueno del dueño.

**Esfuerzo:** S. **Archivo:** `index.html` (escribe uno a la vez).

---

## Fase 3: separar «Actualizar precios» de «Consultar disponibilidad»

**Qué hace hoy «Actualizar precios»** (`index.html:1663` y `1675`): llama a `recRefrescar(destinos,{forzar:true})` (`:1562`). Para cada uno de los 3 destinos (como máximo) consulta `/api/web` («alojamiento X precio por noche»), lee un monto de los resultados (`:1533` y `:1546`) y lo guarda como «precio publicado visto en…». Gasta el tope diario de búsquedas. **No** arma mails ni WhatsApp. El borrador de consulta (`armarConsulta`, `src/nucleo.js:313-325`, con tope en `puedeConsultar`) está hecho y testeado desde F9a (2/12), pero **no tiene pantalla**.

**Cambio:**
- El botón pasa a decir **«Buscar precios en internet»**, con la ayuda: «Busca el precio por noche publicado en la web para estos 3 destinos. No consulta a nadie ni reserva».
- Botón nuevo en cada alojamiento guardado que tenga contacto (`alojHTML`, `:2447`, y la ficha del lugar): **«Pedir disponibilidad»**. Abre una hoja con el texto que arma `armarConsulta` (editable antes de salir) y dos botones: **«Abrir en Gmail / mail»** (`mailto:`) y **«Abrir en WhatsApp»** (`wa.me`). Aclara: «Se abre tu mail o WhatsApp con el mensaje listo. Vos lo revisás y lo enviás». La app no manda nada sola.
- Sin contacto guardado: «Este lugar no tiene mail ni WhatsApp guardado. Agregalo en Editar lugar». Nunca se deduce un contacto.
- Se respeta `puedeConsultar` (10 por día, una por negocio) y se registra con `consultasDe`.

**Tests primero:**
- `tests/js/consultas.test.js`, del lado de la vista: el `href` del botón es igual a `armarConsulta(...).mail` y `.wa`; sin contacto no hay botón; al pasar el tope, el botón queda deshabilitado con un motivo.
- Humo: clic en los dos botones y lectura del `href`.

**Criterio:** tests y humo en verde; los textos aprobados por el dueño.

**Evidencia:** capturas de la hoja en 390 y 1366 px, para su visto bueno.

**Esfuerzo:** M. **Archivos:** `index.html` (vista); `src/nucleo.js` solo si hace falta un ajuste, más `node tools/armar.js`.

---

## Fase 4: mapa de ida y vuelta, paradas, nafta, alojamientos e «Iniciar viaje»

**Hoy:**
- El mapa es un `iframe` de Google con `output=embed` y sin clave (`urlEmbed`, `:2260`), que muestra **una sola** variante (la ida).
- Los colores `COL_RUTA` (`:2257`) solo pintan los botones de selección, porque el `iframe` no se puede colorear.
- Las paradas están en lista (`paradasHTML`, `:2473`). La nafta sale de lo que «dice la IA» como texto (`servHTML`, `:2500`).
- La geometría real **ya existe**: `osrmRuta` guarda `geom` (`:2278`).

**Recomendación: mapa propio con Leaflet servido desde el mismo sitio + teselas de OpenStreetMap + botones de salida a apps.**
- **Mapa** (`index.html` + `vendor/leaflet/` publicado como estático, igual que el OCR en `worker/sitio.js:80-87`):
  - ida en un color y vuelta en otro, más un patrón punteado para quien no distingue colores;
  - marcadores de paradas por horas de manejo (`nochesEnRuta` y `hTramo`), de pasos fronterizos y de alojamientos del presupuesto (`coordsAloj`), cada uno con su ventana: nombre, noche, precio y «Navegar hasta acá».
- **Estaciones de servicio:** no usar Overpass en vivo (ver la tabla). Se usan dos cosas:
  - (a) los avisos de la IA ya existentes como texto, con la etiqueta «a confirmar»;
  - (b) un archivo propio `datos/estaciones-patagonia.json`, extraído **una vez** de OpenStreetMap (`amenity=fuel` en el corredor de RN40/RN22/RN237 y los pasos), con licencia ODbL y atribución. Se versiona en el repo y se marca cada estación a menos de 2 km de la ruta. Se marcan en rojo los tramos de más de 250 km sin estación.
- **«Iniciar viaje»** (un botón por tramo del día, no por viaje entero): `https://www.google.com/maps/dir/?api=1&origin=<parada>&destination=<siguiente>&waypoints=<hasta 3>&travelmode=driving&dir_action=navigate`. Con tramos de un día se respeta el máximo de **3 paradas intermedias en el navegador del celular** (9 en la app), y `dir_action=navigate` arranca la navegación si el origen está cerca. En el APK, Maps se abre como app (Fase 1).
- **«Descargar GPX» del viaje, ida y vuelta**, con `<rte>` por tramo y `<wpt>` para paradas, estaciones y alojamientos. Sirve para OsmAnd y Organic Maps/CoMaps sin conexión. Se arma en `src/nucleo.js` (función pura `gpxViaje`).

**Tests primero:**
- `gpxViaje`: el XML es válido, las coordenadas son iguales a las paradas y el texto va escapado.
- `urlTramo`: nunca más de 3 `waypoints`, y `dir_action=navigate` presente.
- Estaciones: dado un JSON chico, marca las que están a menos de 2 km y los huecos de más de 250 km.
- Humo: el mapa carga, hay 2 capas de línea con colores distintos, se hace clic en «Iniciar viaje» y se verifica la URL.

**Criterio:** todo en verde y la atribución de OSM visible.

**Evidencia:** capturas en 390 y 1366 px, con y sin cruce a Chile, para el visto bueno del dueño.

**Esfuerzo:** L (dividir en 4a mapa, 4b GPX + Iniciar viaje, 4c estaciones). 4b y 4c tocan sobre todo `src/nucleo.js` y datos, y pueden ir en paralelo con 4a si `index.html` lo escribe una sola fase a la vez.

**Alternativa si no se quiere sumar Leaflet:** dejar el `iframe` actual y sumar solo 4b y 4c (GPX, «Iniciar viaje» por tramo y la lista de estaciones con enlaces). Sin colores en el mapa, pero sin código nuevo de terceros.

**Apps de navegación para el celular (verificado el 3/12/2026):**

| App | ¿Código abierto? | Sin conexión | Giro a giro | Varias paradas / GPX | Estado |
|---|---|---|---|---|---|
| **OsmAnd** | Sí, GPLv3 | Sí | Sí, con voz | Importa GPX y **navega siguiendo el track** | Activa. La versión gratis de Play Store limita las descargas de mapas a 7 (la de F-Droid no) |
| **CoMaps** | Sí, Apache-2.0 (fork comunitario de Organic Maps de 2025) | Sí | Sí | Paradas intermedias; muestra GPX/KML, pero recalcula el camino | Activa, en Play Store, F-Droid y App Store (versión 2026.10 vista) |
| **Organic Maps** | Sí, Apache-2.0 | Sí | Sí | Como CoMaps | Activa; hubo un conflicto de gobierno que originó CoMaps |
| **Magic Earth** | **No** (gratis, pero cerrada; usa datos de OSM) | Sí | Sí | Sí | — |

**¿Mejor que Google Maps para la Patagonia y Chile?** Son mejores **sin señal** (tramos largos de la RN40 y de los pasos), porque llevan el mapa entero descargado. Son peores en tránsito en vivo, cortes y estado de los pasos (Google tampoco informa bien si un paso está cerrado: eso se mira en la Comisión Nacional de Fronteras, que ya está enlazada). **Recomendación:** Google Maps para el día a día, con el mapa offline de la zona descargado, y **OsmAnd o CoMaps como respaldo sin señal**, cargando el GPX de la app. Instalarlas es decisión del dueño y lo hace él desde la tienda; la app solo explica cómo, paso a paso.

---

## Fase 5: red anti-retroceso completa (inventario de regresiones)

**Inventario (git, del 18/11 a hoy: 63 commits sobre `index.html`, `sw.js`, `worker/` y `movil/`):**

| Cambio | Fecha y commit | ¿Rompió algo? |
|---|---|---|
| Service worker | 19/11, `1bb9828` | **Sí:** `/ir` (Booking/Airbnb) y después `/auth/` (login, 27-28/11). Causa raíz de los enlaces. |
| CSP por hash | 20/11, `9581ce1` | No rompe enlaces. Riesgo latente: cualquier `onclick=""` inline quedaría muerto en producción y no en local. Lo cubre el humo, que usa la CSP real. |
| «Para tus fechas» con `/ir` | 27/11, `e0ee10c` | Sumó 2 enlaces más que pasan por `/ir`: ya nacieron rotos |
| Login F1-F3 | 27-28/11 | Nació roto en el navegador por el service worker. Nunca se probó real (lo dice `continuidad.md`). |
| Partición del Worker | 1/12, `7733bbc` y otros | `ir()` igual que antes (se comparó) |
| `almacen.js` | 1/12, `81322da` | No toca enlaces. Riesgo: guardar o leer con el código equivocado (el caso «0 lugares» del 3/12) |
| Candado | 2/12, `001c863` | Códigos no habilitados reciben 403 al guardar o pedir rutas; se avisa (`16e7e96`). No es regresión. |
| `rel=noreferrer`, `target=_blank` | 18/11 → hoy | De 20 a 24 enlaces; ninguno se quitó. El reel en la ficha existe desde antes. |

**Por qué no se vio:** los e2e (`tests/e2e/*.py`) corren en `localhost` y en la CI solo corre `node --test`, sin navegador. `verificar_vivo.py` mira cabeceras, no clics.

**Red completa (después de la Fase 0):**
- **Humo obligatorio en la CI** (Fase 0), que crece con cada fase: toda función nueva suma su clic.
- **Regla:** cada bug arreglado agrega su caso al humo o a `tests/js` **en el mismo PR**, y el test se ve fallar antes del arreglo.
- **Después de publicar:** `humo_vivo.mjs` + `verificar_vivo.py`, dentro de `publicar.yml`. Si falla, el job queda en rojo y se avisa. La publicación anterior se recupera reejecutando el workflow del commit previo.
- **APK:** la lista de `destino()` se testea en Node. Antes de cada APK nuevo, el dueño hace una prueba manual corta con 5 toques: Booking, Maps, reel, WhatsApp y GitHub.

**Criterio:** humo con más de 25 casos × 2 viewports, todo en verde durante 3 publicaciones seguidas.

**Esfuerzo:** S (sobre la Fase 0).

---

## Opciones reales (precios y términos leídos el 3/12/2026)

| Tema | Opción | Costo | Límites | ¿Recomendada? |
|---|---|---|---|---|
| **Mapa** | Iframe actual `maps.google.com/...&output=embed` sin clave | $0 | No es la vía oficial y puede dejar de andar; una sola ruta, sin colores | Queda como respaldo |
| | **Maps Embed API oficial** (con clave restringida al dominio) | $0: «no charge» y sin límites de consultas, según Google | Clave visible en el HTML (restringida por referer); no dibuja ida y vuelta juntas ni marcadores propios | Si se quiere seguir con Google |
| | **Leaflet (servido desde el sitio) + teselas de `tile.openstreetmap.org`** | $0 | Política de OSM: atribución visible, sin uso intenso, **prohibido descargar teselas para usar sin conexión**, hay que mandar el Referer, y en uso comercial el acceso se puede cortar sin aviso | **Sí** (uso personal y de bajo volumen). Si la app se abre a terceros, pasar a un proveedor pago u a teselas propias. |
| **Ruteo** | OSRM público (`router.project-osrm.org`, hoy) | $0 | Sin uso intenso, atribución, sin garantía; el sitio pide Referer y la app manda `no-referrer` (`index.html:2281`): corregirlo | Se mantiene, con ORS como respaldo (ya existe) |
| | OpenRouteService por el Worker (hoy, F8) | $0 con clave gratis | Cupo diario de la clave | Respaldo |
| **Navegación** | **Enlace de Maps por tramo + `dir_action=navigate`** | $0, sin clave | 3 paradas intermedias en el navegador del celular, 9 en la app | **Sí** |
| | `geo:` | $0 | Un solo punto, sin ruta | Solo para «llevame a este alojamiento» en el APK |
| | **GPX para OsmAnd / CoMaps** | $0 | El usuario instala la app; OsmAnd gratis de Play con 7 mapas | **Sí**, como respaldo sin señal |
| **Estaciones** | Overpass público en vivo | $0 | La instancia principal desaconseja el uso desde apps y webs, y el uso comercial va contra su política | No |
| | **Extracto propio de OSM versionado** (una vez, con atribución ODbL) | $0, esfuerzo S | Puede estar desactualizado: se marca «según OpenStreetMap, revisá antes» y se regenera a mano cada 6 meses | **Sí** |
| | IA (hoy, `servHTML`) | Saldo de IA | Inventa: ya se marca «orientativo» | Complemento |
| **Alojamientos** | **Búsquedas de Booking/Airbnb con filtros y fechas** (hoy, vía `/ir`) | $0 | Hay que arreglar el service worker (Fase 0); la URL de búsqueda puede cambiar | **Sí** |
| | **Consulta directa por mail o WhatsApp** (F9a, Fase 3) | $0 | Solo con el contacto guardado; tope de 10 por día | **Sí** |
| | API de afiliados de Booking | Requiere ser socio aprobado | Contrato y términos comerciales | No, por ahora |
| **Enlaces** | **Arreglar el service worker y mantener `/ir`** | $0 | — | **Sí** |
| | Enlaces directos sin `/ir` (`rel=noreferrer` ya oculta el origen al hacer clic) | $0 | «Copiar enlace» y abrir en incógnito no pasan por `rel` | Alternativa si `/ir` vuelve a molestar |
| | APK: `Linking` para Instagram, Maps y WhatsApp (Fase 1) | $0 + un APK nuevo | Necesita la compilación EAS | **Sí** |

Fuentes, leídas el 3/12/2026:
- Google Maps URLs: developers.google.com/maps/documentation/urls/get-started
- Maps Embed API, uso y facturación: developers.google.com/maps/documentation/embed/usage-and-billing
- Política de teselas de OSM: operations.osmfoundation.org/policies/tiles/
- Política de Nominatim: operations.osmfoundation.org/policies/nominatim/
- Política de uso de OSRM: github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy
- Overpass API: wiki.openstreetmap.org/wiki/Overpass_API
- CoMaps: f-droid.org/packages/app.comaps.fdroid
- OsmAnd: wiki.openstreetmap.org/wiki/OsmAnd

---

## ¿Pasar a Rust ayuda? Veredicto: **no, por ahora**

**Qué es `erkamyaman/rust-anything`** (leído como dato el 3/12/2026):
- Una herramienta para **reescribir** una app en Rust de a pedazos: graba lo que devuelve el código original y compara el código portado contra esa grabación.
- Licencia Apache-2.0 (la página dice MIT o Apache).
- Unas 13.300 estrellas y 981 commits, pero **el repo se creó el 16/11/2026**, tiene menos de 3 semanas y su último cambio es del 2/12.
- No ofrece compilar a WebAssembly ni a Android: sus puentes son para Node (napi) y Python.
- Es muy joven para confiarle cuentas de plata.

**Razones:**
1. **Los problemas reales no son de lenguaje.** Lo roto es un service worker, enlaces y pantallas. Rust no arregla ninguno.
2. **Rendimiento:** `src/nucleo.js` hace cuentas de microsegundos sobre decenas de filas. WebAssembly no se notaría, y sumaría unos 100 KB, un paso de compilación y otra cosa que publicar (la CSP ya permite `wasm-unsafe-eval` por el OCR).
3. **Seguridad:** los riesgos de la app son XSS, enlaces y claves, que ya se cubren con `esc()`, `safeUrl()` y la CSP. Rust no los toca.
4. **Mantenimiento:** el dueño y las sesiones trabajan en JS. Un segundo lenguaje duplica lo que hay que entender. El Worker en Rust (workers-rs) obligaría a reescribir 9 módulos que funcionan.
5. **Lo que sí da el beneficio que se busca con Rust (menos errores en las cuentas), y más barato:**
   - (a) `// @ts-check` + JSDoc en `src/nucleo.js`, con `tsc --noEmit` en la CI: tipos sin cambiar de lenguaje ni de archivo;
   - (b) más tests por propiedades con `fast-check`, que ya está instalado (lo pide la Fase B de la auditoría);
   - (c) el oráculo independiente `tests/js/auditor.js`.

**Si algún día se reconsidera:** solo `src/nucleo.js` a Rust/WASM, después de la Fase C de la auditoría y con ficha `decision-del-dueno`. No se recomienda instalar `rust-anything`.

---

## Decisiones que necesito del dueño

1. **Playwright en la CI y en la PC**, como paquete de prueba con versión fija y sin tocar la app (ficha `decision-del-dueno`). Sin esto no hay red anti-retroceso automática. Lo recomiendo: es de Microsoft, licencia Apache-2.0 y ya se usa en `tests/e2e`.
2. **Mapa:** Leaflet + OSM (recomendado) o seguir con Google (iframe o Embed API con clave).
3. **Estaciones:** usar un extracto propio de OSM con atribución.
4. **APK nuevo** con los enlaces a apps. Hace falta `EXPO_TOKEN` y que pruebes 5 toques.
5. **Textos** de «Buscar precios en internet» y «Pedir disponibilidad»: los apruebas con capturas.
6. **Apps de navegación:** si querés que la app te explique cómo instalar OsmAnd o CoMaps. La instalación la hacés vos.

## Qué NO hacer

- No borrar el service worker «para que ande»: se pierde el uso sin conexión. Se arregla el manejo de las redirecciones.
- No sacar `rel="noopener noreferrer"` ni `safeUrl()`/`esc()` para «destrabar» enlaces.
- No usar Overpass ni Nominatim en vivo para muchas consultas, ni descargar teselas de OSM para usar sin conexión.
- No meter una clave de Google sin restringir.
- No abrir el login de GitHub dentro del WebView del APK como solución.
- No reescribir en Rust ni en otro framework.
- No publicar nada visible sin capturas aprobadas.
- No mezclar fases en un mismo PR.
- No confirmar hipótesis cambiando producción.

## Cómo encaja con `auditoria-3-12-plan.md`

**Orden:** Fase 0 → Fase 1 → Fase 2 → Fase 3 → Fase 4 (4a/4b/4c) → Fase 5 → recién después la **Fase A** de la auditoría, y luego su orden: B → D → G → E → C → F → H.

Pendientes de la auditoría que se absorben acá:
- el reintento de `verificar_vivo.py` (Fase 0);
- el Referer de OSRM (Fase 4);
- el login real en Chrome, PWA y APK (decisión 8 de la auditoría): se puede probar recién después de la Fase 0, porque hoy el service worker lo rompe.

## Reglas de oro para la sesión que lo ejecute

1. **No retroceder:** cada arreglo trae su test de no-regresión y se ve fallar antes del cambio.
2. **Un worktree y un PR por fase.** Una sola fase escribe `index.html` a la vez. Los cambios en `src/nucleo.js` y `src/almacen.js` se hacen ahí y se corre `node tools/armar.js`.
3. **Commits chicos**, en español y sin tildes, que digan qué cambió y por qué.
4. **Mergear** con `gh pr merge N --rebase`, solo con todos los checks en verde (`gh pr checks N --watch`).
5. **«Listo» solo con:**
   - el PR mergeado;
   - la CI de `main` en verde;
   - `python tools/verificar_vivo.py verificar.json` al 100 %;
   - la suite de humo y `humo_vivo.mjs` al 100 %;
   - capturas de 390 y 1366 px aprobadas, si hay cambios visibles;
   - `docs/continuidad.md` al día;
   - la tabla de `cierre-con-evidencia`;
   - revisión de `code-reviewer` y `security-auditor`.
6. **Si se toca `worker/*.js`:** redeployar antes de mergear (la huella de `/version`).
