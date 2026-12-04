# Ruta 2027 — reglas del proyecto

## Continuidad

- `docs/continuidad.md` (regla global «Entre sesiones»). `docs/` es público dentro del repo: nada de claves ni datos personales reales.

### Una sola cuenta, varios dispositivos (PC, nube, Android)

El dueño abre sesiones desde la PC, la nube y el celular, y una no ve la otra. Lo único que comparten es `main` en GitHub.
- **Fuente de verdad:** la sección «Pedidos abiertos» al principio de `docs/continuidad.md` en `origin/main`. No cuentan la
  memoria de una sesión, una tarjeta propuesta, un despertar agendado ni un worktree local.
- **Automatico (pedido del dueño, 3/12 noche, Android):** el hook `SessionStart` de `.claude/settings.json` corre `node tools/pedidos.js` y muestra en cada sesion nueva (PC, terminal, Android o nube) los «Pedidos abiertos» de `origin/main` y las ramas sin mergear. Lo que NO se comparte (memoria y `CLAUDE.md` globales de la PC): lo importante se escribe en `docs/continuidad.md`.
- **Al empezar:** `git fetch origin` y leer «Pedidos abiertos» y las últimas entradas de `origin/main:docs/continuidad.md`
  (no la copia local, que puede estar vieja), más las ramas y PR abiertos.
- **Pedido nuevo del dueño:** anotarlo en «Pedidos abiertos» (fecha, origen, texto casi literal) y llevarlo a `main` en ese
  mismo turno, antes de trabajar (PR solo de docs, mergeado sin esperar).
- **Al avanzar, pausar (límite de uso, contexto) o cerrar:** poner el estado de cada punto (pendiente / en curso en rama X /
  hecho en PR N) y llevarlo a `main`. El código a medias va commiteado y pusheado en su rama; nada queda solo en la PC.

## Cómo se trabaja: REA (Reverse Engineer Apps)

Antes de construir una función nueva, mirá cómo la resuelven apps que ya existen (Wanderlog, TripIt, Google Travel,
Polarsteps, Roadtrippers, etc.): qué flujo usan, qué datos piden, qué dejan afuera. Anotá en el spec de la fase lo que se
copia, lo que se descarta y por qué. Se toma la idea, nunca código, marcas ni textos de otra app.

## Reglas de Karpathy

- Skill `karpathy-guidelines`: mínimo código, cambios quirúrgicos y un criterio de éxito verificable por tarea. El cierre es el global.
- Ver antes de implementar (regla global «Spec primero», skill `capturas`): los arreglos de errores que no cambian el
  diseño van directo, entregados con su antes/después.

## Controles anti-errores (desde el 20/11/2026)

- Al abrir una fase: skill `spec-primero`, con el spec en `docs/specs/`.
- Al cerrar: skill `cierre-con-evidencia`. "Listo" = PR mergeado + CI de `main` verde + `python tools/verificar_vivo.py verificar.json`
  en verde contra el sitio en vivo + `docs/continuidad.md` al día. Revisión con los agentes integrados `code-reviewer` y `security-auditor`.
- El Worker en vivo tiene que ser el del repo: `/version` devuelve la huella sha256 de todos los `worker/*.js` (`tools/huella_worker.py`) y la CI falla si no coincide. Al cambiar
  algun `worker/*.js`, redeployar (CI con `CLOUDFLARE_API_TOKEN`, o el conector de Cloudflare con `WORKER_SHA` = la huella) ANTES de mergear.

## Técnica

- La app es un solo `index.html` (JS sin dependencias). No partirlo salvo que una fase lo pida.
- Las cuentas puras (sin `S`, DOM ni red) están en `src/nucleo.js`; se edita ahí y se corre `node tools/armar.js` (copia el módulo entre `/*NUCLEO:inicio*/` y `/*NUCLEO:fin*/` de `index.html`). No editar esa región a mano: un test lo chequea.
- Donde se guardan lugares y viajes (Claude, Worker o localStorage) lo decide solo `src/almacen.js` (`almacen.modo()/guardar/borrar/cargar`); se edita ahi y se corre `node tools/armar.js` (región `/*ALMACEN:inicio*/`). No usar `window.claude.use` ni `localStorage("ruta2027")` sueltos en `index.html`; el módulo no toca `S`, DOM ni red.
- Todo link que viene de datos del usuario o de la IA pasa por `safeUrl()` antes de guardarse o mostrarse.
- Todo texto que va a `innerHTML` pasa por `esc()`.
- Claves (Claude API, Firecrawl, Google) solo como secretos del Worker de Cloudflare, nunca en el cliente ni en el repo.
- Tests: `node --test "tests/js/*.test.js"`. Prueba en navegador: abrir `index.html` servido por HTTP (modo local).
