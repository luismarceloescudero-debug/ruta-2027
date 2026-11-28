// tools/preparar_ocr.js copia de node_modules (tesseract.js, Apache-2.0, y @tesseract.js-data/spa, MIT) los archivos que el Worker sirve en /ocr/.
// La prueba exige que lo que genera coincida EXACTAMENTE con lo que el Worker acepta (si no, la CI subiria archivos que el Worker rechaza).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");

const raiz = path.join(__dirname, "..", "..");
const lista = (d, base = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? lista(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name)).split(path.sep).join("/")]));

test("preparar_ocr.js genera los archivos esperados, cada uno cabe en el limite de publicacion y el Worker acepta todos", async () => {
  const salida = fs.mkdtempSync(path.join(os.tmpdir(), "ocr-"));
  const out = execFileSync("node", [path.join(raiz, "tools", "preparar_ocr.js"), salida], { encoding: "utf8" });
  const archivos = lista(salida).map((f) => "ocr/" + f).sort();
  assert.deepEqual(archivos, ["ocr/LICENCIAS.txt", "ocr/lang/spa.traineddata.gz", "ocr/tesseract-core-lstm.wasm.js", "ocr/tesseract-core-relaxedsimd-lstm.wasm.js", "ocr/tesseract-core-simd-lstm.wasm.js", "ocr/tesseract.min.js", "ocr/worker.min.js"]);
  const { estaticoValido } = await import(pathToFileURL(path.join(raiz, "worker", "worker.js")));
  for (const f of archivos) {
    assert.equal(estaticoValido(f), true, "el Worker rechazaria " + f);
    assert.ok(fs.statSync(path.join(salida, f.slice(4))).size < 5 * 1024 * 1024, f + " supera los 5 MB que acepta /_publicar");
  }
  assert.match(out, /7 archivos/);
  const lic = fs.readFileSync(path.join(salida, "LICENCIAS.txt"), "utf8");
  assert.match(lic, /Apache License/); assert.match(lic, /tesseract\.js/i); assert.match(lic, /MIT/);
  fs.rmSync(salida, { recursive: true, force: true });
});
test("el idioma es el modelo «best» entero (la libreria lo descomprime) y es un gzip valido", () => {
  const salida = fs.mkdtempSync(path.join(os.tmpdir(), "ocr-"));
  execFileSync("node", [path.join(raiz, "tools", "preparar_ocr.js"), salida]);
  const gz = fs.readFileSync(path.join(salida, "lang", "spa.traineddata.gz"));
  assert.equal(gz[0], 0x1f); assert.equal(gz[1], 0x8b);
  assert.ok(require("node:zlib").gunzipSync(gz).length > 1e6, "el modelo descomprimido es de varios MB");
  fs.rmSync(salida, { recursive: true, force: true });
});
test("las versiones del OCR estan fijadas (sin ^ ni ~) para que la CI publique siempre lo mismo", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(raiz, "package.json"), "utf8"));
  for (const n of ["tesseract.js", "@tesseract.js-data/spa"]) { assert.ok(pkg.devDependencies[n], n); assert.match(pkg.devDependencies[n], /^\d+\.\d+\.\d+$/, n + " sin version exacta"); }
});
