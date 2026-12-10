// Compara las cuentas de src/nucleo.js (JS) con el oraculo exacto tools/oraculo.py (Python) sobre casos reales y generados.
//   node tools/comparar-nucleo.mjs <carpeta-datos-reales> [--casos 10000] [--semilla 1] [--salida <carpeta>] [--rust]
// Con --rust compila rust/nucleo (cargo build --release) y suma una tercera columna; sin --rust no hace falta Rust.
// Sale con 0 solo si "diferencias sin explicar: 0". Escribe resultados.sqlite e informe-nucleo.html en --salida (por defecto, la carpeta de arriba de los datos).
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { informe } from "./informe-nucleo.mjs";
import { correrRust, medirCosto } from "./nucleo-rust.mjs";
const require = createRequire(import.meta.url);
const fc = require("fast-check");
const N = require("../src/nucleo.js");
const aqui = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const dir = path.resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "privado/datos-reales");
const usaRust = process.argv.includes("--rust");
const total = +arg("--casos", 10000), semilla = +arg("--semilla", 1), salida = path.resolve(arg("--salida", path.dirname(dir)));

// ---- casos ----
const casos = []; const add = (origen, fn, args, nota = "") => casos.push({ id: casos.length, origen, fn, args, nota });
const R = { ...N.PRM_DEF };
const rows = fs.existsSync(path.join(dir, "precios-ig.json")) ? JSON.parse(fs.readFileSync(path.join(dir, "precios-ig.json"), "utf8")) : [];
for (const [, tipo, precio, region] of rows) for (const pers of [1, 2, 4]) add("real", "precioNoche", [{ tipo, precio, region: region || "Cuyo" }, R, pers], precio);
// Cifras de control: las lineas de gasto reales de las escapadas del 5/12 con lo que mostro la app (rango_app, en centavos).
const escapadas = fs.existsSync(path.join(dir, "escapadas.json")) ? JSON.parse(fs.readFileSync(path.join(dir, "escapadas.json"), "utf8")) : [];
const controles = new Map();
for (const e of escapadas) { add("control", "rangoDeFilas", [e.filas], e.id); controles.set(casos.length - 1, e); }
// D1 en solo lectura (cuenta activa): todos los lugares con precio y los 2 viajes guardados, armados como costoViaje de la app.
const leer = f => fs.existsSync(path.join(dir, f)) ? JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) : [];
for (const l of leer("d1-lugares.json")) for (const pers of [2, 4]) add("real", "precioNoche", [{ tipo: l.tipo, precio: l.precio, region: l.region }, R, pers], l.precio);
for (const v of leer("d1-viajes.json")) {
  const noches = Math.round((Date.parse(v.hasta) - Date.parse(v.desde)) / 864e5);
  const aloj = v.lugares.map(l => ({ ...l, tipo: l.tipo })).find(l => l.tipo === "alojamiento" && l.precio);
  for (const [transporte, pers] of [["auto", 2], ["auto", 4], ["micro", 2], ["avion", 2]]) {
    const pn = aloj ? N.precioNoche(aloj, R, pers) : null;
    add("real", "costoViaje", [{ transporte, pers, noches }, { km: v.km, pais: "Argentina", cruza: false, nochesDest: noches, nochesPaso: 0, precioNoche: pn, acts: null }, R], v.id + " " + transporte + " " + pers);
  }
}
// Hito 5: rutas de OSRM y las 1646 estaciones reales (cercanas a cada ruta y huecos de mas de 120 km), mas 200 casos inventados.
const estaciones = (leer("estaciones-patagonia.json").e) || [];
const geomsReales = leer("rutas-osrm.json");
for (const r of geomsReales) { add("real", "estacionesCerca", [r.geom, estaciones, 2], r.id); add("real", "huecosSinEstacion", [r.geom, N.estacionesCerca(r.geom, estaciones, 2), 120], r.id); }
const pto = fc.tuple(fc.integer({ min: -4200, max: -3250 }).map(x => x / 100), fc.integer({ min: -7260, max: -6650 }).map(x => x / 100));
fc.sample(fc.tuple(fc.array(pto, { minLength: 2, maxLength: 30 }), fc.array(pto, { maxLength: 60 })), { numRuns: 200, seed: semilla + 50 }).forEach(([g, e]) => {
  const es = e.map(([a, b], i) => [a, b, "E" + i]); add("generado", "estacionesCerca", [g, es, 2]); add("generado", "huecosSinEstacion", [g, N.estacionesCerca(g, es, 2), 60]);
});
const dinero = fc.tuple(fc.integer({ min: 8000, max: 900000 }), fc.boolean()).map(([n, pt]) => pt ? n.toLocaleString("es-AR") : String(n));
const texto = fc.tuple(dinero, fc.integer({ min: 1, max: 9 }), fc.integer({ min: 2, max: 14 }), fc.integer({ min: 1, max: 8 }), fc.nat(9)).map(([m, k, noches, p, t]) =>
  [`$${m}`, `USD ${k * 20}`, `$${m} por persona`, `$${m} cabaña para ${k}`, `$${m} (${p} personas, ${noches} noches)`, `${noches} noches a $${m}`, `CLP ${m} la noche`, `$${m} por semana`, `desde $${m}`, `${m} x noche, ${noches} noches mínimo`][t]);
const rng = fc.constantFrom("Cuyo", "Chile", "Brasil", "Patagonia", "Otro país");
const mon = fc.constantFrom("ARS", "USD", "CLP", "BRL", "UYU");
const prm = fc.record({ nafta: fc.integer({ min: 1500, max: 3000 }), consumoRuta: fc.integer({ min: 4, max: 14 }), consumoCiudad: fc.integer({ min: 6, max: 18 }) }).map(o => ({ ...R, ...o }));
const gen = {
  precioNoche: fc.tuple(texto, rng, fc.integer({ min: 1, max: 8 })).map(([precio, region, pers]) => [{ tipo: "alojamiento", precio, region }, R, pers]),
  aMoneda: fc.tuple(fc.integer({ min: 0, max: 5e7 }).map(c => c / 100), mon, mon).map(([v, de, a]) => [v, de, a, R]),
  costoViaje: fc.tuple(fc.record({ transporte: fc.constantFrom("auto", "micro", "avion"), pers: fc.integer({ min: 1, max: 8 }), noches: fc.integer({ min: 0, max: 20 }) }),
    fc.record({ km: fc.option(fc.integer({ min: 0, max: 400000 }).map(x => x / 100), { nil: null }), pais: fc.constantFrom("Argentina", "Chile", "Brasil"), cruza: fc.boolean(), nochesDest: fc.integer({ min: 0, max: 20 }), nochesPaso: fc.integer({ min: 0, max: 3 }),
      precioNoche: fc.option(fc.integer({ min: 8000, max: 3e6 }), { nil: null }), acts: fc.option(fc.integer({ min: 0, max: 5e5 }), { nil: null }), peajes: fc.option(fc.record({ valor: fc.integer({ min: 0, max: 9e4 }) }), { nil: undefined }) }), prm).map(a => [...a]),
  rangoDeFilas: fc.array(fc.record({ rubro: fc.constantFrom("nafta", "peajes", "alojamiento", "comida", "actividades", "micro", "avion", "otro"), origen: fc.constantFrom("supuesto", "guardado", "web", "ia", "manual", "oficial", "cotizacion"),
    sem: fc.constantFrom("rojo", "amarillo", "verde"), centavos: fc.integer({ min: 1, max: 5e8 }) }), { minLength: 1, maxLength: 9 }).map(f => [f]),
};
const fns = Object.keys(gen);
fns.forEach((fn, i) => fc.sample(gen[fn], { numRuns: Math.floor(total / fns.length), seed: semilla + i }).forEach(a => add("generado", fn, a)));

// ---- JS ----
const cl = x => JSON.parse(JSON.stringify(x === undefined ? null : x));
const t0 = performance.now();
const js = casos.map(c => { const a = cl(c.args);
  const v = N[c.fn](...a);
  if (c.fn === "estacionesCerca") return v.map(x => [x.lat, x.lng, x.km, x.dist]);
  if (c.fn === "huecosSinEstacion") return v.map(x => [x.kmDesde, x.kmHasta, x.km]);
  if (c.fn === "precioNoche") return v == null ? null : Math.round(v * 100);
  if (c.fn === "aMoneda") return Math.round(v * 100);
  if (c.fn === "costoViaje") return { total: v.centavos, filas: v.filas.map(f => f.centavos) };
  return { min: Math.round(v.min * 100), prob: Math.round(v.prob * 100), max: Math.round(v.max * 100) }; });
const msJs = performance.now() - t0;

// ---- Python exacto ----
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nucleo-")), fin = path.join(tmp, "casos.json"), fout = path.join(tmp, "res.json");
fs.writeFileSync(fin, JSON.stringify(casos.map(({ id, fn, args }) => ({ id, fn, args }))));
const t1 = performance.now();
const p = spawnSync(process.env.PYTHON || "python", ["-I", path.join(aqui, "oraculo.py"), fin, fout], { encoding: "utf8" });
if (p.status !== 0) { console.error(p.stderr || p.error); process.exit(2); }
const msPy = performance.now() - t1;
const py = JSON.parse(fs.readFileSync(fout, "utf8")).map(x => x.v);

// ---- Rust (solo con --rust): las 4 cuentas de plata; estaciones y huecos no estan en el crate ----
let rs = [], msRs = 0;
if (usaRust) { const o = correrRust(casos, path.join(aqui, ".."), N); rs = o.rs; msRs = o.ms; }

// ---- comparar y clasificar (SQL en sqlite) ----
fs.mkdirSync(salida, { recursive: true });
const dbRuta = path.join(salida, "resultados.sqlite"); fs.rmSync(dbRuta, { force: true });
const db = new DatabaseSync(dbRuta);
db.exec("CREATE TABLE resultados(caso INT, origen TEXT, fn TEXT, nota TEXT, js TEXT, py TEXT, dif REAL, tol INT, clase TEXT, rs TEXT, dif_rs REAL, clase_rs TEXT)");
const ins = db.prepare("INSERT INTO resultados VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");
const dist = (a, b) => a === null && b === null ? 0 : a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b) ? Infinity : Math.abs(a - b);
// Distancia entre dos resultados de la misma cuenta (centavos; para estaciones, unidades de redondeo) y cuanto se acepta (1 centavo por fila).
const difer = (c, a, b) => {
  if (a && a.err !== undefined || b && b.err !== undefined) return { dif: Infinity, tol: 1 }; // un error de Rust nunca cuenta como igual
  if (c.fn === "costoViaje") return { dif: a.filas.length === b.filas.length ? dist(a.total, b.total) : Infinity, tol: Math.max(1, b.filas.length) };
  if (c.fn === "rangoDeFilas") return { dif: Math.max(dist(a.min, b.min), dist(a.prob, b.prob), dist(a.max, b.max)), tol: Math.max(1, c.args[0].length) };
  if (c.fn === "estacionesCerca" || c.fn === "huecosSinEstacion") {
    const esE = c.fn === "estacionesCerca", k = esE ? [[0, 0], [1, 0], [2, 10], [3, 100]] : [[0, 10], [1, 10], [2, 10]]; // [posicion, escala a unidades de redondeo]
    return { dif: a.length !== b.length ? Infinity : Math.max(0, ...a.flatMap((x, j) => k.map(([i, m]) => dist(Math.round(x[i] * (m || 1)), Math.round(b[j][i] * (m || 1))) * (m ? 1 : 1e6)))), tol: 1 };
  }
  return { dif: dist(a, b), tol: 1 };
};
const fin1 = x => x === Infinity ? 1e18 : x;
db.exec("BEGIN");
casos.forEach((c, i) => {
  const { dif, tol } = difer(c, js[i], py[i]), r = rs[i] === undefined ? null : difer(c, rs[i], py[i]);
  ins.run(c.id, c.origen, c.fn, c.nota || (c.fn === "precioNoche" ? c.args[0].precio : ""), JSON.stringify(js[i]), JSON.stringify(py[i]), fin1(dif), tol, "", r ? JSON.stringify(rs[i]) : null, r ? fin1(r.dif) : null, r ? "" : null);
});
db.exec("COMMIT");
// Cifras de control: JS y el oraculo tienen que dar lo que mostro la app (el total probable al peso; minimo y maximo a 1 peso por el redondeo de la pantalla).
const ctrl = [];
for (const [id, e] of controles) {
  const dentro = v => v && Math.abs(v.prob - e.esperado.prob) === 0 && Math.abs(v.min - e.esperado.min) <= 100 && Math.abs(v.max - e.esperado.max) <= 100;
  const okRs = !usaRust || dentro(rs[id]), ok = dentro(js[id]) && dentro(py[id]) && okRs;
  ctrl.push({ id: e.id, esperado: e.esperado.prob / 100, js: js[id].prob / 100, py: py[id].prob / 100, rs: usaRust ? rs[id].prob / 100 : null, ok });
  if (!ok) db.prepare("UPDATE resultados SET clase = 'control distinto' WHERE caso = ?").run(id);
}
db.exec(`UPDATE resultados SET clase = CASE WHEN dif = 0 THEN 'igual' WHEN dif <= tol THEN 'redondeo aceptado' ELSE 'sin explicar' END WHERE clase <> 'control distinto'`);
db.exec(`UPDATE resultados SET clase_rs = CASE WHEN dif_rs = 0 THEN 'igual' WHEN dif_rs <= tol THEN 'redondeo aceptado' ELSE 'sin explicar' END WHERE rs IS NOT NULL AND clase <> 'control distinto'`);
// Errores de JS ya explicados van aca con su codigo (UPDATE ... SET clase = 'error de JS: <codigo>'). Hoy no hay ninguno: PN-NOCHES se arreglo el 9/12.
const q = s => db.prepare(s).all();
const porClase = q("SELECT fn, clase, count(*) n FROM resultados GROUP BY fn, clase ORDER BY fn, clase")
  .concat(q("SELECT fn || ' (Rust)' fn, clase_rs clase, count(*) n FROM resultados WHERE rs IS NOT NULL GROUP BY 1, 2 ORDER BY 1, 2"));
const sinExp = q("SELECT count(*) n FROM resultados WHERE clase IN ('sin explicar','control distinto') OR clase_rs = 'sin explicar'")[0].n;
const hist = q("SELECT CASE WHEN dif=0 THEN '0' WHEN dif<=1 THEN '1' WHEN dif<=100 THEN '2-100' WHEN dif<=100000 THEN '101-100000' ELSE 'mas' END cubo, count(*) n FROM resultados GROUP BY 1");
const errores = q("SELECT DISTINCT nota, js, py FROM resultados WHERE clase LIKE 'error de JS%' AND origen='real' ORDER BY nota");
const peores = q("SELECT fn, origen, nota, js, py, rs, dif FROM resultados WHERE clase='sin explicar' OR clase_rs='sin explicar' ORDER BY dif DESC LIMIT 5");
const reales = q("SELECT count(*) n FROM resultados WHERE origen='real'")[0].n;
db.close();

console.log(`casos: ${casos.length} (reales ${reales}, generados ${casos.length - reales}) | semilla ${semilla}`);
console.log(`tiempo: JS ${msJs.toFixed(0)} ms, Python exacto ${msPy.toFixed(0)} ms` + (usaRust ? `, Rust ${msRs.toFixed(0)} ms` : ""));
console.table(porClase);
errores.forEach(e => console.log(`error de JS (real): «${e.nota}» JS=${e.js} centavos, exacto=${e.py}`));
peores.forEach(e => console.log("sin explicar:", JSON.stringify(e)));
const peso = n => n.toLocaleString("es-AR");
if (!ctrl.length) console.log("cifras de control: FALTAN (no hay escapadas.json en la carpeta de datos)");
ctrl.forEach(c => console.log(`cifra de control ${c.id}: app $${peso(c.esperado)} | JS $${peso(c.js)} | oraculo $${peso(c.py)}${c.rs === null ? "" : ` | Rust $${peso(c.rs)}`} ${c.ok ? "OK" : "DISTINTA"}`));
if (usaRust) { const m = medirCosto(casos, path.join(aqui, ".."), N); if (m) console.log(`costoViaje en ${m.casos} casos reales x ${m.reps}: JS ${m.js.toFixed(2)} us por cuenta, Rust ${m.rust.toFixed(2)} us por cuenta (con leer y escribir la linea)`); }
console.log(`diferencias sin explicar: ${sinExp}`);
fs.writeFileSync(path.join(salida, "informe-nucleo.html"), informe({ total: casos.length, reales, semilla, msJs, msPy, msRs: usaRust ? msRs : null, porClase, hist, errores, peores, sinExp, fecha: new Date().toISOString().slice(0, 10) }));
console.log(`informe: ${path.join(salida, "informe-nucleo.html")}`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(sinExp === 0 ? 0 : 1);
