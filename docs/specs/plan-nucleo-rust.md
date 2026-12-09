# Plan: cuentas del núcleo en Rust u otra arquitectura, probadas con datos reales

Modo: cambio
Tipo: experimento con decisión. Si gana un cambio de arquitectura, ese cambio abre su propio plan en modo desde-cero.
Fecha: 2026-12-09
Estado: borrador. Espera el OK del dueño para instalar Rust (ficha `decision-del-dueno`).
Pedido: dueño, 09/12/2026 (sesión de la PC): «adaptalo a ruta-2027; que pruebe en Rust o con otra arquitectura, datos reales».
Base: formato de la skill `ciclo` de gestion-ripiera (Tarea, Carriles, Criterio de término), más las secciones Datos reales y
Arquitectura. Se conecta con D10 de `docs/specs/devolucion-5-12-plan.md` («que los cálculos no tengan errores»).

## Tarea

Rehacer las cuentas de `src/nucleo.js` en Rust, compararlas con las de hoy sobre datos reales y decidir con números qué arquitectura queda (D10).

## Ambición

- **Sin techo.** La meta es que ninguna cifra que ve el dueño pueda salir mal: ni `NaN`, ni signo cambiado, ni un total distinto
  de la suma de sus filas, ni un rango desordenado. No alcanza con «que ande». Los topes parten el trabajo en PRs, nunca achican
  la meta.
- **Otro lenguaje vale.** Rust es el candidato principal y TypeScript estricto es el segundo. Las versiones se comparan lado a lado
  con los mismos datos reales.
- **Código abierto.** Rust es MIT/Apache-2.0. Los crates van solo con licencia MIT, Apache-2.0 o BSD (por ejemplo `serde_json`,
  `proptest` y `wasm-bindgen`). Cada uno lleva su ficha `decision-del-dueno` antes de entrar, con versión fija y `Cargo.lock`
  versionado.
- **No se para hasta terminar.** Lo bloqueado se anota en «Pedidos abiertos» y se sigue por otro camino. Por ejemplo, si Rust
  todavía no está instalado, se arma la comparación con TypeScript y se mide igual.

## Datos reales

Todo se prueba con datos reales. Estas son las fuentes, y ninguna se inventa:

1. **Estaciones:** `datos/estaciones-patagonia.json`, el extracto de OSM con 1646 estaciones. Ya está en la PC y fuera de git.
2. **Las tres escapadas del 5/12** (San Rafael, Villa Traful y Merlo): rutas de OSRM, alojamientos, precios investigados y las
   cifras de control que dio la app con `rangoDeFilas`: San Rafael $2.510.646 y Villa Traful $3.038.391, sin imprevistos. Se
   reconstruyen como entradas de `costoViaje` y `ajusteViaje`.
3. **D1 en vivo, solo lectura** (conector de Cloudflare): planes, viajes y lugares guardados del código activo (`a70a0949…`).
   Se exportan con su fecha.
4. **Cotizaciones del día** que usa la app (dólar, peso chileno, real, peso uruguayo e IPC), guardadas con su fecha.
5. **Viajes pagados**, cuando el dueño los cargue (M10, mediados de 2027): `tests/fixtures/dorado.json` mide el error real (MAPE).

Reglas:

- Los datos reales viven en `privado/datos-reales/`, que está ignorado por git. Nunca van en tests, commits, capturas, PRs ni
  `docs/`.
- Al repo llegan solo números agregados: cantidad de casos, diferencias en centavos y tiempos.
- Los tests del repo usan datos inventados con la misma forma, generados con fast-check y proptest. La comparación con datos
  reales corre en la PC, y su salida se pega en la evidencia de la continuidad.
- En D1 no se escribe nada dentro de este plan.

## Arquitectura

**Hoy:** la app es un solo `index.html` sin dependencias. Las cuentas puras están en `src/nucleo.js` (440 líneas de JS) y
`node tools/armar.js` las copia a `index.html`. El Worker (`worker/*.js`) no hace cuentas de presupuesto. Los tests son
`node --test` (66 archivos) más fast-check. La CSP ya permite `'wasm-unsafe-eval'` (`worker/sitio.js:64`).

**Qué la aprieta:**
- La plata se guarda en `number` de JS, o sea con coma flotante.
- Los errores silenciosos pasan sin aviso: `+v||0` convierte un dato malo en 0.
- Las monedas son texto suelto (la cadena de `?:` de `aARS`), así que nada obliga a cubrir cada caso.
- D10 pide cero errores de cálculo.

**Opciones:**

| # | Arquitectura | Qué cambia | Costo |
|---|---|---|---|
| 1 | Seguir en JS, con las propiedades del plan D10 | Solo tests | Bajo. Los errores de tipo siguen siendo posibles |
| 2 | JS con chequeo de tipos (`// @ts-check` y JSDoc, `tsc --noEmit` en la CI) | Anotaciones, sin paso de build | Bajo a medio. El sitio no cambia |
| 3 | Rust como oráculo: corre solo en los tests y compara, no se publica | Crate `rust/nucleo` y comparador | Medio. Hay dos versiones que mantener |
| 4 | Rust compilado a WebAssembly en el sitio | `index.html` carga `nucleo.wasm`; cambian `armar.js`, `sw.js` y la huella | Alto. Suma un paso de build, peso y riesgo para el LCP |
| 5 | Cuentas en el Worker con Rust (`workers-rs`) | El cliente le pide el presupuesto al Worker | Alto. Sin red no hay cuentas y se pierde el modo local |

**Se decide por estas medidas, todas tomadas con datos reales:**

- **Diferencias entre JS y Rust**, en centavos y por caso. Cada una se explica: es un error de JS, un error de Rust o un redondeo
  aceptado (como máximo 1 centavo por fila).
- **Errores reales encontrados**, cada uno con su test que falla en JS.
- **Peso agregado al sitio** (KB con gzip, medido por `tests/js/peso.test.js`) y **LCP** de Lighthouse frente al presupuesto
  vigente (2253 ms, `docs/specs/lighthouse-ci.md`).
- **Tiempo de `costoViaje`** en los casos reales, JS contra WASM.
- **Archivos y líneas que toca un cambio típico** de cuentas, por ejemplo sumar una moneda.

**Regla de decisión,** escrita antes de medir:

- Si Rust encuentra uno o más errores reales que las propiedades en JS no encontraron, se adopta por lo menos la opción 3: el
  oráculo queda en la CI con casos inventados.
- La opción 4 se elige solo si además se cumplen cuatro cosas:
  - suma 60 KB con gzip o menos;
  - el LCP queda dentro del presupuesto;
  - no se rompen el modo local ni el service worker;
  - el dueño da su OK, y el cambio va en un plan propio desde cero.
- Si no aparece ningún error, queda la opción 1 o la 2, y Rust se anota como «probado y descartado», con sus números.

**Decisión:** se completa en el hito 5, en `docs/specs/decision-nucleo.md`, con la tabla de medidas.

## Carriles

- **No se toca:** `index.html`, `worker/`, `sw.js`, `movil/` ni producción (D1 solo se lee). La app en vivo no cambia en este
  plan.
- **Instalar Rust** requiere la ficha `decision-del-dueno` aprobada: `rustup` con versión fija y sin `curl | sh`. El target
  `wasm32-unknown-unknown` se agrega solo si se llega a la prueba de WASM del hito 5.
- **Fuente de verdad:** las cuentas siguen siendo las de `src/nucleo.js` hasta que haya decisión. Rust no reemplaza nada mientras
  tanto.
- **Una fase a la vez escribe `index.html`** (regla del ciclo M0-M12). Este plan no lo escribe.

| Tope | Máximo |
|---|---|
| Archivos de código por PR | 8 |
| Líneas de código por PR | 300 |
| Intentos por hito | 3 |
| Rondas de revisión | 3 |

## Criterio de término

- Las cuentas de hoy siguen iguales — `node --test "tests/js/*.test.js"` → `fail 0` y `pass` no menor que el último anotado
- El núcleo armado sigue igual — `node tools/armar.js --check` → código 0
- El Rust compila y pasa sus tests — `cargo test --manifest-path rust/nucleo/Cargo.toml` → `test result: ok`, sin fallas
- JS y Rust coinciden con datos reales — `node tools/comparar-nucleo.mjs privado/datos-reales` → `diferencias sin explicar: 0`, con todos los casos reales (las 3 escapadas y todos los planes de D1)
- Las cifras de control salen iguales — `node tools/comparar-nucleo.mjs privado/datos-reales` → San Rafael 2.510.646 y Villa Traful 3.038.391, en JS y en Rust
- Las propiedades valen en los dos lenguajes — `cargo test` (proptest) y `node --test tests/js/nucleo-propiedades.test.js` → `ok`: el total es la suma de las filas; mínimo ≤ probable ≤ máximo; sin `NaN` ni negativos
- La decisión queda escrita con sus números — `node -e "process.exit(/\| *\|/.test(require('fs').readFileSync('docs/specs/decision-nucleo.md','utf8'))?1:0)"` → código 0 (ninguna celda vacía)
- El dueño dio su visto bueno a la decisión — `node tools/pedidos.js` → la línea de este plan dice «APROBADO por el dueño»
- La CI de `main` está en verde — `gh run list --branch main --limit 2` → «Tests» en success

## Hitos

### 1. Datos reales a la PC y ficha de Rust
Ficha `decision-del-dueno` de Rust. Exportar D1 (solo lectura) y reconstruir las 3 escapadas como entradas en
`privado/datos-reales/`. El comparador corre primero solo con JS.
- Comprueba: `node tools/comparar-nucleo.mjs privado/datos-reales --solo-js` → San Rafael 2.510.646 y Villa Traful 3.038.391

### 2. Las cuentas de plata en Rust
`rust/nucleo`: `aARS`, `aMoneda`, `precioNoche`, `litrosViaje`, `costoViaje`, `rangoDeFilas`, `veredictoDe`, `topeDe` e
`ipcFactor`. La plata va en centavos (`i64`) y las monedas como `enum`. Un binario lee JSON y escribe JSON.
- Comprueba: `cargo test --manifest-path rust/nucleo/Cargo.toml` → `test result: ok`

### 3. Comparación lado a lado
`tools/comparar-nucleo.mjs` corre las dos versiones con cada caso real y con 10.000 casos generados por fast-check. Cada
diferencia se explica o se arregla con su test, que primero falla.
- Comprueba: `node tools/comparar-nucleo.mjs privado/datos-reales` → `diferencias sin explicar: 0`

### 4. Ruta y estaciones
`hav`, `estacionesCerca` y `huecosSinEstacion`, con las 1646 estaciones reales y las rutas de OSRM de las escapadas.
- Comprueba: `node tools/comparar-nucleo.mjs privado/datos-reales --ruta` → mismas estaciones cercanas por tramo en JS y en Rust

### 5. Medir y decidir
Una prueba de WASM en una página aparte, fuera de `index.html`, para medir peso y LCP. Después, escribir
`docs/specs/decision-nucleo.md` con la tabla de medidas y mostrársela al dueño.
- Comprueba: `npx lhci autorun` sobre la página de prueba → LCP y KB anotados en la tabla; visto bueno del dueño

## Frenos

- Tercer intento fallido, el mismo error dos veces o 3 rondas sin avance: anotar «BLOQUEADO» con la pregunta «¿es el diseño?» en
  «Pedidos abiertos» y volver a la sección Arquitectura.
- Una diferencia entre JS y Rust que no se explica en 2 intentos: queda como test pendiente, con un caso inventado de la misma
  forma, y se sigue.
- Plata, cuentas, normativa o algo que no se puede deshacer (instalar Rust, publicar WASM, escribir en D1): OK del dueño.
- Uso de la cuenta: a 70 % del límite de 5 horas, modo orquestador; a 85 %, traspaso (regla global).

## `/goal` para la sesión que lo ejecute

```text
/goal El plan docs/specs/plan-nucleo-rust.md llega a termino cuando, en este mismo turno y con la salida real de cada comando pegada en el chat (sin resumirla), se cumple TODO esto sobre origin/main: 1) `node --test "tests/js/*.test.js"` da fail 0; 2) `node tools/armar.js --check` sale con 0; 3) `cargo test --manifest-path rust/nucleo/Cargo.toml` da "test result: ok"; 4) `node tools/comparar-nucleo.mjs privado/datos-reales` muestra "diferencias sin explicar: 0" y las cifras de control 2.510.646 y 3.038.391 en JS y en Rust; 5) docs/specs/decision-nucleo.md existe con la tabla de medidas completa; 6) `gh run list --branch main --limit 2` muestra Tests en success. Restricciones: no tocar index.html, worker/, sw.js ni movil/; datos reales solo en privado/; maximo 3 intentos por hito; o frena a los 40 turnos.
```

## Vuelta atrás

- Todo lo que se agrega es aparte (`rust/`, `tools/comparar-nucleo.mjs` y los tests nuevos), así que cada PR se deshace con
  `git revert <sha>`.
- Los datos reales de `privado/datos-reales/` van a la Papelera.
- La app en vivo no cambia.

## Dudas

ninguna
