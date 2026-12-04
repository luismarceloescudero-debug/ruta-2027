const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { estacionesCerca, huecosSinEstacion, ESTACIONES_ATRIB } = require("../../src/nucleo.js");

// Ruta recta por el meridiano -68 desde -33 hasta -41 (~890 km). 1 grado de latitud ~ 111,2 km; 0,01 grado de longitud ~ 0,93 km a esta latitud.
const geom = [[-33, -68], [-37, -68], [-41, -68]];
const E = [
  [-34, -68.01, "A cerca (~1 km)"],
  [-38, -68.0, "B justo en la ruta"],
  [-36, -67.95, "C lejos (~4,6 km)"],
  [-39, -68.015, "D cerca (~1,4 km)"],
];

test("estacionesCerca deja las que estan a 2 km o menos y excluye las lejanas", () => {
  const r = estacionesCerca(geom, E, 2);
  assert.deepEqual(r.map(x => x.nombre), ["A cerca (~1 km)", "B justo en la ruta", "D cerca (~1,4 km)"]);
  assert.ok(r.every(x => x.dist <= 2 && x.dist >= 0));
});

test("estacionesCerca ordena por km a lo largo de la ruta y da posiciones crecientes", () => {
  const r = estacionesCerca(geom, [E[3], E[1], E[0]], 2);
  const km = r.map(x => x.km);
  assert.deepEqual([...km].sort((a, b) => a - b), km);
  assert.ok(Math.abs(km[0] - 111) < 3, "A esta a ~111 km del inicio: " + km[0]);
  assert.ok(Math.abs(km[1] - 556) < 4, "B ~556 km: " + km[1]);
});

test("estacionesCerca ignora basura y no inventa", () => {
  assert.deepEqual(estacionesCerca(null, E, 2), []);
  assert.deepEqual(estacionesCerca([[-33, -68]], E, 2), []);
  assert.deepEqual(estacionesCerca(geom, null, 2), []);
  assert.deepEqual(estacionesCerca(geom, [[NaN, -68, "x"], [null, null], "texto", [-34, -68.0]], 2).map(x => x.nombre), [""]);
});

test("huecosSinEstacion marca los tramos de mas de 250 km", () => {
  const cerca = estacionesCerca(geom, E, 2); // A ~111, B ~556, D ~668 km; ruta ~890 km
  const h = huecosSinEstacion(geom, cerca, 250);
  assert.equal(h.length, 1, JSON.stringify(h)); // 111->556 (445 km); 668->890 son 222 km: no es hueco
  assert.ok(Math.abs(h[0].kmDesde - 111) < 3 && Math.abs(h[0].kmHasta - 556) < 4 && h[0].km > 430 && h[0].km < 460);
});

test("huecosSinEstacion cuenta tambien el tramo final y el inicial", () => {
  const solo = estacionesCerca(geom, [E[0], E[1]], 2); // A ~111, B ~556: hueco 111->556 y final 556->890 (334 km)
  const h = huecosSinEstacion(geom, solo, 250);
  assert.equal(h.length, 2, JSON.stringify(h));
  assert.ok(Math.abs(h[1].kmDesde - 556) < 4 && h[1].km > 320 && h[1].km < 345);
  assert.deepEqual(h[1].hasta, [-41, -68]);
  const lejos = estacionesCerca(geom, [[-39, -68, "solo al final"]], 2); // inicio 0->~667 km es hueco
  assert.deepEqual(huecosSinEstacion(geom, lejos, 250)[0].desde, [-33, -68]);
});

test("huecosSinEstacion: la ruta entera sin estaciones es un hueco; una ruta corta no", () => {
  const h = huecosSinEstacion(geom, [], 250);
  assert.equal(h.length, 1);
  assert.ok(h[0].km > 880 && h[0].km < 900);
  assert.deepEqual(h[0].desde, [-33, -68]);
  assert.deepEqual(h[0].hasta, [-41, -68]);
  assert.deepEqual(huecosSinEstacion([[-33, -68], [-34, -68]], [], 250), []);
  assert.deepEqual(huecosSinEstacion(null, [], 250), []);
});

test("un punto [0,0] colado en la geometria se ignora y un maxKm invalido usa 250", () => {
  const sucia = [[-33, -68], [0, 0], [-37, -68], [-41, -68]];
  assert.deepEqual(estacionesCerca(sucia, [E[1]], 2).map(x => x.nombre), ["B justo en la ruta"]);
  assert.equal(huecosSinEstacion(sucia, [], "abc").length, 1);
  assert.deepEqual(huecosSinEstacion(geom, [], NaN).length, 1);
});

test("la geometria es de UNA direccion: la vuelta se calcula con su propia geometria", () => {
  const vuelta = [...geom].reverse();
  const ida = estacionesCerca(geom, E, 2), vta = estacionesCerca(vuelta, E, 2);
  assert.ok(Math.abs(ida[0].km + vta[vta.length - 1].km - 890) < 12, "A: km de ida + km de vuelta ~ largo total");
});

test("la atribucion de OpenStreetMap existe y dice que hay que revisar", () => {
  assert.match(ESTACIONES_ATRIB, /OpenStreetMap/);
  assert.match(ESTACIONES_ATRIB, /revis/i);
});

test("datos/estaciones-patagonia.json es un extracto valido con licencia ODbL", () => {
  const f = path.join(__dirname, "..", "..", "datos", "estaciones-patagonia.json");
  const d = JSON.parse(fs.readFileSync(f, "utf8"));
  assert.match(d.meta.licencia, /ODbL/);
  assert.match(d.meta.atribucion, /OpenStreetMap/);
  assert.ok(d.e.length >= 100 && d.e.length === d.meta.n);
  assert.ok(fs.statSync(f).size < 150 * 1024, "chico: va en el repo");
  const [s, w, n, o] = d.meta.caja;
  for (const [la, lo, nom] of d.e) {
    assert.ok(la >= s && la <= n && lo >= w && lo <= o, "dentro de la caja");
    assert.equal(typeof nom, "string");
  }
});
