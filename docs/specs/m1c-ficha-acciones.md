# M1c — Ficha del lugar con acciones (4/12/2026)

Pedido del dueño (3/12): tocar una fila NO abre «Editar lugar»; abre una **ficha** con acciones reales. Va en la rama y el PR de M1a (un solo visto bueno). Ver `ciclo-objetivo.md` (fila M1c y §9).

## REA
Wanderlog, Google Travel y TripIt muestran una ficha con acciones (mapa, cómo llegar, reservar, contacto) y dejan la edición como acción aparte. Se toma la idea, nunca código ni textos.

## Qué hay en la ficha (todo con código que ya existe)
| Acción | Sale de | Aparece si | Si falta |
|---|---|---|---|
| Reel o publicación | `reelUrl(p)` | hay link o id `ig_` | no aparece |
| Google Maps | `gmSearch(lugarQ(nombre, localidad, provincia))` | siempre | — |
| Cómo llegar | `maps/dir/?api=1&origin=<salida>&destination=<lugar>` | `S.plan.salida` | aviso «cargá tu salida en Planear» |
| Reservar en Booking y Airbnb | `busquedaAloj` + `irLink(safeUrl(..))` | `tipo==="alojamiento"` y fechas del plan | aviso «Elegí fechas en Planear para reservar» |
| Consultar por WhatsApp | `armarConsulta(p, plan, firma).wa` | contacto `wa` válido y `puedeConsultar` ok | aviso de qué falta; sin botón |
| Consultar por mail | `armarConsulta(..).mail` | contacto `mail` válido y `puedeConsultar` ok | ídem |
| Abrir en Gmail web | `https://mail.google.com/mail/?view=cm&fs=1&to=..&su=..&body=..` (`encodeURIComponent`) | igual que mail | ídem |
| Copiar mensaje | texto de `armarConsulta` | hay fechas y personas | aviso |
| Editar | `openPlace(p)` | siempre, botón secundario | — |

El formulario suma **Mail** y **WhatsApp**: `MAIL_RE` y 8 a 15 dígitos; si no valida, se descarta. El contacto nunca se deduce.
Al tocar WhatsApp, mail o Gmail se anota la consulta (`ruta2027_consultas` en `localStorage`) para respetar el tope de 10 por día y una por negocio (`puedeConsultar`). Nunca se envía nada solo.

## Criterio de éxito (medible)
1. `tests/js/ficha.test.js` en verde; fallaban antes de escribir `fichaHTML`.
2. `node --test "tests/js/*.test.js"`: fail 0, sin borrar ni debilitar tests.
3. `python tests/e2e/acciones.py`: 13 casos, 390x844 y 1366x768, con y sin service worker, una línea `OK <botón> -> <host/ruta>` por caso, 0 errores de consola o pageerror, 0 popups al propio host.
4. `python tests/e2e/botones.py` sigue en verde.
5. Capturas antes y después de fila y ficha en ambos tamaños.

## Invariantes
- Nunca un `<a>` dentro de un `<button>`.
- Todo texto a `innerHTML` por `esc()`; todo `https` por `safeUrl()` (el prefijo `/ir?u=` de `irLink` se pone después de `safeUrl`).
- `javascript:` y similares no generan enlace. Sin contacto no hay `wa.me` ni `mailto:` y se dice qué falta.
- Las claves siguen solo en el Worker; no se agrega ninguna dependencia.

## No se toca
`movil/`, `worker/`, `sw.js`, `src/nucleo.js` (se usa `armarConsulta`/`puedeConsultar` tal cual).

## Correcciones de la revisión de código (4/12)
- Anotar consultas (`anotarConsulta`, en `src/nucleo.js`): una entrada por lugar y día (WhatsApp, mail y Gmail del mismo lugar son una; el tope de 10 cuenta lugares); si el lugar ya tenía una consulta, la nueva es `recordatorio` (con eso `puedeConsultar` la bloquea para siempre). Se anota con `click` (incluye Ctrl+clic y teclado) y `auxclick` (botón del medio); el clic derecho solo abre el menú y no cuenta.
- `consultasLeer`: un JSON roto no se pisa; el crudo queda en `ruta2027_consultas_roto`. Si `localStorage` falla, la ficha muestra `almacen.avisoDeError(e)`.
- `readPlace` conserva las claves de contacto que no son mail/wa; si lo escrito en Mail o WhatsApp no vale, «Guardar» avisa en vez de descartarlo en silencio (`contactoAviso`).
- Booking y Airbnb de la ficha usan `plan.nivel` y las coordenadas (`coordsAloj`), como las opciones del plan.
- `reelUrl` no inventa `/reel/` si el link guardado era `/p/` o `/tv/`; el botón dice «Ver reel» o «Ver publicación» según el link (`reelEtq`).
- `contactoValido` y `anotarConsulta` viven en `src/nucleo.js` (`node tools/armar.js --check` en 0). El mensaje de tope usa `CONSULTA_TOPE_DIA`.
- La ficha no muestra el precio (no tiene fecha ni origen ahí). Los tips sin localidad ni provincia no ofrecen Google Maps ni Cómo llegar.
- La firma no tiene fuente en la app (no hay nombre de usuario cargado): `fichaHTML` la acepta pero `openFicha` no la pasa, y los tests ya no la usan.
