# Guardar o avisar (auditoría 2/12/2026, mejora 1 de 3)

## Objetivo
La app nunca muestra como guardado algo que no se guardó. Si guardar o borrar falla, la persona ve un aviso y la pantalla
queda como estaba.

## Hallazgos que cubre (revisión «errores que se callan», 2/12)
1. `src/almacen.js` `puertaLocal.persistir`: `try{setItem}catch{}` se traga el error (celular lleno, Safari privado) y la lista
   en memoria ya cambió. `saveItem` solo avisaba en la nube.
2. Importar respaldo: los documentos inválidos se descartaban sin decirlo, y si se cortaba decía «Probá de nuevo» sin el motivo.
3. `removeItem` no avisaba nada; las hojas decían un genérico «No se pudo eliminar».
4. `catch{}` vacíos en borrar gasto, cambiar km reales y agregar ítem del checklist.

## Criterio de éxito (medible)
- `puertaLocal.guardar/borrar` con un storage cuyo `setItem` falla: rechaza con `{code:"quota_exceeded"}` y una lectura
  posterior devuelve la lista de ANTES (test en `tests/js/almacen.test.js`).
- `respaldoIgnorados(o, docs)` cuenta los documentos descartados sin contar el `geo` (test en `tests/js/nucleo.test.js`).
- Guardia: en `index.html` ningún `saveItem`/`removeItem`/`guardar(` va seguido de `catch{}` vacío (test `guardar-avisa.test.js`).
- `saveItem` y `removeItem` muestran `almacen.avisoDeError(e)` también en modo local.

## Invariantes
- En la nube no cambia la conducta (los datos siguen llegando por `cargar`).
- El texto del aviso sale de `AVISOS_GUARDADO` (un solo lugar).

## Fuera de alcance (anotado como pendiente)
- Candidatos de la IA que se duplican al reintentar un guardado parcial (`index.html` ~2699).
- Detalle de servicios en ruta que queda vacío si la IA devuelve basura (`index.html` ~2506).
- Filas corruptas de D1 que `datosListar` salta en silencio.

## REA
Google Keep y Wanderlog muestran «Sin conexión / no se guardó» en lugar de fingir el guardado; se toma la idea de avisar
y volver atrás, no textos ni código.
