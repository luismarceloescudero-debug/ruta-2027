const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const raiz = path.join(__dirname, "..", "..");
const leer = (r) => fs.readFileSync(path.join(raiz, r), "utf8");

test("index.html apunta al manifest, al icono y registra el service worker", () => {
  const html = leer("index.html");
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest">/);
  assert.match(html, /<link rel="icon" href="\/icons\/icon-192\.png"/);
  assert.match(html, /<link rel="apple-touch-icon" href="\/icons\/apple-touch-icon\.png">/);
  assert.match(html, /navigator\.serviceWorker\.register\("\/sw\.js"\)/);
});

test("las fuentes son self-hosted: sin Google Fonts ni preconnect", () => {
  const html = leer("index.html");
  assert.doesNotMatch(html, /fonts\.(googleapis|gstatic)\.com/);
  assert.match(html, /@font-face\{font-family:Archivo/);
  assert.match(html, /url\(\/fonts\/archivo-latin\.woff2\)/);
  assert.match(html, /url\(\/fonts\/atkinson-hyperlegible-400\.woff2\)/);
  assert.match(html, /url\(\/fonts\/atkinson-hyperlegible-700\.woff2\)/);
  for (const f of ["archivo-latin.woff2", "atkinson-hyperlegible-400.woff2", "atkinson-hyperlegible-700.woff2"]) {
    assert.ok(fs.existsSync(path.join(raiz, "fonts", f)), f);
  }
});

test("manifest.webmanifest es un JSON valido e instalable", () => {
  const m = JSON.parse(leer("manifest.webmanifest"));
  assert.equal(m.name, "Ruta 2027");
  assert.equal(m.display, "standalone");
  assert.equal(m.start_url, "/");
  assert.ok(Array.isArray(m.icons));
  assert.ok(m.icons.some((i) => i.sizes === "192x192" && i.purpose === "any"));
  assert.ok(m.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable"));
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(raiz, i.src.replace(/^\//, ""))), i.src);
});

test("sw.js cachea el app shell y controla el ciclo de vida", () => {
  const sw = leer("sw.js");
  assert.match(sw, /skipWaiting\(\)/);
  assert.match(sw, /clients\.claim\(\)/);
  assert.match(sw, /caches\.open\(/);
  assert.match(sw, /manifest\.webmanifest/);
});

test("sw.js guarda los archivos del OCR en un cache propio (cache primero) y no lo borra al activar", () => {
  const sw = leer("sw.js");
  assert.match(sw, /\/ocr\//, "trata las rutas /ocr/");
  assert.match(sw, /ruta-2027-ocr/, "cache propio del OCR");
  assert.match(sw, /k !== nombre && k !== (CACHE_OCR|"ruta-2027-ocr")/, "activate no borra el cache del OCR");
});
