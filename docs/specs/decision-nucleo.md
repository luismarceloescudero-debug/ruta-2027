# Decisión del núcleo de cuentas (hito 6)

Fecha: 9/12/2026. Plan: `docs/specs/plan-nucleo-rust.md` (v2). Datos reales: solo números agregados (los datos están en `privado/`, fuera de git).

## Decisión

**El núcleo sigue en JavaScript (`src/nucleo.js`), con oráculos que lo vigilan (opción 3). Rust no va al sitio.**

1. **Opción 3 adoptada, y ya está puesta.** La regla del plan dice que si otro lenguaje encuentra un error real que las propiedades
   en JS no encontraron, se adopta al menos la opción 3 con casos inventados en la CI. Pasó: el oráculo de Python exacto encontró
   **PN-NOCHES** (`precioNoche` tomaba «$X (2 personas, N noches)» como precio de una noche; ya arreglado). Hoy la CI corre
   `tests/js/comparar-nucleo.test.js`: JS contra Python con casos inventados, 0 sin explicar.
2. **Rust queda como segundo oráculo local, «probado» y no usado en el sitio.** No encontró ningún error nuevo de JS: dio igual
   que el oráculo exacto en todos los casos de plata que corre. No entra a la CI porque instalar Rust ahí es otra herramienta de
   terceros y pide su ficha; hoy se corre a mano: `cargo test --manifest-path rust/nucleo/Cargo.toml` y
   `node tools/comparar-nucleo.mjs <carpeta> --rust`.
3. **Opción 4 (Rust a WebAssembly en el sitio): descartada por ahora.** Nada la justifica (ningún error que Rust encuentre y JS
   no) y tiene costo real: build, `sw.js`, huella del Worker, riesgo de LCP. Además **no se midió**: el target `wasm32` no está
   instalado y pide ficha. Si algún día se retoma va en un plan propio desde cero y con el OK del dueño.
4. **Opción 5 (cuentas en el Worker): descartada** por la regla del dueño de que la app ande sin red.
5. **Opción 2 (JS con tipos, `tsc --noEmit`): no medida.** `typescript` no tiene ficha aprobada y no se instaló, así que no hay puntaje
   de errores atrapados que comparar con la opción 1. Por la regla del plan, sin esa medida no gana.

## Tabla de medidas

| Medida | Opción 1: JS + propiedades | Opción 3: + oráculos (Python, Rust) | Opción 4: Rust a WASM | Opción 2: JS con tipos |
|---|---|---|---|---|
| Diferencias contra la cuenta exacta | 0 sin explicar en 10.640 casos (237 reales); 1 error real hallado y arreglado (PN-NOCHES) | Python: igual. Rust: igual en los 10.232 casos de plata que corre | No medido | No medido |
| Cifras de control (3 escapadas) | $2.510.646 / $3.038.391 / $2.045.832 | Iguales en JS, Python y Rust | No medido | No medido |
| Errores sembrados atrapados | JS: **20 de 20** (16 de entrada + 4 tests nuevos) con `tools/mutar-nucleo.mjs` | Rust: 11 mutaciones manuales, **9 atrapadas** (5 por `cargo test`, 7 por el comparador); las 2 que sobreviven son equivalentes (no cambian ningún resultado: dividir por 1 noche y el borde del IPC, que da factor 1 igual) | No medido | No medido |
| Tiempo de `costoViaje` (8 casos reales de D1) | JS: **1,18 µs** por cuenta | Rust: **0,88 µs** (solo la cuenta); 27 µs pasando por el protocolo de texto | No medido | — |
| Peso en el sitio | Núcleo dentro de `index.html`: **40.364 bytes** (16.399 gzip) de 297.799 (101.840 gzip). Presupuesto de `tests/js/peso.test.js`: 327.185 | Sin cambio (los oráculos no se publican) | No medido (pide `wasm32`) | Sin cambio |
| LCP / CLS | Presupuesto de la CI, mediana de 5: LCP 2253 ms, CLS 0,075 (`docs/specs/lighthouse-ci.md`); la CI de `main` pasa | Sin cambio | No medido | Sin cambio |
| Qué toca sumar una moneda | `src/nucleo.js`: 6 sitios (`PRM_DEF`, `aARS`, `aMoneda`, detección en `precioNoche`, regex de `leerMonto`, lista de `cotizacionValida`); nada obliga a tocarlos todos | Rust: 6 sitios en 2 archivos (enum, `parse`, campo de `Prm`, `tasa`, `moneda_de`, regex); el compilador obliga a `tasa` y a cada `match` | — | — |

Cómo se midió: errores sembrados de JS y diferencias con `tools/comparar-nucleo.mjs`; tiempo de JS con 20.000 repeticiones de los 8
casos reales y el de Rust con `cargo test --release -- --ignored --nocapture medir_costo`; peso con `gzip -9` sobre la región
`NUCLEO` de `index.html`; LCP y CLS de la CI (no se corrió Lighthouse a mano en esta sesión). Las mutaciones de Rust no son las
mismas 20 de JS, así que 9 de 9 (sin contar las equivalentes) y 20 de 20 no se pueden comparar como puntajes.

## Lo que no se midió

- Rust a WebAssembly (peso y LCP): bloqueado por ficha del target `wasm32`.
- JS con tipos (`tsc`): bloqueado por ficha de `typescript`.
- LCP corrido a mano: se usa el número de la CI.
- Una moneda nueva de punta a punta: se contaron los sitios, no se hizo el cambio.

## Hallazgo que sigue abierto (cero errores de cálculo)

Rust trata un dato malo como error (`ERR`: moneda o transporte desconocido, número roto). **JS todavía lo vuelve pesos o 0 en
silencio**: `aARS` toma cualquier moneda desconocida como pesos y `aMoneda` convierte un valor malo en 0 con `+v` y un «o 0». No es un error de hoy (los datos reales
no lo disparan), pero es la parte del plan que dice «ninguna cifra puede salir mal». **Siguiente paso recomendado**, en su propio
PR: un test que falle con moneda desconocida y que `aARS`/`aMoneda` lo avisen (por ejemplo devolviendo `NaN` o `null` explícito y
mostrando «dato sin moneda» en la pantalla), y `node tools/armar.js`. Toca `index.html`, por eso espera el visto bueno del dueño.
