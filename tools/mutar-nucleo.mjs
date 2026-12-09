// Errores sembrados: cambia a proposito UNA cosa de src/nucleo.js y cuenta cuantos cambios atrapan los tests de hoy.
//   node tools/mutar-nucleo.mjs [--paralelo 4] [--solo M03,M07]
// Cada mutante corre en una copia temporal del repo (con index.html rearmado). Un test que falla y NO fallaba antes lo "mata".
// Sale con 0 siempre que corra completo; la tabla es la linea de base de la opcion 1 del plan (JS con propiedades).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const paralelo = +arg("--paralelo", 4), solo = arg("--solo", "") ? arg("--solo").split(",") : null;

// [codigo, rubro, texto original (unico en nucleo.js), texto sembrado]
export const MUTANTES = [
  ["M01", "rango", "mx+=f.max;", "mx+=f.min;"],
  ["M02", "rango", "f.min=v*(1-p)", "f.min=v*(1+p)"],
  ["M03", "veredicto", "r.max<=tope?", "r.max<tope?"],
  ["M04", "veredicto", 'r.prob<=tope?"tal_vez"', 'r.prob>=tope?"tal_vez"'],
  ["M05", "tope", "montoARS*1.15", "montoARS*1.05"],
  ["M06", "nafta", "(2*km*r.consumoRuta+", "(km*r.consumoRuta+"],
  ["M07", "nafta", "Math.max(0,n-1)*r.consumoCiudad", "Math.max(0,n)*r.consumoCiudad"],
  ["M08", "moneda", 'cur==="CLP"?v*r.clp', 'cur==="CLP"?v/r.clp'],
  ["M09", "moneda", "const cent=x=>Math.round(x*100);", "const cent=x=>Math.floor(x*100);"],
  ["M10", "habitaciones", "rooms=Math.max(1,Math.ceil(pers/2))", "rooms=Math.max(1,Math.floor(pers/2))"],
  ["M11", "comida", 'fila("comida","comida",pers*D,', 'fila("comida","comida",pers*n,'], // un dia de comida de menos
  ["M12", "semaforo", 'dias<=1.5?"verde"', 'dias<=15?"verde"'],
  ["M13", "ipc", "ult.indice/x.indice", "x.indice/ult.indice"],
  ["M14", "rango", "if(p==null)p=.3;", "if(p==null)p=0;"],
  ["M15", "estaciones", "Math.min(1,Math.max(0,-(ax*dx+ay*dy)/L))", "-(ax*dx+ay*dy)/L"],
  ["M16", "estaciones", "if(b-a>lim)", "if(b-a>=lim)"],
  ["M17", "precioNoche", "if(PRECIO_PERSONA.test(s))v*=pers;", "if(PRECIO_PERSONA.test(s))v*=1;"],
  ["M18", "precioNoche", "if(nn&&+nn[1]>=2&&", "if(nn&&+nn[1]>=9&&"],
  ["M19", "precioNoche", "return v>=8000&&v<=3000000?v:null;", "return v>=8000?v:null;"],
  ["M20", "moneda", "const ars=aARS(+v||0,de||a,r);", "const ars=aARS(+v||1,de||a,r);"],
];

const saltar = new Set(["node_modules", ".git", "privado", ".claude", "movil", "vendor"]);
function copiar(dest) {
  fs.cpSync(raiz, dest, { recursive: true, filter: s => !saltar.has(path.relative(raiz, s).split(path.sep)[0]) });
  fs.symlinkSync(path.join(raiz, "node_modules"), path.join(dest, "node_modules"), "junction");
}
// Corre la suite y devuelve los nombres de los tests que fallan (TAP) o null si no termino.
function suite(dir) {
  return new Promise(res => {
    const p = spawn(process.execPath, ["--test", "--test-reporter=tap", ...fs.readdirSync(path.join(dir, "tests/js")).filter(f => f.endsWith(".test.js")).map(f => "tests/js/" + f)], { cwd: dir });
    let out = ""; p.stdout.on("data", d => out += d); p.stderr.on("data", () => {});
    const t = setTimeout(() => { p.kill(); res(null); }, 600000);
    p.on("close", () => { clearTimeout(t); res(new Set([...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map(m => m[1].replace(/\s+#.*$/, "")))); });
  });
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mutar-"));
const lim = d => { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} };
async function mutante([cod, rubro, a, b]) {
  const dir = path.join(tmp, cod); copiar(dir);
  const f = path.join(dir, "src/nucleo.js"), s = fs.readFileSync(f, "utf8"), n = s.split(a).length - 1;
  if (n !== 1) { lim(dir); return { cod, rubro, estado: n === 0 ? "no aplica (texto no encontrado)" : "no aplica (texto repetido)" }; }
  fs.writeFileSync(f, s.replace(a, () => b));
  const r = spawnSync(process.execPath, ["tools/armar.js"], { cwd: dir, encoding: "utf8" });
  if (r.status !== 0) { lim(dir); return { cod, rubro, estado: "no aplica (armar.js fallo)" }; }
  const fallan = await suite(dir); lim(dir);
  return { cod, rubro, fallan };
}
const base = path.join(tmp, "base"); copiar(base);
const basal = await suite(base); lim(base);
if (!basal) { console.error("la suite base no termino"); process.exit(2); }
const lista = MUTANTES.filter(m => !solo || solo.includes(m[0])), res = [];
for (let i = 0; i < lista.length; i += paralelo) res.push(...await Promise.all(lista.slice(i, i + paralelo).map(mutante)));
const filas = res.map(r => {
  if (r.estado) return { codigo: r.cod, rubro: r.rubro, resultado: r.estado, tests: "" };
  if (!r.fallan) return { codigo: r.cod, rubro: r.rubro, resultado: "sin resultado (tiempo)", tests: "" };
  const nuevos = [...r.fallan].filter(x => !basal.has(x));
  return { codigo: r.cod, rubro: r.rubro, resultado: nuevos.length ? "ATRAPADO" : "SOBREVIVE", tests: nuevos.length ? String(nuevos.length) : "0" };
});
console.table(filas);
const ap = filas.filter(f => !f.resultado.startsWith("no aplica") && !f.resultado.startsWith("sin resultado"));
const at = ap.filter(f => f.resultado === "ATRAPADO").length;
console.log(`tests que ya fallaban sin errores sembrados (linea de base): ${basal.size}`);
console.log(`errores sembrados atrapados: ${at} de ${ap.length}${ap.length ? ` (${Math.round(100 * at / ap.length)} %)` : ""}`);
ap.filter(f => f.resultado === "SOBREVIVE").forEach(f => console.log(`SOBREVIVE ${f.codigo} (${f.rubro}): ningun test lo ve`));
lim(tmp);
