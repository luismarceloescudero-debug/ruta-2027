//! Lee casos por la entrada estandar (ver `protocolo.rs`) y escribe un resultado por linea.
use std::io::{BufRead, Write};
fn main() {
    let (stdin, mut out) = (std::io::stdin(), std::io::BufWriter::new(std::io::stdout().lock()));
    for l in stdin.lock().lines().map_while(Result::ok).filter(|l| !l.is_empty()) {
        let _ = writeln!(out, "{}", nucleo::protocolo::linea(&l));
    }
}
