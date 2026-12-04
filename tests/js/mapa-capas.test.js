// M4a: capasMapa arma, sin DOM ni red, lo que el mapa dibuja: ida y vuelta con color y trazo distintos, paradas, alojamientos y estaciones.
const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("../../src/nucleo.js");

const IDA = [[-32.89, -68.85], [-34.0, -68.5], [-35.5, -68.0]];
const VUELTA = [[-35.5, -68.0], [-34.0, -68.5], [-32.89, -68.85]];

test("capasMapa: ida y vuelta son capas distintas, con color y trazo distintos (punteado para quien no distingue colores)", () => {
  const c = N.capasMapa({ ida: IDA, vuelta: VUELTA });
  assert.equal(c.lineas.length, 2);
  const [a, b] = c.lineas;
  assert.equal(a.id, "ida"); assert.equal(b.id, "vuelta");
  assert.notEqual(a.color, b.color);
  assert.equal(a.dash, ""); assert.notEqual(b.dash, "", "la vuelta va punteada");
  assert.deepEqual(a.pts, IDA); assert.deepEqual(b.pts, VUELTA);
});
test("capasMapa: descarta puntos invalidos, 0,0 y lineas de menos de 2 puntos", () => {
  const c = N.capasMapa({ ida: [[-32.89, -68.85], [0, 0], [NaN, 1], ["x", "y"], null, [-34, -68.5]], vuelta: [[-1, -1]] });
  assert.deepEqual(c.lineas.map((l) => l.id), ["ida"]);
  assert.deepEqual(c.lineas[0].pts, [[-32.89, -68.85], [-34, -68.5]]);
  assert.deepEqual(N.capasMapa({}).lineas, []);
  assert.deepEqual(N.capasMapa(null).lineas, []);
});
test("capasMapa: paradas y alojamientos con coordenadas validas; el texto queda crudo (el mapa lo pone como texto, no como HTML)", () => {
  const c = N.capasMapa({ ida: IDA, vuelta: VUELTA,
    paradas: [{ lugar: "<b>San Rafael</b>", tipo: "paso", lat: -34.6, lng: -68.3, horas: 3.2 }, { lugar: "sin coord" }, { lugar: "cero", lat: 0, lng: 0 }],
    alojs: [{ nombre: "Cabaña", rol: "Base", noches: 3, lat: -34.6, lng: -68.3, precio: 90000 }, { nombre: "sin coord" }] });
  assert.equal(c.paradas.length, 1);
  assert.equal(c.paradas[0].lugar, "<b>San Rafael</b>");
  assert.equal(c.alojs.length, 1);
  assert.equal(c.alojs[0].nombre, "Cabaña");
});
test("capasMapa: estaciones a menos de 2 km de la ruta y huecos de mas de 250 km sin estacion", () => {
  // ruta recta sur-norte de unos 440 km; una estacion en el km ~0 y otra en el km ~440, una a 30 km de la ruta (no cuenta)
  const ruta = [[-32.0, -68.0], [-36.0, -68.0]];
  const est = [[-32.01, -68.0, "A"], [-35.99, -68.0, "B"], [-34.0, -67.7, "lejos"]];
  const c = N.capasMapa({ ida: ruta, estaciones: est });
  assert.deepEqual(c.estaciones.map((e) => e.nombre), ["A", "B"]);
  assert.equal(c.huecos.length, 1, "entre A y B hay mas de 250 km");
  assert.ok(c.huecos[0].km > 250);
  assert.match(c.resumenEstaciones, /2 estaciones/);
  assert.match(c.resumenEstaciones, /250 km/);
  // sin extracto de estaciones: no se afirma nada
  const sin = N.capasMapa({ ida: ruta });
  assert.deepEqual(sin.estaciones, []);
  assert.equal(sin.resumenEstaciones, "");
  assert.deepEqual(sin.huecos, []);
});
test("capasMapa: la atribucion de OpenStreetMap esta siempre", () => {
  assert.match(N.capasMapa({ ida: IDA }).atribucion, /OpenStreetMap/);
  assert.match(N.MAPA_ATRIB, /OpenStreetMap/);
});

test("capasMapa: los huecos se calculan por linea (la vuelta puede ir por otro camino) y dicen a cual pertenecen", () => {
  const ida = [[-32.0, -68.0], [-36.0, -68.0]];
  const vuelta = [[-36.0, -68.0], [-34.0, -66.0], [-32.0, -68.0]];
  const est = [[-32.01, -68.0, "A"], [-35.99, -68.0, "B"]]; // solo cubren la ida
  const c = N.capasMapa({ ida, vuelta, estaciones: est });
  assert.ok(c.huecos.some((h) => h.linea === "vuelta"), "la vuelta por otro camino tiene hueco");
  assert.ok(c.huecos.every((h) => h.linea === "ida" || h.linea === "vuelta"));
});
test("capasMapa: una parada que esta en la ida y en la vuelta se dibuja una sola vez", () => {
  const p = { lugar: "Mendoza", tipo: "origen", lat: -32.89, lng: -68.85 };
  assert.equal(N.capasMapa({ ida: IDA, paradas: [p, { ...p }] }).paradas.length, 1);
});
