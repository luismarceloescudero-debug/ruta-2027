// Huella del Worker: sha256 de todos los worker/*.js (orden de nombre, sin \r). La calculan tres lados con la MISMA regla:
// la CI (shell de publicar.yml), tools/huella_worker.py (que usa verificar_vivo.py) y este test en Node. Si difieren, /version
// nunca coincidiria y el control "Worker en vivo = codigo del repo" fallaria.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const RAIZ = path.join(__dirname, "..", "..");
const huellaNode = (dir) => {
  const h = crypto.createHash("sha256");
  for (const n of fs.readdirSync(dir).filter((x) => x.endsWith(".js")).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))) {
    h.update(Buffer.from(fs.readFileSync(path.join(dir, n)).filter((b) => b !== 13)));
  }
  return h.digest("hex");
};
const python = () => ["python", "python3", "py"].find((p) => { const r = spawnSync(p, ["--version"], { encoding: "utf8" }); return r.status === 0 && /^Python 3/.test(r.stdout + r.stderr); });
// El script de la CI, leido de publicar.yml (no copiado): se corre con bash sobre una carpeta de prueba.
const lineaCI = () => { const m = fs.readFileSync(path.join(RAIZ, ".github", "workflows", "publicar.yml"), "utf8").match(/^\s*sha=(\$\(.*\))\s*$/m); return m && m[1]; };
const bash = () => ["bash"].find((p) => spawnSync(p, ["-c", "command -v sha256sum tr ls"], { encoding: "utf8" }).status === 0);

test("huella del Worker: la regla se cumple (ordenado por nombre, sin \r, solo worker/*.js)", () => {
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "huella-"));
  fs.writeFileSync(path.join(tmp, "b.js"), "B\r\nb\r\n");
  fs.writeFileSync(path.join(tmp, "a.js"), "A\n");
  fs.writeFileSync(path.join(tmp, "z.txt"), "no cuenta");
  assert.equal(huellaNode(tmp), crypto.createHash("sha256").update("A\nB\nb\n").digest("hex"));
  const real = huellaNode(path.join(RAIZ, "worker"));
  assert.match(real, /^[0-9a-f]{64}$/);
  assert.ok(fs.readdirSync(path.join(RAIZ, "worker")).filter((n) => n.endsWith(".js")).length >= 9);
  assert.match(fs.readFileSync(path.join(RAIZ, "verificar.json"), "utf8"), /@sha256:worker\/\*\.js/);
});

test("huella del Worker: tools/huella_worker.py da el mismo valor que Node (con CRLF y sin el)", (t) => {
  const py = python();
  if (!py) return t.skip("sin Python 3");
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "huella-"));
  fs.writeFileSync(path.join(tmp, "b.js"), "B\r\nb\r\n");
  fs.writeFileSync(path.join(tmp, "a.js"), "A\n");
  const script = path.join(RAIZ, "tools", "huella_worker.py");
  for (const dir of [tmp, path.join(RAIZ, "worker")]) {
    const r = spawnSync(py, ["-I", script, dir], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), huellaNode(dir));
  }
});

test("huella del Worker: la linea de publicar.yml (sed/cat/sha256sum del shell de CI) da el mismo valor que Node", (t) => {
  const sh = bash(), linea = lineaCI();
  assert.ok(linea, "no se encontro la linea sha=$(...) en publicar.yml");
  if (!sh) return t.skip("sin bash");
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "huella-"));
  fs.mkdirSync(path.join(tmp, "worker"));
  fs.writeFileSync(path.join(tmp, "worker", "b.js"), "B\r\nb\r\n");
  fs.writeFileSync(path.join(tmp, "worker", "a.js"), "A\n");
  fs.writeFileSync(path.join(tmp, "worker", "A2.js"), "mayuscula primero en orden C\n");
  const corre = (cwd) => spawnSync(sh, ["-c", "sha=" + linea + '; printf %s "$sha"'], { cwd, encoding: "utf8" });
  const r = corre(tmp);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, huellaNode(path.join(tmp, "worker")));
  const real = corre(RAIZ);
  assert.equal(real.stdout, huellaNode(path.join(RAIZ, "worker")));
});
