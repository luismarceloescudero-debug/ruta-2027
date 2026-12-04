const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");
const { msgIA } = cargar(["msgIA"]);
const conTope = (det) => cargar(["msgIA"], { ULT_TOPE: det }).msgIA;

test("msgIA: códigos del Worker tienen mensaje propio", () => {
  assert.match(msgIA("tope_diario", "armar presupuestos"), /hoy|mañana/i);
  assert.match(msgIA("ia_no_autorizada", "armar presupuestos"), /Cuentas/);
  assert.match(msgIA("sin_imagenes", "leer capturas"), /captura|imagen/i);
  assert.match(msgIA("rate_limited", "x"), /ocupad/i);
  assert.match(msgIA("not_granted", "armar presupuestos"), /armar presupuestos/);
});
test("msgIA: nunca manda a abrir Claude por un error del Worker", () => {
  for (const c of ["tope_diario", "ia_no_autorizada", "sin_imagenes", "ia_sin_saldo", "ia_error", "invalid_json", "network"])
    assert.doesNotMatch(msgIA(c, "armar presupuestos"), /desde Claude|usar Claude/);
});
test("msgIA: código desconocido devuelve el texto por defecto", () => {
  assert.strictEqual(msgIA("raro", "x", "No salió."), "No salió.");
});

test("msgIA: la IA que tarda demasiado tiene mensaje propio", () => {
  for (const c of ["ia_timeout", "timeout"]) assert.match(msgIA(c, "x"), /tard/i, c);
});
test("msgIA: sin saldo explica que hay que cargar credito y no sugiere reintentar", () => {
  const m = msgIA("ia_sin_saldo", "armar presupuestos");
  assert.match(m, /saldo|crédito|credito/i); assert.match(m, /DeepSeek/);
  assert.doesNotMatch(m, /probá de nuevo|volvé a probar/i);
});

test("msgIA: el tope diario dice cual tope es, cuantos son por dia y a que hora se renueva (21:00 de Argentina)", () => {
  const renueva = "2026-12-05T00:00:00.000Z";
  const ia = conTope({ tope: "ia", limite: 30, renueva })("tope_diario", "armar presupuestos");
  assert.match(ia, /IA/); assert.match(ia, /30/); assert.match(ia, /21:00/); assert.match(ia, /Argentina/);
  const web = conTope({ tope: "web", limite: 60, renueva })("tope_diario", "x");
  assert.match(web, /internet/); assert.match(web, /60/); assert.match(web, /21:00/);
  const ruta = conTope({ tope: "ruta", limite: 100, renueva })("tope_diario", "x");
  assert.match(ruta, /ruta/i); assert.match(ruta, /100/);
  assert.notEqual(ia, web);
});
test("msgIA: tope diario de un Worker viejo (sin detalle) igual dice la hora de renovacion", () => {
  assert.match(conTope(null)("tope_diario", "x"), /21:00/);
});
