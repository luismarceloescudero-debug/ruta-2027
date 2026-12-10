//! Nucleo de plata de Ruta 2027 en Rust (hito 4 del plan). Referencia: `src/nucleo.js` y `tools/oraculo.py`.
pub mod dinero;
pub mod frac;
#[cfg(test)]
mod pruebas;
pub use frac::{Error, Frac, R};
