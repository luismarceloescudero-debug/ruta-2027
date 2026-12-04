// Reporte del dueño 3/12 punto 2: en el celular el «10» se partia (el 1 sobre el 0). Las cifras nunca se cortan por la mitad:
// los contenedores de numeros usan overflow-wrap:normal (no «anywhere») y cifras tabulares, y el comparador de 3 opciones
// pasa a menos columnas cuando la letra es grande en vez de apretar cada cifra. La prueba real en navegador esta en tests/e2e/reporte.py.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8");
const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
const reglas = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim(), cuerpo: m[2] }));
const ultima = (sel) => { const r = reglas.filter((x) => x.sel.split(",").map((s) => s.trim()).includes(sel)); return r.length ? r.map((x) => x.cuerpo).join(";") : ""; };

test("cifras: los contenedores de numeros no se parten por la mitad", () => {
  for (const sel of [".kpis b", ".cmpcard b", ".cmpsel b", ".stats b", ".costs td", ".badge", ".pill", ".pchip span", ".day", ".chip b", ".why b"]) {
    const c = ultima(sel);
    assert.match(c, /overflow-wrap:\s*normal/, `${sel} tiene que decir overflow-wrap:normal`);
    assert.match(c, /font-variant-numeric:\s*tabular-nums/, `${sel} tiene que usar cifras tabulares`);
  }
});
test("cifras: el comparador de 3 opciones reacomoda columnas segun el tamaño de letra (rem), no aprieta cifras", () => {
  const c = ultima(".cmp");
  assert.match(c, /minmax\(\s*[\d.]+rem/, ".cmp: columnas con ancho minimo en rem");
});
