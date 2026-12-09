// PN-NOCHES: «$X (2 personas, N noches)» es el total de la estadia; el precio por noche es X/N (hallado con el comparador del nucleo).
const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("../../src/nucleo.js");

const R = { ...N.PRM_DEF };
const pn = (precio, pers = 2, region = "Cuyo") => N.precioNoche({ tipo: "alojamiento", precio, region }, R, pers);

test("el monto seguido de «N noches» es el total de la estadia: se divide por N", () => {
  assert.equal(pn("$240.000 (2 personas, 4 noches)"), 60000);
  assert.equal(pn("$90.000 por 3 noches"), 30000);
  assert.equal(pn("USD 300 (2 personas, 5 noches)"), 300 * R.usd / 5);
});

test("sigue siendo precio por noche cuando el texto lo dice o las noches van antes del monto", () => {
  assert.equal(pn("2 noches a $90.000"), 90000);
  assert.equal(pn("$80.000 la noche, minimo 3 noches"), 80000);
  assert.equal(pn("$80.000 x noche (3 noches minimo)"), 80000);
  assert.equal(pn("USD 150 por noche, 4 noches"), 150 * R.usd);
});

test("una sola noche y los textos sin noches no cambian", () => {
  assert.equal(pn("$70.000 (1 noche)"), 70000);
  assert.equal(pn("$25.000 cabaña para 2"), 25000);
  assert.equal(pn("$35.000 por persona"), 70000);
});
