# Ruta 2027 — reglas del proyecto

## Continuidad (regla fija)

- Al EMPEZAR cualquier tarea, leé `docs/continuidad.md`: qué se hizo, qué falta, qué no rehacer.
- Al TERMINAR (o antes de agotar el límite de la sesión), actualizalo y commiteá. Una fase por sesión.
- `docs/` es público dentro del repo: nada de claves ni datos personales reales.

## Cómo se trabaja: REA (Reverse Engineer Apps)

Antes de construir una función nueva, mirá cómo la resuelven apps que ya existen (Wanderlog, TripIt, Google Travel,
Polarsteps, Roadtrippers, etc.): qué flujo usan, qué datos piden, qué dejan afuera. Anotá en el spec de la fase lo que se
copia, lo que se descarta y por qué. Se toma la idea, nunca código, marcas ni textos de otra app.

## Reglas de Karpathy

1. Pensar antes de codear: escribir supuestos y dudas; si algo es ambiguo, preguntar al dueño.
2. Simplicidad primero: el mínimo código que resuelve. Sin frameworks ni dependencias si no hacen falta.
3. Cambios quirúrgicos: tocar solo lo que la tarea pide. No reordenar ni "mejorar" código vecino.
4. Por objetivos: cada tarea con un criterio de éxito verificable (test o prueba) y repetir hasta cumplirlo.
5. Terminar es publicar: al cerrar una tarea con tests en verde, subir la rama, abrir el PR y mergearlo a `main` sin preguntar, y confirmar que "Publicar" salió bien. Nunca dejar commits fuera de `main` ni avisar "listo" antes de eso.
6. Ver antes de implementar: todo cambio visible (diseño, pantallas, flujo, textos, íconos, videos) se muestra antes con
   capturas antes/después en celular y compu (Playwright) o un video corto (Remotion + ffmpeg con las skills de
   `remotion-dev/skills` y `digitalsamba/claude-code-video-toolkit`), y se espera el visto bueno del dueño. Los arreglos
   de errores que no cambian el diseño van directo, entregados con su antes/después.

## Controles anti-errores (desde el 20/11/2026; el plugin ECC y las skills de terceros ya no están instalados)

- Al abrir una fase: skill `spec-primero` (spec en `docs/specs/` con criterio de éxito e invariantes) y tests que fallan antes del código.
- Al cerrar: skill `cierre-con-evidencia`. "Listo" = PR mergeado + CI de `main` verde + `python tools/verificar_vivo.py verificar.json`
  en verde contra el sitio en vivo + `docs/continuidad.md` al día. Revisión con los agentes integrados `code-reviewer` y `security-auditor`.
- El Worker en vivo tiene que ser el del repo: `/version` devuelve la huella sha256 de todos los `worker/*.js` (`tools/huella_worker.py`) y la CI falla si no coincide. Al cambiar
  algun `worker/*.js`, redeployar (CI con `CLOUDFLARE_API_TOKEN`, o el conector de Cloudflare con `WORKER_SHA` = la huella) ANTES de mergear.
- No se instalan skills, plugins ni MCP de terceros (`~/.claude/decisiones.md`). Una sesión por carpeta: cada una en su worktree.

## Técnica

- La app es un solo `index.html` (JS sin dependencias). No partirlo salvo que una fase lo pida.
- Las cuentas puras (sin `S`, DOM ni red) están en `src/nucleo.js`; se edita ahí y se corre `node tools/armar.js` (copia el módulo entre `/*NUCLEO:inicio*/` y `/*NUCLEO:fin*/` de `index.html`). No editar esa región a mano: un test lo chequea.
- Donde se guardan lugares y viajes (Claude, Worker o localStorage) lo decide solo `src/almacen.js` (`almacen.modo()/guardar/borrar/cargar`); se edita ahi y se corre `node tools/armar.js` (región `/*ALMACEN:inicio*/`). No usar `window.claude.use` ni `localStorage("ruta2027")` sueltos en `index.html`; el módulo no toca `S`, DOM ni red.
- Todo link que viene de datos del usuario o de la IA pasa por `safeUrl()` antes de guardarse o mostrarse.
- Todo texto que va a `innerHTML` pasa por `esc()`.
- Claves (Claude API, Firecrawl, Google) solo como secretos del Worker de Cloudflare, nunca en el cliente ni en el repo.
- Tests: `node --test "tests/js/*.test.js"`. Prueba en navegador: abrir `index.html` servido por HTTP (modo local).
