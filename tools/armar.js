// Arma index.html: copia src/nucleo.js entre /*NUCLEO:inicio*/ y /*NUCLEO:fin*/ (la app se sigue publicando como UN solo archivo).
//   node tools/armar.js          reescribe esa region
//   node tools/armar.js --check  sale con error si index.html no coincide con src/nucleo.js
const fs = require("node:fs");
const path = require("node:path");

const raiz = path.join(__dirname, "..");
const rutaHtml = path.join(raiz, "index.html");
const IN = "/*NUCLEO:inicio*/\n", FIN = "\n/*NUCLEO:fin*/";

const nucleo = fs.readFileSync(path.join(raiz, "src", "nucleo.js"), "utf8").replace(/\n$/, "");
const html = fs.readFileSync(rutaHtml, "utf8");
const a = html.indexOf(IN), b = html.indexOf(FIN);
if (a < 0 || b < a) { console.error("index.html no tiene los marcadores /*NUCLEO:inicio*/ y /*NUCLEO:fin*/"); process.exit(2); }
const nuevo = html.slice(0, a + IN.length) + nucleo + html.slice(b);

if (process.argv.includes("--check")) {
  if (nuevo !== html) { console.error("index.html no coincide con src/nucleo.js: corre `node tools/armar.js`"); process.exit(1); }
  console.log("index.html coincide con src/nucleo.js");
} else if (nuevo !== html) {
  fs.writeFileSync(rutaHtml, nuevo);
  console.log("index.html actualizado desde src/nucleo.js");
} else console.log("index.html ya estaba al dia");
