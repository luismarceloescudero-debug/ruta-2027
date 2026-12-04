// M5 (docs/specs/lighthouse-ci.md): el peso de index.html es un presupuesto, no una impresion.
// Si alguien agrega codigo o datos sin mirar, este test falla antes de que la app se vuelva lenta.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const RUTA = path.join(__dirname, "..", "..", "index.html");

// 297 441 bytes (index.html del 4/12/2026) + 10 %. Es el mismo numero que el presupuesto de
// Lighthouse; se mide aca, sobre el archivo tal cual, porque es exacto y no depende de la red,
// del compresor ni de la maquina. En el informe de Lighthouse la auditoria
// `resource-summary:document:size` no existe como tal (solo hay `resource-summary` con
// `details.items`), asi que una asercion sobre ella pasaba siempre sin mirar nada.
const LIMITE = 327185;

test("index.html no engorda sin que nadie mire: <= 327 185 bytes", () => {
  const bytes = fs.statSync(RUTA).size;
  assert.ok(
    bytes <= LIMITE,
    `index.html pesa ${bytes} bytes y el presupuesto es ${LIMITE}. ` +
      `Si el crecimiento es a proposito, subir LIMITE en tests/js/peso.test.js y el numero en ` +
      `docs/specs/lighthouse-ci.md, en el mismo commit.`,
  );
});
