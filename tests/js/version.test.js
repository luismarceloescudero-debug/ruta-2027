// Version visible de la app: el CI estampa "<sha7>@<fecha UTC>" en index.html al publicar y la pantalla Cuentas la muestra.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const nucleo = require("../../src/nucleo.js");
const raiz = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
const yml = fs.readFileSync(path.join(raiz, ".github", "workflows", "publicar.yml"), "utf8");

test("leerBuild saca la version de un HTML y devuelve vacio si no hay", () => {
  assert.equal(nucleo.leerBuild('<script>const BUILD="abc1234@2026-12-03T17:05:00Z";</script>'), "abc1234@2026-12-03T17:05:00Z");
  assert.equal(nucleo.leerBuild("<html></html>"), "");
  assert.equal(nucleo.leerBuild(null), "");
});

test("versionTxt muestra codigo y fecha en hora argentina", () => {
  const t = nucleo.versionTxt("abc1234@2026-12-03T17:05:00Z");
  assert.ok(t.includes("abc1234"), t);
  assert.ok(t.includes("3/12/2026"), t);
  assert.ok(t.includes("14:05"), t); // UTC-3
});

test("versionTxt avisa cuando no hay version estampada (desarrollo) y no revienta con basura", () => {
  for (const x of ["__BUILD__", "", null, undefined, "sin-arroba", "abc@fecha-mala"]) {
    const t = nucleo.versionTxt(x);
    assert.equal(typeof t, "string");
    assert.ok(t.length > 0);
  }
  assert.ok(nucleo.versionTxt("__BUILD__").includes("desarrollo"));
});

test("index.html lleva el marcador __BUILD__ una sola vez, fuera del nucleo, y la pantalla Cuentas lo usa", () => {
  assert.equal(html.split('const BUILD="__BUILD__"').length, 2);
  const nuc = html.slice(html.indexOf("/*NUCLEO:inicio*/"), html.indexOf("/*NUCLEO:fin*/"));
  assert.ok(!nuc.includes('const BUILD="__BUILD__"'));
  assert.ok(html.includes('id="verBuscar"') && html.includes("versionTxt(BUILD)"));
});

test("publicar.yml estampa la version en index.html antes de subirlo y falla si quedo el marcador", () => {
  const iSed = yml.indexOf("__BUILD__"), iSubir = yml.indexOf('--data-binary @index.html');
  assert.ok(iSed > 0 && iSed < iSubir, "el sed va antes de subir index.html");
  assert.ok(/grep -q 'const BUILD="\[0-9a-f\]/.test(yml), "paso que comprueba que no quedo el marcador");
});
