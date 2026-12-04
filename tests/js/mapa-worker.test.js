// M4a: el Worker sirve Leaflet (vendor/leaflet/) y el extracto de estaciones (datos/) como estaticos de lista cerrada,
// y la CSP deja pasar las teselas de OpenStreetMap y el script propio sin abrir nada mas.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const raiz = path.join(__dirname, "..", "..");
const cargar = () => import(pathToFileURL(path.join(raiz, "worker", "worker.js")));
const cargarW = () => cargar().then((m) => m.default);
const listar = (d) => fs.readdirSync(path.join(raiz, d), { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => path.relative(raiz, path.join(e.parentPath || e.path, e.name)).split(path.sep).join("/"));

test("estaticoValido acepta exactamente los archivos de vendor/leaflet y el extracto de estaciones", async () => {
  const { estaticoValido } = await cargar();
  const reales = listar("vendor/leaflet").filter((f) => f !== "vendor/leaflet/ORIGEN.txt");
  assert.ok(reales.includes("vendor/leaflet/leaflet.js") && reales.includes("vendor/leaflet/images/marker-icon.png"));
  for (const f of [...reales, "datos/estaciones-patagonia.json"]) assert.equal(estaticoValido(f), true, f);
  for (const f of ["vendor/", "vendor/leaflet/", "vendor/leaflet/otro.js", "vendor/leaflet/../index.html", "vendor/leaflet/images/../../x", "datos/otro.json", "datos/../index.html", "vendor/leaflet/leaflet.js.map"])
    assert.equal(estaticoValido(f), false, f);
});
test("Leaflet y el extracto se sirven con su tipo, nosniff y cache; ningun archivo pasa los 5 MB del Worker", async () => {
  const w = await cargarW();
  const SITIO = { get: async (k, t) => (t === "arrayBuffer" ? new Uint8Array([1, 2, 3]).buffer : "x") };
  const get = async (r) => w.fetch(new Request("https://x.test/" + r), { SITIO });
  const js = await get("vendor/leaflet/leaflet.js");
  assert.match(js.headers.get("content-type"), /javascript/); assert.equal(js.headers.get("x-content-type-options"), "nosniff");
  assert.match((await get("vendor/leaflet/leaflet.css")).headers.get("content-type"), /text\/css/);
  assert.match((await get("vendor/leaflet/images/marker-icon.png")).headers.get("content-type"), /image\/png/);
  assert.match((await get("datos/estaciones-patagonia.json")).headers.get("content-type"), /application\/json/);
  for (const f of [...listar("vendor/leaflet"), "datos/estaciones-patagonia.json"]) assert.ok(fs.statSync(path.join(raiz, f)).size < 5 * 1024 * 1024, f);
});
test("la CSP de la pagina: script propio, teselas de OpenStreetMap por img-src, sin abrir connect-src ni eval", async () => {
  const w = await cargarW();
  const SITIO = { get: async () => "<!DOCTYPE html><html><body><script>var a=1;</script></body></html>" };
  const r = await w.fetch(new Request("https://x.test/"), { SITIO });
  const csp = r.headers.get("content-security-policy");
  const dir = (n) => (csp.split(";").map((s) => s.trim()).find((s) => s.startsWith(n + " ")) || "");
  assert.match(dir("script-src"), /'self'/);
  assert.doesNotMatch(dir("script-src"), /(?<!wasm-)'unsafe-eval'|https:/);
  assert.match(dir("img-src"), /https:/, "las teselas de tile.openstreetmap.org son imagenes https");
  assert.doesNotMatch(dir("connect-src"), /tile\.openstreetmap|\*/);
  assert.match(dir("frame-src"), /maps\.google\.com/, "el iframe de Google queda de respaldo");
});

test("integridad: vendor/leaflet/leaflet.js es byte a byte el de Leaflet 1.9.4 (sha256 de ORIGEN.txt); cambiarlo obliga a cambiar el hash a proposito", () => {
  const crypto = require("node:crypto");
  const origen = fs.readFileSync(path.join(raiz, "vendor/leaflet/ORIGEN.txt"), "utf8");
  const esperado = /sha256 de leaflet\.js: ([0-9a-f]{64})/.exec(origen);
  assert.ok(esperado, "ORIGEN.txt tiene que traer el sha256 de leaflet.js");
  const real = crypto.createHash("sha256").update(fs.readFileSync(path.join(raiz, "vendor/leaflet/leaflet.js"))).digest("hex");
  assert.equal(real, esperado[1]);
  assert.match(fs.readFileSync(path.join(raiz, "vendor/leaflet/leaflet.js"), "utf8").slice(0, 200), /Leaflet 1\.9\.4/);
});
