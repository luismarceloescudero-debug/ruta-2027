# El botón «Ver 3 presupuestos» no tapa el calendario (auditoría 2/12/2026, mejora 3 de 3)

## Objetivo
En tablet y compu (≥768 px) el botón fijo de abajo queda en la columna izquierda (la de la plata) y nunca encima de los
días del calendario (columna derecha), que son los botones más chicos de la pantalla.

## Criterio de éxito
- Test `tests/js/boton-no-tapa.test.js`: dentro de `@media (min-width:768px)`, `.plan-cols>.go` tiene `grid-column:1`.
- Capturas 1366×768 y 820×1180: el rectángulo del botón no se cruza con el de `.c-when` (medido en el navegador).
- 390 px (celular): sin cambios.

## Invariantes
- El botón sigue fijo abajo (sticky) al bajar por el formulario.

## REA
Google Flights y Booking ponen la acción principal pegada al formulario que la completa, no sobre el calendario.
