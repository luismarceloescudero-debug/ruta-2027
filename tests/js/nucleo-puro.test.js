const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const raiz = path.join(__dirname, "..", "..");
const fuente = fs.readFileSync(path.join(raiz, "src", "nucleo.js"), "utf8");
const nucleo = require("../../src/nucleo.js");

test("index.html esta armado con el src/nucleo.js actual (node tools/armar.js --check)", () => {
  const r = spawnSync(process.execPath, [path.join(raiz, "tools", "armar.js"), "--check"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

test("index.html sigue teniendo UN solo script grande y los marcadores una sola vez", () => {
  const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  const grandes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].filter((m) => m[1].length > 20000);
  assert.equal(grandes.length, 1);
  assert.equal(html.split("/*NUCLEO:inicio*/").length, 2);
  assert.equal(html.split("/*NUCLEO:fin*/").length, 2);
  assert.ok(grandes[0][1].includes("/*NUCLEO:inicio*/"), "el nucleo va dentro del script grande");
});

// Invariante de pureza: el nucleo no toca el estado de la app ni el navegador; todo entra por parametros.
test("el nucleo no referencia S, document, window, localStorage, fetch ni el DOM", () => {
  const codigo = fuente
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
  for (const prohibido of ["S", "document", "window", "localStorage", "sessionStorage", "fetch", "location", "navigator", String.raw`\$`, "render"]) {
    const re = new RegExp(String.raw`(?<![\w$.])${prohibido}(?=\s*[.(\[])`, "g");
    assert.deepEqual(codigo.match(re) || [], [], `el nucleo usa ${prohibido}`);
  }
  assert.ok(!/\bimport\b|\brequire\s*\(/.test(codigo), "el nucleo no importa nada");
});

test("el nucleo exporta lo que declara y cada funcion se puede llamar sin la app", () => {
  const declarados = [...fuente.matchAll(/^(?:function\s+([\w$]+)|const\s+([\w$]+)=)/gm)].map((m) => m[1] || m[2]);
  assert.deepEqual([...Object.keys(nucleo)].sort(), [...declarados].sort());
  assert.equal(nucleo.nights("2027-01-01", "2027-01-04"), 3);
  assert.ok(Math.abs(nucleo.hav([-34.6, -58.4], [-32.9, -68.8]) - 970) < 30);
});
