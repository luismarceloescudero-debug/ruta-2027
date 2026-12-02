// Guardia (auditoria 2/12; no cuenta localStorage.removeItem ni almacen.guardar del cache del mapa, que son internos, docs/specs/guardar-o-avisar.md): ningun guardado o borrado del usuario se traga el error.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8");

test("index.html: ningun saveItem/removeItem/guardar va seguido de catch{} vacio", () => {
  const malos = [...html.matchAll(/(?<![.\w])(?:saveItem|removeItem|guardar)\([^\n]*?\}\s*catch\s*\{\s*\}/g)].map((m) => m[0].slice(0, 90));
  assert.deepEqual(malos, []);
});

test("saveItem y removeItem avisan tambien en modo local (no solo en la nube)", () => {
  const save = html.match(/async function saveItem\(item\)\{[\s\S]*?\n\}/)[0];
  const rem = html.match(/async function removeItem\(item\)\{[\s\S]*?\n\}/)[0];
  assert.doesNotMatch(save, /if\(almacen\.nube\(\)\)setNotice/);
  assert.match(rem, /setNotice\(almacen\.avisoDeError\(e\)\)/);
});
