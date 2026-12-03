# M1a — «Ver reel» a la vista (4/12/2026)

Fase M1a de `ciclo-objetivo.md` (F1 web de `arreglos-4-12-plan.md`). Hoy el reel solo aparece al final de «Editar lugar».

## REA
Wanderlog y Polarsteps muestran la fuente original como enlace chico en la tarjeta y arriba del detalle. Se toma la idea.

## Qué cambia
- `reelUrl(p)`: el `link` pasado por `safeUrl()`; si no hay y el id es `ig_<codigo>`, `https://www.instagram.com/reel/<codigo>/` (también por `safeUrl()`).
- `rowHTML`: la fila pasa a un `<div class="rowbox">` con el `<button class="row">` y, afuera del botón, un `<a>` «Ver reel».
- `openPlace`: botón grande «Ver el reel original» arriba de los campos.

## Criterio de éxito (medible)
Los tests nuevos de M1a en `tests/js/lugares.test.js` fallan antes y pasan después. `node --test "tests/js/*.test.js"`: fail 0.
Capturas 390x844 y 1366x768, antes y después.

## Invariantes
- Nunca hay un `<a>` dentro de un `<button>`.
- Todo enlace pasa por `safeUrl()` (solo https con punto); todo texto a `innerHTML` por `esc()`.
- `data-place` sigue solo en el botón: clic en la fila abre la ficha como antes.
- Sin reel (ni link ni `ig_`), la fila queda igual que hoy.

## No se toca
`movil/`, `worker/`, `sw.js`, el formulario ni el enlace al final de «Editar lugar».
