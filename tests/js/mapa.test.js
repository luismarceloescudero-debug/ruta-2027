const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

const M = cargar(["viaChile", "variantesRuta", "urlEmbed", "gmDirLL", "llTxt", "llOk", "hav", "PASOS", "enc"], {});
const MZA = [-32.8895, -68.8458], TRAFUL = [-40.6486, -71.4], BOLSON = [-41.9667, -71.5333];

test("viaChile: Mendoza a Villa Traful sale por Cristo Redentor y entra por Cardenal Samoré", () => {
  const v = M.viaChile(MZA, TRAFUL);
  assert.strictEqual(v.sal[0], "Cristo Redentor");
  assert.strictEqual(v.ent[0], "Cardenal Samoré");
});
test("viaChile: un destino al norte del origen no ofrece cruzar a Chile", () => {
  assert.strictEqual(M.viaChile(TRAFUL, MZA), null);
  assert.strictEqual(M.viaChile(MZA, [-32.3, -65.0]), null);
});
test("variantesRuta: con paradas hay principal, directa y por Chile", () => {
  const v = JSON.parse(JSON.stringify(M.variantesRuta([MZA, [-36.6, -64.3], BOLSON])));
  assert.deepStrictEqual(v.map((x) => x.id), ["principal", "directa", "chile"]);
  assert.strictEqual(v[0].coords.length, 3);
  assert.strictEqual(v[1].coords.length, 2);
  assert.strictEqual(v[2].coords.length, 4);
  assert.deepStrictEqual(v.map((x) => x.nombre), ["Ruta principal", "Directa", "Por Chile"]);
  assert.strictEqual(v[2].sal, "Cristo Redentor");
});
test("variantesRuta: con solo origen y destino no repite la directa", () => {
  const v = M.variantesRuta([MZA, BOLSON]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(v.map((x) => x.id))), ["principal", "chile"]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(M.variantesRuta([MZA, [-32.3, -65.0]]).map((x) => x.id))), ["principal"]);
});
test("urlEmbed: mapa de Google con ruta real, en español, con las paradas encadenadas", () => {
  const u = M.urlEmbed([[-32.8895, -68.8458], [-36.62, -64.29], [-41.9667, -71.5333]]);
  assert.match(u, /^https:\/\/maps\.google\.com\/maps\?saddr=-32\.88950%2C-68\.84580&daddr=-36\.62000%2C-64\.29000%20to:-41\.96670%2C-71\.53330&hl=es&output=embed$/);
});
test("urlEmbed: no se puede inyectar texto ni salir de Google", () => {
  const u = M.urlEmbed([["x&y=1", "2"], [-41, -71]]);
  assert.strictEqual(u, null);
  assert.strictEqual(M.urlEmbed([MZA]), null);
});
test("gmDirLL: enlace para abrir la misma ruta en Google Maps", () => {
  const u = M.gmDirLL([MZA, [-36.6, -64.3], BOLSON]);
  assert.match(u, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=-32\.88950,-68\.84580&destination=-41\.96670,-71\.53330&waypoints=-36\.60000%2C-64\.30000&travelmode=driving$/);
});
