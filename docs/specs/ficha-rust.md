# Ficha `decision-del-dueno`: instalar Rust para probar el núcleo (hito 4)

Estado: **APROBADO por el dueño e INSTALADO el 9/12/2026 (PC, «Instalar Rust»).**
- **Rust 1.100.1** (`1.100.1-x86_64-pc-windows-gnu`, perfil minimal, publicado el 25/11/2026) con `rustup-init.exe` de `static.rust-lang.org`; SHA-256 `f6289656…9103` igual al publicado. Sin `curl | sh`, sin tocar el PATH del usuario.
- **Enlazador (la parte pesada, decidida al aprobar):** camino liviano GNU, sin Build Tools de Microsoft. **MinGW portátil WinLibs** (GCC 16.2.0, release `16.2.0posix-23.1.3-14.0.0-ucrt-r3`, GPL/MinGW-w64, 276 MB) extraído en `C:\Users\Usuario\.winlibs`; SHA-256 `3c693050…b6a1` igual al publicado. Se bajó a una carpeta de trabajo fuera del repo.
- **Para usarlo en una terminal:** `$env:PATH = "C:\Users\Usuario\.cargo\bin;C:\Users\Usuario\.winlibs\mingw64\bin;$env:PATH"` y despues `cargo ...`.
- **Verificado:** `rustc --version` y `cargo --version` dan 1.100.1; se compilo y ejecuto un programa de prueba con `i64`. **No verificado todavia:** `cargo test` del crate `rust/nucleo` (aun no existe) y crates (`proptest` pide su ficha).
- **Deshacer:** `rustup self uninstall` y mover `C:\Users\Usuario\.winlibs` a la Papelera.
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
