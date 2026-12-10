# Fichas `decision-del-dueno`: crates de Rust para el núcleo (hito 4)

Estado: **ESCRITAS el 9/12/2026, SIN INSTALAR. Esperan la decisión del dueño.** Hoy `rust/nucleo` no usa ningún crate:
las propiedades corren con un generador pseudoaleatorio propio de semilla fija y la entrada y salida usan un protocolo de
líneas (`rust/nucleo/src/protocolo.rs`). Un crate es código de terceros: entra solo con ficha aprobada, versión fija y
`Cargo.lock` versionado. Plan: `docs/specs/plan-nucleo-rust.md` (v2). Rust: `docs/specs/ficha-rust.md`.

**Antes de instalar cualquiera, verificar (no se hizo): versión vigente, fecha del último release, licencia en `crates.io` y
avisos de seguridad (`cargo audit` no está instalado: sería otra ficha).**

## 1. `proptest` (recomendado: sí, cuando el dueño quiera)

1. **Para qué.** Pruebas de propiedades con *shrinking*: cuando una propiedad falla, reduce el caso a uno mínimo. Hoy tenemos
   `propiedades_con_semilla_fija` (2.000 casos con un generador de 6 líneas): encuentra el fallo pero no lo achica, y genera
   solo lo que escribimos a mano. Con `proptest` se generan textos de precio, listas de filas y viajes con estrategias
   declaradas, y el caso mínimo queda guardado en un archivo de regresiones del repo.
2. **Costo máximo.** Plata: US$ 0. Tokens fijos por sesión: 0. Espacio: unas decenas de MB de fuentes en `~/.cargo` y más
   tiempo de compilación (arrastra unas 20 dependencias, solo en `[dev-dependencies]`: **no entran al binario ni a un
   futuro WASM**).
3. **Prueba de 1 día.** Reescribir las 3 propiedades de `pruebas.rs` con `proptest` y sembrar un error a propósito en
   `incert()`: tiene que fallar y mostrar el caso mínimo. Se aprueba si pasa, `cargo test` sigue en verde y no cambia nada
   fuera de `rust/nucleo/`.
4. **Criterio de salida.** Si en 30 días no encontró nada que el generador propio no encuentre, o si el hito 6 descarta Rust,
   se quita de `Cargo.toml` y `Cargo.lock`.
5. **Cómo se instala y se deshace.** Agregarlo en `[dev-dependencies]` con versión exacta (`=x.y.z`), `cargo fetch` y
   commitear `Cargo.lock`; revisar la lista de dependencias que arrastra. Deshacer: borrar la línea y `Cargo.lock`
   regenerado; `~/.cargo/registry` se limpia con `cargo clean` y borrando esa carpeta.

## 2. `serde_json` (recomendado: no por ahora)

1. **Para qué.** Hablar JSON con el comparador en vez del protocolo de líneas. **Hoy no hace falta:** el protocolo de líneas
   ya pasa los 10.640 casos con 0 diferencias, no depende de nadie y se lee a simple vista. Valdría la pena solo si el hito 6
   elige Rust para el sitio (WASM) o el Worker, donde la app ya habla JSON.
2. **Costo máximo.** Plata: US$ 0. Tokens fijos: 0. Arrastra `serde`, `itoa`, `ryu` y `memchr`. Un riesgo propio de este
   proyecto: parsear números JSON a `f64` rompería la plata exacta; habría que activar `arbitrary_precision` o leer los
   montos como texto, y eso se prueba antes de confiar.
3. **Prueba de 1 día.** Mismo comparador, mismos casos, con JSON de entrada y salida; tiene que dar `diferencias sin
   explicar: 0` y los mismos centavos que hoy.
4. **Criterio de salida.** Si el protocolo de líneas sigue alcanzando, no se instala.
5. **Cómo se deshace.** Quitar la dependencia y el módulo que la usa; `Cargo.lock` vuelve a su versión anterior en git.
