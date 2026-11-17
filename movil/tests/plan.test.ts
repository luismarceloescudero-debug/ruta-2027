import { test } from "node:test";
import assert from "node:assert/strict";
import { planPorDefecto, validar, perTxt, planAJson, jsInyectar, FINDES, nights } from "../src/plan.ts";

test("valores por defecto como la web", () => {
  const P = planPorDefecto();
  assert.equal(P.moneda, "ARS"); assert.equal(P.modo, "max"); assert.equal(P.transporte, "auto");
  assert.equal(P.horas, 7); assert.equal(P.personas, 2); assert.deepEqual(P.paises, ["Argentina"]);
});

test("validar pide monto, salida y fechas", () => {
  assert.equal(validar(planPorDefecto()).length, 3);
  const P = { ...planPorDefecto(), monto: "800000", salida: " Mendoza ", desde: "2027-07-09", hasta: "2027-07-11" };
  assert.deepEqual(validar(P), []);
  assert.equal(validar({ ...P, monto: "0" }).length, 1);
  assert.equal(validar({ ...P, salida: "  " }).length, 1);
});

test("perTxt igual que la web", () => {
  const P = { ...planPorDefecto(), monto: "800000", personas: 2 };
  assert.equal(perTxt(P), "ARS 800.000, ARS 400.000 por persona");
  assert.equal(perTxt({ ...P, desde: "2027-07-09", hasta: "2027-07-11" }), "ARS 800.000, ARS 400.000 por persona, ARS 400.000 por noche");
  assert.equal(perTxt({ ...P, personas: 1 }), "ARS 800.000");
  assert.equal(perTxt(planPorDefecto()), "");
});

test("FINDES: noches coherentes", () => {
  assert.equal(FINDES.length, 9);
  assert.equal(nights("2027-07-09", "2027-07-11"), 2);
});

test("planAJson y jsInyectar", () => {
  const j = planAJson({ ...planPorDefecto(), monto: "100", personas: "3" });
  const o = JSON.parse(j);
  assert.equal(o.personas, 3); assert.equal(o.loading, undefined); assert.equal(o.moneda, "ARS");
  const js = jsInyectar(planAJson({ ...planPorDefecto(), salida: '"</script>\'' }));
  assert.ok(js.startsWith('try{localStorage.setItem("ruta2027_plan",'));
  const m = js.match(/setItem\("ruta2027_plan",(.*)\);\}catch/s)!;
  assert.equal(JSON.parse(JSON.parse(m[1])).salida, '"</script>\'');
});
