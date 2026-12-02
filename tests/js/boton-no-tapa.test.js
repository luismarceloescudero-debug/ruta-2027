// Auditoria 2/12 (docs/specs/boton-no-tapa.md): en pantallas anchas el boton fijo va en la columna izquierda, no sobre el calendario.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8");

test("≥768 px: .plan-cols>.go va en la columna 1 (la de la plata)", () => {
  const i = html.indexOf("@media (min-width:768px){");
  assert.ok(i >= 0);
  const bloque = html.slice(i, html.indexOf("\n}", i));
  const regla = (bloque.match(/\.plan-cols>\.go\{[^}]*\}/) || [""])[0];
  assert.match(regla, /grid-column:1[;}]/);
  assert.doesNotMatch(regla, /justify-self:end/);
});
