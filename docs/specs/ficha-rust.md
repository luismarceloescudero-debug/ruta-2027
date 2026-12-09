# Ficha `decision-del-dueno`: instalar Rust para probar el núcleo (hito 4)

Estado: **BLOQUEADO por ficha. No se instaló nada.** Espera el OK del dueño.
Fecha: 2026-12-09. Plan: `docs/specs/plan-nucleo-rust.md` (v2), hito 4.

1. **Para qué.** Reescribir las cuentas de `src/nucleo.js` con la plata en `i64` de centavos y las monedas como `enum`, y
   compararlas con JS y con `tools/oraculo.py` sobre los datos reales. Sirve para saber si un lenguaje que obliga a cubrir cada
   caso encuentra errores que las propiedades en JS no encuentran (regla de decisión del plan). **Por qué no alcanza algo propio:**
   Python exacto ya hace de oráculo, pero no prueba el diseño con tipos que fuerzan cubrir cada moneda y cada caso.
2. **Costo máximo.** Plata: US$ 0 (Rust es Apache-2.0 o MIT). Tokens fijos por sesión: 0 (no es skill ni MCP). Espacio: unos
   500 MB para el compilador; en Windows hace falta además un enlazador: «Build Tools de Visual Studio» (varios GB, licencia de
   Microsoft) o el objetivo `x86_64-pc-windows-gnu`. **Esa es la parte pesada: se decide al aprobar.**
3. **Prueba de 1 día.** En `rust/nucleo/` (carpeta nueva, fuera de `index.html`, `worker/`, `sw.js` y `movil/`):
   `cargo test --manifest-path rust/nucleo/Cargo.toml` da `test result: ok`, y el comparador con `--rust` da
   `diferencias sin explicar: 0` sobre los casos reales. Se aprueba si pasa y no toca producción.
4. **Criterio de salida.** Si el hito 6 descarta Rust («probado y descartado», con sus números), se desinstala. Sin uso en 30
   días, también. Lo vigila la sesión que cierre el hito 6.
5. **Cómo se instala (sin `curl | sh`) y cómo se deshace.**
   - Bajar `rustup-init.exe` desde `https://rustup.rs` (fuente: proyecto Rust, licencia Apache-2.0/MIT), comprobar su
     checksum SHA-256 contra el publicado, y correrlo con `--profile minimal --default-toolchain <versión estable fijada>`.
   - Fijar la versión en `rust/nucleo/rust-toolchain.toml`; `Cargo.lock` versionado; sin crates salvo `proptest` (MIT/Apache-2.0)
     para las propiedades, cada uno con su versión fija y revisión de fuente.
   - Deshacer: `rustup self uninstall` (borra `~/.cargo` y `~/.rustup`) y mover `rust/` a la Papelera. No hay otro respaldo
     porque no se modifica nada existente.

**Antes de instalar, verificar (no se hizo en esta sesión):** la versión estable vigente, el checksum publicado, la fecha del
último release y que los crates elegidos no tengan avisos de seguridad.

**Lo que se hace mientras tanto (no instala nada):** el hito 5 en JS y Python (hecho el 9/12) y el hito 3, errores sembrados.
