// Arma index.html: copia cada modulo de src/ entre sus marcadores (la app se sigue publicando como UN solo archivo).
//   src/nucleo.js  -> /*NUCLEO:inicio*/ ... /*NUCLEO:fin*/
//   src/almacen.js -> /*ALMACEN:inicio*/ ... /*ALMACEN:fin*/
//   node tools/armar.js          reescribe esas regiones
//   node tools/armar.js --check  sale con error si index.html no coincide con src/
const fs = require("node:fs");
const path = require("node:path");

const raiz = path.join(__dirname, "..");
const rutaHtml = path.join(raiz, "index.html");
const MODULOS = [["nucleo", "NUCLEO"], ["almacen", "ALMACEN"]];

const original = fs.readFileSync(rutaHtml, "utf8");
let html = original;
for (const [archivo, marca] of MODULOS) {
  const IN = `/*${marca}:inicio*/\n`, FIN = `\n/*${marca}:fin*/`;
  const codigo = fs.readFileSync(path.join(raiz, "src", archivo + ".js"), "utf8").replace(/\n$/, "");
  const a = html.indexOf(IN), b = html.indexOf(FIN);
  if (a < 0 || b < a) { console.error(`index.html no tiene los marcadores /*${marca}:inicio*/ y /*${marca}:fin*/`); process.exit(2); }
  html = html.slice(0, a + IN.length) + codigo + html.slice(b);
}

if (process.argv.includes("--check")) {
  if (html !== original) { console.error("index.html no coincide con src/: corre `node tools/armar.js`"); process.exit(1); }
  console.log("index.html coincide con src/nucleo.js y src/almacen.js");
} else if (html !== original) {
  fs.writeFileSync(rutaHtml, html);
  console.log("index.html actualizado desde src/");
} else console.log("index.html ya estaba al dia");
