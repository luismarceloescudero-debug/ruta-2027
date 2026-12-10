// El puente del comparador con rust/nucleo: las lineas que le manda al binario. No necesita Rust instalado (la CI no lo tiene).
// La corrida completa con --rust es opcional: RUTA_RUST=1 node --test tests/js/nucleo-rust.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const raiz = path.join(__dirname, "..", "..");
const R = { usd: 1570, nafta: 2150, nombre: "no es numero" };

test("lineaRust: formato de cada cuenta y escape de tabuladores", async () => {
  const { lineaRust } = await import("../../tools/nucleo-rust.mjs");
  assert.equal(lineaRust({ id: 3, fn: "precioNoche", args: [{ tipo: "alojamiento", precio: "$1\t2\n3", region: null }, R, 2] }), "3\tprecioNoche\talojamiento\t$1\\t2\\n3\t\t2\tusd=1570\tnafta=2150");
  const barra = lineaRust({ id: 8, fn: "precioNoche", args: [{ tipo: "alojamiento", precio: "a\\b", region: "" }, R, 1] }).split("\t")[3];
  assert.equal(barra, "a\\\\b"); // la barra se duplica
  assert.equal(lineaRust({ id: 4, fn: "aMoneda", args: [10, undefined, "USD", R] }), "4\taMoneda\t10\t\tUSD\tusd=1570\tnafta=2150");
  assert.equal(lineaRust({ id: 5, fn: "costoViaje", args: [{ transporte: "auto", pers: 2, noches: 2 }, { km: null, pais: "Chile", cruza: true, nochesDest: 2, nochesPaso: 0, precioNoche: 100000, acts: null, peajes: { valor: 0 } }, R] }),
    "5\tcostoViaje\tauto\t2\t2\t-\tChile\t1\t2\t0\t100000\t-\t-\tusd=1570\tnafta=2150");
  assert.equal(lineaRust({ id: 6, fn: "rangoDeFilas", args: [[{ rubro: "nafta", origen: "oficial", sem: "verde", centavos: 100 }]] }), "6\trangoDeFilas\t1\tnafta\toficial\tverde\t100");
  assert.equal(lineaRust({ id: 7, fn: "estacionesCerca", args: [] }), null); // el crate no tiene esa cuenta
});

test("comparar-nucleo.mjs --rust da 0 sin explicar (solo con RUTA_RUST=1 y Rust instalado)", { skip: !process.env.RUTA_RUST }, () => {
  const salida = fs.mkdtempSync(path.join(os.tmpdir(), "cmp-rs-"));
  const r = spawnSync(process.execPath, [path.join(raiz, "tools", "comparar-nucleo.mjs"), path.join(salida, "no-hay-datos"), "--casos", "400", "--salida", salida, "--rust"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /diferencias sin explicar: 0/);
  assert.match(r.stdout, /Rust/);
});
