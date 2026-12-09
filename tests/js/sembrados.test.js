// Tests que cierran los huecos que dejo ver tools/mutar-nucleo.mjs (errores sembrados que ningun test atrapaba). Datos inventados.
const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("../../src/nucleo.js");

test("M05: el tope aproximado suma 15 % y el exacto no", () => {
  assert.equal(N.topeDe({ modo: "aprox" }, 1000), 1150);
  assert.equal(N.topeDe({ modo: "exacto" }, 1000), 1000);
});
test("M09: los centavos se redondean, no se cortan", () => {
  assert.equal(N.cent(0.126), 13);
  assert.equal(N.cent(10.995), 1100);
});
test("M12: un precio web de hace 5 dias es amarillo, no verde", () => {
  const hoy = Date.parse("2026-12-09T12:00:00");
  assert.equal(N.semaforo("web", "2026-12-08", hoy), "verde");
  assert.equal(N.semaforo("web", "2026-12-04", hoy), "amarillo");
  assert.equal(N.semaforo("web", "2026-10-01", hoy), "rojo");
});
test("M16: un tramo igual al maximo sin estacion no es un hueco; uno mayor si", () => {
  const geom = [[-33, -68], [-34, -68]], tot = N.estKmAcum(geom).c[1];
  assert.equal(N.huecosSinEstacion(geom, [], tot).length, 0);
  assert.equal(N.huecosSinEstacion(geom, [], tot - 1).length, 1);
});
