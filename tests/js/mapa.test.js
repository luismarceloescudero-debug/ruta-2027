const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

const M = cargar(["mercator", "encuadre", "aPixel", "tilesDe", "viaChile", "variantesRuta", "urlOSRM", "hav", "PASOS", "TILE"], {});
const MZA = [-32.8895, -68.8458], TRAFUL = [-40.6486, -71.4], BOLSON = [-41.9667, -71.5333];

test("mercator: el origen del mundo cae en el tile 0 y el ecuador en la mitad", () => {
  const [x, y] = M.mercator(0, -180, 1);
  assert.strictEqual(x, 0);
  assert.ok(Math.abs(y - 1) < 1e-9);
});
test("encuadre: todos los puntos quedan dentro del recuadro con margen", () => {
  const pts = [MZA, TRAFUL];
  const e = M.encuadre(pts, 640, 320, 28);
  for (const p of pts) {
    const [px, py] = M.aPixel(p, e);
    assert.ok(px >= 28 - 1 && px <= 640 - 28 + 1, "x " + px);
    assert.ok(py >= 28 - 1 && py <= 320 - 28 + 1, "y " + py);
  }
});
test("encuadre: un solo punto no se acerca de más", () => {
  assert.ok(M.encuadre([MZA], 640, 320, 28).z <= 14);
});
test("tilesDe: cubre el recuadro entero y no repite tiles", () => {
  const e = M.encuadre([MZA, TRAFUL], 640, 320, 28);
  const t = M.tilesDe(e, 640, 320);
  assert.ok(t.length >= 2);
  assert.strictEqual(new Set(t.map((x) => x.x + "," + x.y)).size, t.length);
  assert.ok(Math.min(...t.map((x) => x.left)) <= 0 && Math.max(...t.map((x) => x.left)) + 256 >= 640);
});
test("viaChile: Mendoza a Villa Traful sale por Cristo Redentor y entra por Cardenal Samoré", () => {
  const v = M.viaChile(MZA, TRAFUL);
  assert.strictEqual(v.sal[0], "Cristo Redentor");
  assert.strictEqual(v.ent[0], "Cardenal Samoré");
});
test("viaChile: un destino al norte del origen no ofrece cruzar a Chile", () => {
  assert.strictEqual(M.viaChile(TRAFUL, MZA), null);
  assert.strictEqual(M.viaChile(MZA, [-32.3, -65.0]), null);
});
test("variantesRuta: con paradas intermedias hay principal, alternativas y Chile", () => {
  const v = M.variantesRuta([MZA, [-36.6, -64.3], BOLSON]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(v.map((x) => x.id))), ["principal", "alternativas", "chile"]);
  assert.strictEqual(v[1].coords.length, 2);
  assert.strictEqual(v[2].coords.length, 4);
});
test("variantesRuta: con dos puntos una sola consulta trae las alternativas", () => {
  const v = M.variantesRuta([MZA, [-32.3, -65.0]]);
  assert.strictEqual(v.length, 1);
  assert.strictEqual(v[0].alt, true);
});
test("urlOSRM: pone lng,lat separados por punto y coma y pide geojson", () => {
  const u = M.urlOSRM([[-32.9, -68.8], [-40.6, -71.4]], true);
  assert.match(u, /^https:\/\/router\.project-osrm\.org\/route\/v1\/driving\/-68\.80000,-32\.90000;-71\.40000,-40\.60000\?/);
  assert.match(u, /geometries=geojson/);
  assert.match(u, /alternatives=true/);
});
