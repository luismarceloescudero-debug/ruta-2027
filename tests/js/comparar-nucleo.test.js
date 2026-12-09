// El comparador JS contra el oraculo exacto corre de punta a punta con casos inventados (sin datos reales) y escribe su informe.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const raiz = path.join(__dirname, "..", "..");
test("comparar-nucleo.mjs: 0 diferencias sin explicar, deja sqlite e informe HTML", () => {
  const salida = fs.mkdtempSync(path.join(os.tmpdir(), "cmp-"));
  const r = spawnSync(process.execPath, [path.join(raiz, "tools", "comparar-nucleo.mjs"), path.join(salida, "no-hay-datos"), "--casos", "400", "--salida", salida], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /diferencias sin explicar: 0/);
  assert.ok(fs.existsSync(path.join(salida, "resultados.sqlite")));
  const html = fs.readFileSync(path.join(salida, "informe-nucleo.html"), "utf8");
  assert.match(html, /Resultado por cuenta[\s\S]*<svg/);
});
