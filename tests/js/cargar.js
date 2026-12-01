// Carga funciones sueltas del <script> de index.html en un contexto aislado, sin DOM.
// La app sigue siendo un solo archivo; los tests leen de ahi lo que prueban.
// Lo que vive en src/nucleo.js (cuentas puras) se importa directo de ese modulo; el resto se recorta del HTML.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const nucleo = require("../../src/nucleo.js");
const html = fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const src = scripts.reduce((a, b) => (b.length > a.length ? b : a), "");

// Devuelve el texto de una declaracion de primer nivel: `const X=...;` (una linea) o `function X(...){...}`.
function declaracion(nombre) {
  const fn = src.match(new RegExp(`^(async )?function ${nombre}\\(`, "m"));
  if (fn) {
    let i = src.indexOf("{", fn.index), prof = 0;
    for (let j = i; j < src.length; j++) {
      if (src[j] === "{") prof++;
      else if (src[j] === "}" && --prof === 0) return src.slice(fn.index, j + 1);
    }
  }
  const c = src.match(new RegExp(`^const ${nombre}=[\\s\\S]*?;\\n(?=\\S|$)`, "m"));
  if (c) return c[0];
  throw new Error(`No encontre ${nombre} en index.html`);
}

function cargar(nombres, globales = {}) {
  nombres = [...new Set(nombres)]; // una funcion pedida dos veces (listas que se componen) se declara una sola vez
  const delNucleo = Object.fromEntries(nombres.filter((n) => Object.prototype.hasOwnProperty.call(nucleo, n)).map((n) => [n, nucleo[n]]));
  const delHtml = nombres.filter((n) => !(n in delNucleo));
  const ctx = vm.createContext({ URL, ...delNucleo, ...globales });
  const codigo = delHtml.map(declaracion).join("\n") +
    `\n;({${delHtml.map((n) => `${n}:typeof ${n}!=="undefined"?${n}:undefined`).join(",")}})`;
  return { ...delNucleo, ...vm.runInContext(codigo, ctx) };
}

module.exports = { cargar, declaracion };
