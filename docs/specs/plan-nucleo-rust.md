# Plan: cuentas del núcleo en varios lenguajes y arquitecturas, probadas con datos reales

Modo: cambio
Tipo: experimento con decisión. Si gana un cambio de arquitectura, ese cambio abre su propio plan en modo desde-cero.
Fecha: 2026-12-09 (v2)
Estado: borrador. Lo que no instala nada (hitos 0 a 3) puede arrancar ya. Instalar Rust o paquetes espera el OK del dueño
(ficha `decision-del-dueno`).
Pedido: dueño, 09/12/2026 (sesión de la PC): «adaptalo a ruta-2027; que pruebe en Rust o con otra arquitectura, datos reales»
y después: «usá varios lenguajes y arquitecturas, elegí el mejor, con datos reales, herramientas de análisis de datos potentes,
scripts de cálculo avanzados, open source, diseño moderno, las mejores skills, ciclo de bucle, app funcional a la primera».
Base: formato de la skill `ciclo` de gestion-ripiera. Se conecta con D10 de `docs/specs/devolucion-5-12-plan.md`
(«que los cálculos no tengan errores»).

## Tarea

Rehacer las cuentas de `src/nucleo.js` en varios lenguajes, compararlas con las de hoy sobre datos reales, mostrar el resultado en
un informe visual y decidir con números qué arquitectura queda (D10).

## Ambición

- **Sin techo.** Ninguna cifra que ve el dueño puede salir mal: ni `NaN`, ni signo cambiado, ni un total distinto de la suma de
  sus filas, ni un rango desordenado. Los topes parten el trabajo en PRs, nunca achican la meta.
- **Cada lenguaje tiene un papel**, para que la comparación diga algo y no sea un concurso:

| Lenguaje | Papel | Por qué | ¿Instala algo? |
|---|---|---|---|
| JS (`src/nucleo.js`) | La referencia de hoy | Es lo que ve el dueño | No |
| Python 3.12 (`decimal`, `fractions`, `sqlite3`) | **Oráculo de plata exacta**: mismas cuentas con decimales exactos, sin coma flotante | Ya está en la PC; sirve para saber cuál es la cifra «verdadera» | No |
| TypeScript estricto (JSDoc + `tsc --noEmit`) | Candidato barato: tipos sin cambiar el sitio | Cierra los errores de tipo sin paso de build | Sí: `typescript` (Apache-2.0) |
| Rust | Candidato fuerte: centavos `i64`, monedas `enum`, sin errores silenciosos | Obliga a cubrir cada caso | Sí: `rustup` |
| Rust → WASM | Solo si Rust gana: ¿entra en el sitio? | Mide peso y LCP | Sí: target `wasm32` |

- **Análisis de datos potente, sin instalar para empezar:** SQL con `sqlite3` de Python (viene con Python) sobre las salidas de
  cada lenguaje; estadística con `statistics` y `fractions`. Si hace falta más: DuckDB (MIT) y Polars (MIT), cada uno con su
  ficha. Nada de pandas salvo que haga falta.
- **Código abierto.** Solo licencias MIT, Apache-2.0 o BSD. Cada paquete lleva ficha `decision-del-dueno`, versión fija y
  archivo de bloqueo versionado (`Cargo.lock`, `package-lock.json`).
- **No se para hasta terminar.** Lo bloqueado se anota en «Pedidos abiertos» y se sigue por otro camino. Con Rust sin instalar,
  la comparación JS contra Python ya corre y ya mide.

## Datos reales

Todo se prueba con datos reales. Ninguna fuente se inventa:

1. **Estaciones:** `datos/estaciones-patagonia.json`, el extracto de OSM con 1646 estaciones (ya en la PC, fuera de git).
2. **Las tres escapadas del 5/12** (San Rafael, Villa Traful, Merlo): rutas de OSRM, alojamientos, precios y las cifras de control
   que dio la app con `rangoDeFilas`: San Rafael $2.510.646 y Villa Traful $3.038.391, sin imprevistos.
3. **D1 en vivo, solo lectura** (conector de Cloudflare): planes, viajes y lugares del código activo (`a70a0949…`), exportados con
   su fecha.
4. **Cotizaciones del día** que usa la app (dólar, peso chileno, real, peso uruguayo, IPC), guardadas con su fecha.
5. **Viajes pagados**, cuando el dueño los cargue (M10): `tests/fixtures/dorado.json` mide el error real (MAPE).

Reglas:

- Los datos reales viven en `privado/datos-reales/` (ignorado por git). Nunca van en tests, commits, capturas, PRs ni `docs/`.
- Al repo llegan solo números agregados: cantidad de casos, diferencias en centavos, tiempos.
- Los tests del repo usan datos inventados con la misma forma (fast-check y proptest). La comparación con datos reales corre en
  la PC y su salida se pega en la evidencia de la continuidad.
- **El informe visual también es privado:** `privado/informe-nucleo.html`. Al repo va solo una captura con cifras agregadas.
- En D1 no se escribe nada dentro de este plan.

## Arquitectura

**Hoy:** un solo `index.html` sin dependencias. Las cuentas puras están en `src/nucleo.js` (440 líneas) y `node tools/armar.js`
las copia a `index.html`. El Worker no hace cuentas de presupuesto. Tests: `node --test` más fast-check. La CSP ya permite
`'wasm-unsafe-eval'` (`worker/sitio.js:64`).

**Qué la aprieta:**
- La plata es `number` de JS (coma flotante).
- Los errores pasan sin aviso: `+v||0` vuelve 0 un dato malo.
- Las monedas son texto suelto (cadena de `?:` en `aARS`), nada obliga a cubrir cada caso.
- D10 pide cero errores de cálculo.

**Opciones:**

| # | Arquitectura | Qué cambia | Costo |
|---|---|---|---|
| 1 | Seguir en JS con propiedades (plan D10) | Solo tests | Bajo. Los errores de tipo siguen |
| 2 | JS con tipos (`// @ts-check`, JSDoc, `tsc --noEmit` en la CI) | Anotaciones, sin build | Bajo a medio. El sitio no cambia |
| 3 | **Oráculos en la CI:** Python exacto y/o Rust comparan en los tests, no se publican | `rust/nucleo`, `tools/oraculo.py`, comparador | Medio. Hay versiones que mantener |
| 4 | Rust a WebAssembly en el sitio | `index.html` carga `nucleo.wasm`; cambian `armar.js`, `sw.js`, la huella | Alto. Build, peso, riesgo de LCP |
| 5 | Cuentas en el Worker con Rust (`workers-rs`) | El cliente pide el presupuesto al Worker | Alto. Sin red no hay cuentas |

**Se decide por estas medidas, todas con datos reales:**

- **Diferencias entre lenguajes**, en centavos y por caso. Cada una se explica: error de JS, error del otro o redondeo aceptado
  (máximo 1 centavo por fila).
- **Errores reales encontrados**, cada uno con su test que falla en JS.
- **Peso agregado** (KB gzip, `tests/js/peso.test.js`) y **LCP** de Lighthouse frente al presupuesto (2253 ms,
  `docs/specs/lighthouse-ci.md`).
- **Tiempo de `costoViaje`** en los casos reales, por lenguaje.
- **Archivos y líneas que toca un cambio típico** (por ejemplo sumar una moneda), por lenguaje.
- **Puntaje de errores atrapados:** cuántos errores sembrados a propósito (mutaciones) atrapa cada opción. Una opción que no
  atrapa errores sembrados no sirve, aunque sea linda.

**Regla de decisión, escrita antes de medir:**

- Si cualquier otro lenguaje encuentra uno o más errores reales que las propiedades en JS no encontraron, se adopta por lo menos
  la opción 3 con casos inventados en la CI.
- Si ninguno encuentra errores reales, gana la opción 2 si atrapa más errores sembrados que la 1; si no, la 1. Rust queda como
  «probado y descartado», con sus números.
- La opción 4 solo si además: suma 60 KB gzip o menos; el LCP queda en presupuesto; no se rompen el modo local ni el service
  worker; el dueño da su OK; y va en un plan propio desde cero.
- La opción 5 se descarta de entrada si pierde el modo local (ya es la regla del dueño: la app anda sin red).

**Decisión:** se completa en el hito 6, en `docs/specs/decision-nucleo.md`, con la tabla de medidas.

## Bucle de trabajo (cada hito, hasta que el criterio dé verde)

1. **Generar:** casos reales + casos inventados (fast-check, proptest, Hypothesis si hay ficha).
2. **Correr** todos los lenguajes sobre los mismos casos.
3. **Comparar** con SQL sobre una tabla `resultados(caso, lenguaje, campo, centavos)` en `sqlite3`.
4. **Clasificar** cada diferencia: error de JS, error del otro, redondeo aceptado, o sin explicar.
5. **Fijar:** una sin explicar → test que falla primero → arreglo → vuelve al paso 2.
6. **Salir** cuando «sin explicar» da 0 en dos corridas seguidas con semillas distintas.

El motor es `/goal` por hito (ver la sección del final). Si dos vueltas seguidas no bajan el número de sin explicar, se aplica el
freno.

## Informe visual (diseño moderno, sin dependencias)

`node tools/informe-nucleo.mjs` genera `privado/informe-nucleo.html`: un solo archivo, SVG en línea, sin librerías, claro y oscuro,
legible en celular (390) y compu (1366). Contiene: tabla de diferencias por lenguaje, histograma de diferencias en centavos,
tiempos, peso y la decisión recomendada.

Skills a usar: `dataviz` (gráficos), `apple-design` e `impeccable` (diseño), `capturas` (celular y compu), `property-based-testing`
(propiedades), `tdd`, `spec-primero`, `cierre-con-evidencia`. Regla global: lo visible se muestra con capturas y espera el visto
bueno del dueño.

## Carriles

- **No se toca:** `index.html`, `worker/`, `sw.js`, `movil/` ni producción (D1 solo se lee).
- **Instalar** (Rust, `typescript`, DuckDB, Polars, crates) requiere ficha `decision-del-dueno` aprobada: versión fija, sin
  `curl | sh`, `--ignore-scripts` donde exista, leer la fuente, licencia y último cambio antes. El target `wasm32` solo si se
  llega al hito 6.
- **Fuente de verdad:** las cuentas siguen siendo las de `src/nucleo.js` hasta que haya decisión.
- **Una fase a la vez escribe `index.html`**; este plan no lo escribe.
- **Worktree propio** por sesión (hay otras sesiones vivas en la misma carpeta).

| Tope | Máximo |
|---|---|
| Archivos de código por PR | 8 |
| Líneas de código por PR | 300 |
| Intentos por hito | 3 |
| Rondas de revisión | 3 |

## Criterio de término

- Las cuentas de hoy siguen iguales — `node --test "tests/js/*.test.js"` → `fail 0`, `pass` no menor que el último anotado
- El núcleo armado sigue igual — `node tools/armar.js --check` → código 0
- La app funciona a la primera: el comparador corre completo con un solo comando — `node tools/comparar-nucleo.mjs privado/datos-reales` → termina con código 0 y escribe `privado/informe-nucleo.html`
- JS y Python exacto coinciden con datos reales — mismo comando → `diferencias sin explicar: 0` (sin Rust instalado)
- Rust compila y pasa — `cargo test --manifest-path rust/nucleo/Cargo.toml` → `test result: ok`
- JS y Rust coinciden con datos reales — mismo comando con `--rust` → `diferencias sin explicar: 0`, con todos los casos reales (3 escapadas y todos los planes de D1)
- Las cifras de control salen iguales en todos los lenguajes — San Rafael 2.510.646 y Villa Traful 3.038.391
- Las propiedades valen en cada lenguaje — `node --test tests/js/nucleo-propiedades.test.js` y `cargo test` (proptest) → `ok`: total = suma de filas; mínimo ≤ probable ≤ máximo; sin `NaN` ni negativos
- Errores sembrados atrapados — `node tools/mutar-nucleo.mjs` → tabla con el puntaje por opción
- Tipos limpios, si la opción 2 sigue viva — `npx tsc --noEmit` → código 0
- La decisión queda escrita sin celdas vacías — `node -e "process.exit(/\| *\|/.test(require('fs').readFileSync('docs/specs/decision-nucleo.md','utf8'))?1:0)"` → código 0
- El informe se ve bien en celular y compu — skill `capturas` → sin errores de consola y visto bueno del dueño
- El dueño aprobó la decisión — `node tools/pedidos.js` → la línea de este plan dice «APROBADO por el dueño»
- La CI de `main` está en verde — `gh run list --branch main --limit 2` → «Tests» en success

## Hitos

### 0. Esqueleto andando (sin instalar nada) — HECHO 9/12 (comando sin `--solo-js-py`: siempre corre JS y Python)
`tools/comparar-nucleo.mjs` y `tools/oraculo.py` (Python exacto con `decimal`). Un caso real (San Rafael) de punta a punta:
JS, Python, tabla `sqlite3` e informe HTML vacío pero con su diseño. Es la «primera prueba funcional».
- Comprueba: `node tools/comparar-nucleo.mjs privado/datos-reales --solo-js-py` → San Rafael 2.510.646 en los dos

### 1. Datos reales a la PC y fichas — HECHO 9/12 (datos y cifras de control); ficha de Rust en `docs/specs/ficha-rust.md`, la de `typescript` falta
Fichas `decision-del-dueno` de Rust y de `typescript`. Exportar D1 (solo lectura) y reconstruir las 3 escapadas en
`privado/datos-reales/`.
- Comprueba: mismo comando → San Rafael 2.510.646 y Villa Traful 3.038.391 en JS y Python

### 2. Las cuentas en Python exacto y propiedades
`oraculo.py` con todas las funciones (`aARS`, `aMoneda`, `precioNoche`, `litrosViaje`, `costoViaje`, `rangoDeFilas`, `veredictoDe`,
`topeDe`, `ipcFactor`) y `tests/js/nucleo-propiedades.test.js`.
- Comprueba: `node tools/comparar-nucleo.mjs privado/datos-reales` → `diferencias sin explicar: 0`

### 3. Errores sembrados — HECHO 9/12 (20 sembrados; 16 atrapados, 4 huecos cerrados con `tests/js/sembrados.test.js`)
`tools/mutar-nucleo.mjs` cambia a propósito una cosa en `nucleo.js` (un signo, un `||0`, una moneda) y cuenta cuántas atrapan los
tests de hoy. Da la línea de base de la opción 1.
- Comprueba: `node tools/mutar-nucleo.mjs` → tabla con el puntaje

### 4. Rust — HECHO 9/12 (sin crates; ver `docs/specs/ficha-crates-rust.md`)
`rust/nucleo`: las mismas funciones, plata en `i64` de centavos, monedas como `enum`, un binario JSON→JSON. Entra al comparador.
- Comprueba: `cargo test --manifest-path rust/nucleo/Cargo.toml` → `test result: ok`, y comparador `--rust` → `sin explicar: 0`

### 5. Ruta y estaciones — HECHO 9/12 en JS y Python (Rust, cuando haya ficha)
`hav`, `estacionesCerca`, `huecosSinEstacion` con las 1646 estaciones y las rutas de OSRM, en JS, Python y Rust.
- Comprueba: `node tools/comparar-nucleo.mjs privado/datos-reales --ruta` → mismas estaciones por tramo en todos

### 6. Medir y decidir — HECHO 9/12 (ver `docs/specs/decision-nucleo.md`; WASM y `tsc` no medidos, piden ficha)
Página aparte con WASM (fuera de `index.html`) para peso y LCP; `tsc --noEmit` para la opción 2; después
`docs/specs/decision-nucleo.md` con la tabla y capturas del informe, y mostrárselo al dueño.
- Comprueba: `npx lhci autorun` sobre la página de prueba → LCP y KB anotados; visto bueno del dueño

## Frenos

- Tercer intento fallido, el mismo error dos veces o 3 rondas sin avance: «BLOQUEADO» con la pregunta «¿es el diseño?» en
  «Pedidos abiertos» y volver a Arquitectura.
- Una diferencia sin explicar en 2 intentos: queda como test pendiente con un caso inventado de la misma forma, y se sigue.
- Plata, normativa o algo irreversible (instalar, publicar WASM, escribir en D1): OK del dueño.
- Uso de la cuenta: 70 % del límite de 5 horas, modo orquestador; 85 %, traspaso (regla global).

## `/goal` para la sesión que lo ejecute

```text
/goal El plan docs/specs/plan-nucleo-rust.md llega a termino cuando, en este mismo turno y con la salida real de cada comando pegada en el chat (sin resumirla), se cumple TODO esto sobre origin/main: 1) `node --test "tests/js/*.test.js"` da fail 0; 2) `node tools/armar.js --check` sale con 0; 3) `node tools/comparar-nucleo.mjs privado/datos-reales` sale con 0, muestra "diferencias sin explicar: 0" y las cifras de control 2.510.646 y 3.038.391 en todos los lenguajes; 4) `cargo test --manifest-path rust/nucleo/Cargo.toml` da "test result: ok" (solo si el dueño aprobo instalar Rust; si no, dejarlo anotado como bloqueado); 5) docs/specs/decision-nucleo.md existe con la tabla de medidas completa; 6) `gh run list --branch main --limit 2` muestra Tests en success. Restricciones: no tocar index.html, worker/, sw.js ni movil/; datos reales solo en privado/; instalar solo con ficha aprobada; maximo 3 intentos por hito; o frena a los 40 turnos.
```

## Vuelta atrás

- Todo lo que se agrega es aparte (`rust/`, `tools/comparar-nucleo.mjs`, `tools/oraculo.py`, `tools/mutar-nucleo.mjs`,
  `tools/informe-nucleo.mjs` y los tests nuevos): cada PR se deshace con `git revert <sha>`.
- `privado/datos-reales/` y `privado/informe-nucleo.html` van a la Papelera.
- La app en vivo no cambia.

## Dudas

ninguna. Lo único que espera al dueño son las fichas de instalación (Rust, `typescript`; DuckDB y Polars solo si hacen falta).
