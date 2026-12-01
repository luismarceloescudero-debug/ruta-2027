# Ruta 2027

App para planificar escapadas y vacaciones 2027 a partir de lugares guardados de Instagram: presupuesto como primer filtro, calendario de fines de semana largos 2027, comparación de bases por costo real y propuestas armadas con IA.

Hoy es un único `index.html` que corre como artifact de Claude (usa `window.claude` para datos, IA, búsqueda web y Google Calendar) y, fuera de Claude, en modo local. El plan es convertirla en app multiplataforma (web instalable, Android, iOS) con un backend propio en Cloudflare. Se publica en https://ruta-2027.mescudero.workers.dev (Worker de Cloudflare).

- Plan y auditoría: ver el doc «Ruta 2027 — Auditoría y plan multiplataforma».
- Estado del trabajo: [`docs/continuidad.md`](docs/continuidad.md).
- Reglas para trabajar en el repo: [`CLAUDE.md`](CLAUDE.md).

## Tests

```
node --test "tests/js/*.test.js"
```

Sin dependencias: los tests leen las funciones directamente de `index.html` (`tests/js/cargar.js`).

Las cuentas puras (km, noches, costo, alertas, rutas) viven en `src/nucleo.js`: se edita ese archivo y se corre `node tools/armar.js`, que lo copia dentro de `index.html` entre `/*NUCLEO:inicio*/` y `/*NUCLEO:fin*/` (la app se sigue publicando como un solo `index.html`). `node tools/armar.js --check` lo verifica y lo corre un test. Los tests importan el núcleo directo; el resto lo siguen leyendo de `index.html`.
