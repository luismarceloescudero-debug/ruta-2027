// Puente del comparador con el crate rust/nucleo: lo compila, le habla por lineas (ver rust/nucleo/src/protocolo.rs) y devuelve los resultados.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const esc = s => String(s).replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n");
const num = x => x === null || x === undefined ? "-" : String(x);
const par = r => Object.entries(r).filter(([, v]) => typeof v === "number").map(([k, v]) => esc(k + "=" + v));
/** Una linea de entrada para un caso, o null si Rust no tiene esa cuenta (estaciones y huecos). */
export function lineaRust(c) {
  const a = c.args, id = String(c.id);
  if (c.fn === "precioNoche") return [id, c.fn, esc(a[0].tipo), esc(String(a[0].precio || "")), esc(String(a[0].region || "")), String(a[2]), ...par(a[1])].join("\t");
  if (c.fn === "aMoneda") return [id, c.fn, num(a[0]), esc(a[1] || ""), esc(a[2]), ...par(a[3])].join("\t");
  if (c.fn === "costoViaje") {
    const [p, d, r] = a, pj = d.peajes && +d.peajes.valor > 0 ? d.peajes.valor : null;
    return [id, c.fn, esc(p.transporte), String(p.pers), String(p.noches), typeof d.km === "number" ? String(d.km) : "-", esc(d.pais), d.cruza ? "1" : "0", String(d.nochesDest), String(d.nochesPaso), num(d.precioNoche), num(d.acts), num(pj), ...par(r)].join("\t");
  }
  if (c.fn === "rangoDeFilas") return [id, c.fn, String(a[0].length), ...a[0].flatMap(f => [esc(f.rubro), esc(f.origen), esc(f.sem), String(f.centavos)])].join("\t");
  return null;
}
function leer(fn, v) {
  if (fn === "precioNoche") return v === "null" ? null : +v;
  if (fn === "aMoneda") return +v;
  if (fn === "costoViaje") { const [t, f] = v.split(";"); return { total: +t, filas: f ? f.split(",").map(Number) : [] }; }
  const [min, prob, max] = v.split(",").map(Number); return { min, prob, max };
}
function cargo(raiz) {
  const bin = path.join(os.homedir(), ".cargo", "bin"), env = { ...process.env, PATH: [bin, path.join(os.homedir(), ".winlibs", "mingw64", "bin"), process.env.PATH].join(path.delimiter) };
  const b = spawnSync("cargo", ["build", "--release", "--quiet", "--manifest-path", path.join(raiz, "rust", "nucleo", "Cargo.toml")], { encoding: "utf8", env });
  if (b.error || b.status !== 0) { console.error("--rust: no se pudo compilar rust/nucleo (¿esta instalado Rust?)\n" + (b.stderr || b.error)); process.exit(2); }
  return path.join(raiz, "rust", "nucleo", "target", "release", "nucleo" + (process.platform === "win32" ? ".exe" : ""));
}
/** Corre los casos en Rust. `rs[i]` queda undefined si Rust no tiene la cuenta, y `{err}` si Rust devolvio ERR. `ms` es el tiempo de la corrida entera. */
export function correrRust(casos, raiz) {
  const exe = cargo(raiz), lineas = casos.map(lineaRust), t0 = performance.now();
  const p = spawnSync(exe, { input: lineas.filter(Boolean).join("\n") + "\n", encoding: "utf8", maxBuffer: 1 << 28 });
  const ms = performance.now() - t0;
  if (p.status !== 0) { console.error(p.stderr || p.error); process.exit(2); }
  const sal = new Map(p.stdout.split("\n").filter(Boolean).map(l => { const [id, est, ...v] = l.split("\t"); return [id, [est, v.join("\t")]]; }));
  const rs = casos.map((c, i) => { if (lineas[i] === null) return undefined; const r = sal.get(String(c.id)); if (!r) return { err: "sin respuesta" }; return r[0] === "OK" ? leer(c.fn, r[1]) : { err: r[1] }; });
  return { rs, ms, exe };
}
/** Tiempo de `costoViaje` en los casos reales: microsegundos por cuenta, JS contra Rust (Rust incluye leer la linea y escribir la respuesta; se le resta el arranque del proceso). */
export function medirCosto(casos, raiz, N, K = 20000) {
  const reales = casos.filter(c => c.fn === "costoViaje" && c.origen === "real");
  if (!reales.length) return null;
  const args = reales.map(c => JSON.parse(JSON.stringify(c.args))), t0 = performance.now();
  for (let k = 0; k < K; k++) for (const a of args) N.costoViaje(...a);
  const us = ms => ms * 1000 / (K * reales.length), js = us(performance.now() - t0);
  const lineas = reales.map(lineaRust), exe = cargo(raiz);
  const tiempo = n => { const t = performance.now(); spawnSync(exe, { input: Array(n).fill(lineas).flat().join("\n") + "\n", encoding: "utf8", maxBuffer: 1 << 29 }); return performance.now() - t; };
  const t1 = tiempo(1), tk = tiempo(K), rust = (tk - t1) * 1000 / ((K - 1) * reales.length);
  return { casos: reales.length, reps: K, js, rust };
}
