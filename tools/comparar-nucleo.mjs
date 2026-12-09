// Compara las cuentas de src/nucleo.js (JS) con el oraculo exacto tools/oraculo.py (Python) sobre casos reales y generados.
//   node tools/comparar-nucleo.mjs <carpeta-datos-reales> [--casos 10000] [--semilla 1] [--salida <carpeta>]
// Sale con 0 solo si "diferencias sin explicar: 0". Escribe resultados.sqlite e informe-nucleo.html en --salida (por defecto, la carpeta de arriba de los datos).
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { informe } from "./informe-nucleo.mjs";
const require = createRequire(import.meta.url);
const fc = require("fast-check");
const N = require("../src/nucleo.js");
const aqui = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const dir = path.resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "privado/datos-reales");
const total = +arg("--casos", 10000), semilla = +arg("--semilla", 1), salida = path.resolve(arg("--salida", path.dirname(dir)));

// ---- casos ----
const casos = []; const add = (origen, fn, args, nota = "") => casos.push({ id: casos.length, origen, fn, args, nota });
const R = { ...N.PRM_DEF };
const rows = fs.existsSync(path.join(dir, "precios-ig.json")) ? JSON.parse(fs.readFileSync(path.join(dir, "precios-ig.json"), "utf8")) : [];
for (const [, tipo, precio, region] of rows) for (const pers of [1, 2, 4]) add("real", "precioNoche", [{ tipo, precio, region: region || "Cuyo" }, R, pers], precio);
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

// ---- comparar y clasificar (SQL en sqlite) ----
fs.mkdirSync(salida, { recursive: true });
const dbRuta = path.join(salida, "resultados.sqlite"); fs.rmSync(dbRuta, { force: true });
const db = new DatabaseSync(dbRuta);
db.exec("CREATE TABLE resultados(caso INT, origen TEXT, fn TEXT, nota TEXT, js TEXT, py TEXT, dif REAL, tol INT, clase TEXT)");
const ins = db.prepare("INSERT INTO resultados VALUES(?,?,?,?,?,?,?,?,?)");
const dist = (a, b) => a === null && b === null ? 0 : a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b) ? Infinity : Math.abs(a - b);
db.exec("BEGIN");
casos.forEach((c, i) => {
  const a = js[i], b = py[i]; let dif, tol = 1;
  if (c.fn === "costoViaje") { dif = a.filas.length === b.filas.length ? dist(a.total, b.total) : Infinity; tol = Math.max(1, b.filas.length); }
  else if (c.fn === "rangoDeFilas") { dif = Math.max(dist(a.min, b.min), dist(a.prob, b.prob), dist(a.max, b.max)); tol = Math.max(1, c.args[0].length); }
  else dif = dist(a, b);
  ins.run(c.id, c.origen, c.fn, c.nota || (c.fn === "precioNoche" ? c.args[0].precio : ""), JSON.stringify(a), JSON.stringify(b), dif === Infinity ? 1e18 : dif, tol, "");
});
db.exec("COMMIT");
db.exec(`UPDATE resultados SET clase = CASE WHEN dif = 0 THEN 'igual' WHEN dif <= tol THEN 'redondeo aceptado' ELSE 'sin explicar' END`);
// Error de JS conocido PN-NOCHES: «$X (… N noches)» es el total de la estadia y JS lo toma como precio de UNA noche.
db.exec(`UPDATE resultados SET clase = 'error de JS: PN-NOCHES' WHERE clase = 'sin explicar' AND fn = 'precioNoche' AND nota GLOB '*[0-9] noches*' AND nota NOT GLOB '*noche,*' AND nota NOT LIKE '%a $%' AND nota NOT LIKE '%la noche%' AND nota NOT LIKE '%x noche%' AND nota NOT LIKE '%por noche%'`);
const q = s => db.prepare(s).all();
const porClase = q("SELECT fn, clase, count(*) n FROM resultados GROUP BY fn, clase ORDER BY fn, clase");
const sinExp = q("SELECT count(*) n FROM resultados WHERE clase='sin explicar'")[0].n;
const hist = q("SELECT CASE WHEN dif=0 THEN '0' WHEN dif<=1 THEN '1' WHEN dif<=100 THEN '2-100' WHEN dif<=100000 THEN '101-100000' ELSE 'mas' END cubo, count(*) n FROM resultados GROUP BY 1");
const errores = q("SELECT DISTINCT nota, js, py FROM resultados WHERE clase LIKE 'error de JS%' AND origen='real' ORDER BY nota");
const peores = q("SELECT fn, origen, nota, js, py, dif FROM resultados WHERE clase='sin explicar' ORDER BY dif DESC LIMIT 5");
const reales = q("SELECT count(*) n FROM resultados WHERE origen='real'")[0].n;
db.close();

console.log(`casos: ${casos.length} (reales ${reales}, generados ${casos.length - reales}) | semilla ${semilla}`);
console.log(`tiempo: JS ${msJs.toFixed(0)} ms, Python exacto ${msPy.toFixed(0)} ms`);
console.table(porClase);
errores.forEach(e => console.log(`error de JS (real): «${e.nota}» JS=${e.js} centavos, exacto=${e.py}`));
peores.forEach(e => console.log("sin explicar:", JSON.stringify(e)));
console.log("cifras de control (San Rafael 2.510.646, Villa Traful 3.038.391): pendiente, faltan las entradas de las escapadas (hito 1)");
console.log(`diferencias sin explicar: ${sinExp}`);
fs.writeFileSync(path.join(salida, "informe-nucleo.html"), informe({ total: casos.length, reales, semilla, msJs, msPy, porClase, hist, errores, peores, sinExp, fecha: new Date().toISOString().slice(0, 10) }));
console.log(`informe: ${path.join(salida, "informe-nucleo.html")}`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(sinExp === 0 ? 0 : 1);
