const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

test("hayBase: sin lugares guardados la IA igual puede armar", () => {
  const { hayBase } = cargar(["hayBase"], { S: { places: [] }, baseList: () => [] });
  assert.strictEqual(hayBase(), true);
});
test("hayBase: con lugares guardados y todos descartados, no arma", () => {
  const { hayBase } = cargar(["hayBase"], { S: { places: [{ id: "a" }] }, baseList: () => [] });
  assert.strictEqual(hayBase(), false);
});
test("hayBase: con lugares disponibles arma", () => {
  const { hayBase } = cargar(["hayBase"], { S: { places: [{ id: "a" }] }, baseList: () => [{ id: "a" }] });
  assert.strictEqual(hayBase(), true);
});
test("zonasAR: Argentina sin lugares ofrece las regiones precargadas", () => {
  const { zonasAR } = cargar(["zonasAR", "AR_REG"], {});
  assert.deepStrictEqual(JSON.parse(JSON.stringify(zonasAR().slice(0, 2))), ["Argentina|Patagonia", "Argentina|Cuyo"]);
  assert.strictEqual(zonasAR().length, 7);
});
