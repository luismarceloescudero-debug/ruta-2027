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

## ECC (Everything Claude Code)

Al abrir una fase, `planner`; tests primero con `tdd-guide`; al cerrar, `code-reviewer` y `security-reviewer`.

## Técnica

- La app es un solo `index.html` (JS sin dependencias). No partirlo salvo que una fase lo pida.
- Todo link que viene de datos del usuario o de la IA pasa por `safeUrl()` antes de guardarse o mostrarse.
- Todo texto que va a `innerHTML` pasa por `esc()`.
- Claves (Claude API, Firecrawl, Google) solo como secretos del Worker de Cloudflare, nunca en el cliente ni en el repo.
- Tests: `node --test "tests/js/*.test.js"`. Prueba en navegador: abrir `index.html` servido por HTTP (modo local).
