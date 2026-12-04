// Pedido del dueño (3/12 noche, desde Android): lo que se pide en una sesion (PC, terminal, Android o nube) tiene que estar a la vista
// de TODAS las demas al abrirse. El hook SessionStart de .claude/settings.json corre tools/pedidos.js, que imprime «Pedidos abiertos» de origin/main.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { seccionPedidos, resumen } = require("../../tools/pedidos.js");

const MD = "# C\n\n## Pedidos abiertos (x)\n\n| 1 | uno | hecho |\n\nTexto final\n\n## Estado al 16/11\n\nviejo\n";

test("seccionPedidos devuelve solo la seccion «Pedidos abiertos»", () => {
  const s = seccionPedidos(MD);
  assert.match(s, /Pedidos abiertos/); assert.match(s, /uno/);
  assert.doesNotMatch(s, /Estado al 16\/11|viejo/);
});
test("sin la seccion avisa en vez de callar", () => {
  assert.match(seccionPedidos("# nada"), /no hay seccion/i);
});
test("resumen une pedidos y ramas abiertas, y recorta lo larguisimo", () => {
  const r = resumen({ md: MD + "x".repeat(50000), ramas: ["origin/fix-a", "origin/fix-b"] });
  assert.match(r, /origin\/fix-a/); assert.ok(r.length < 12000);
});
test("el hook SessionStart esta registrado en .claude/settings.json y apunta a tools/pedidos.js", () => {
  const j = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", ".claude", "settings.json"), "utf8"));
  const h = JSON.stringify(j.hooks && j.hooks.SessionStart);
  assert.match(h, /tools\/pedidos\.js/);
});
