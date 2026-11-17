const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

const NIV = [["Económico"], ["Equilibrado"], ["Confort"]];
const safeUrl = (v) => { try { const u = new URL(String(v)); return u.protocol === "https:" ? u.href : ""; } catch { return ""; } };
const { exportarOpciones } = cargar(["exportarOpciones", "totFilas"], { NIVELES: NIV, safeUrl });

const plan = { monto: "2000000", moneda: "ARS", personas: 2, salida: "Mendoza", transporte: "auto", desde: "2027-01-01", hasta: "2027-01-10", modo: "max", paises: ["Argentina"], excl: [], ops: [
  { titulo: "Sierras", destino: "Merlo, San Luis", total: 1700000, moneda: "ARS", entra: true, resumen: "r", costos: [{ concepto: "Nafta", monto: 190000 }, { concepto: "Alojamiento", monto: 810000 }], lugares: ["a", "zz"], alojamientos: [{ nombre: "Casa", localidad: "Merlo", noches: 9, precio_noche: 90000 }], itinerario: "Día 1", reservas: ["Reservar"], ahorro: "x" },
  null, null] };
const places = [{ id: "a", nombre: "Susurros", localidad: "Merlo", provincia: "San Luis", link: "https://www.instagram.com/reel/abc/" }];
const web = { "rev|x": { items: [{ url: "https://ok.com/a", title: "T", desc: "D" }, { url: "javascript:alert(1)", title: "mal" }] }, "reels|y": { loading: true } };

test("exportarOpciones: arma json con plan, opciones y lugares resueltos", () => {
  const e = exportarOpciones(plan, places, web, "2026-11-16T00:00:00Z");
  assert.strictEqual(e.json.app, "ruta2027");
  assert.strictEqual(e.json.opciones.length, 1);
  assert.strictEqual(e.json.opciones[0].nivel, "Económico");
  assert.strictEqual(e.json.opciones[0].lugares.length, 1, "el id que no existe se descarta");
  assert.strictEqual(e.json.opciones[0].lugares[0].nombre, "Susurros");
});
test("exportarOpciones: los links pasan por safeUrl y se descarta lo no https", () => {
  const e = exportarOpciones(plan, places, web, "2026-11-16T00:00:00Z");
  assert.strictEqual(e.json.busquedas.length, 1);
  assert.strictEqual(e.json.busquedas[0].items.length, 1);
  assert.strictEqual(e.json.busquedas[0].items[0].url, "https://ok.com/a");
});
test("exportarOpciones: el markdown trae el pedido de auditoría, los costos y la suma real", () => {
  const e = exportarOpciones(plan, places, web, "2026-11-16T00:00:00Z");
  assert.match(e.md, /Auditá/);
  assert.match(e.md, /Nafta/);
  assert.match(e.md, /1\.000\.000/, "suma de los costos listados (190.000+810.000)");
  assert.match(e.md, /1\.700\.000/, "total declarado");
});
test("exportarOpciones: sin opciones devuelve null", () => {
  assert.strictEqual(exportarOpciones({ ops: null }, [], {}, "x"), null);
  assert.strictEqual(exportarOpciones({ ops: [null, null, null] }, [], {}, "x"), null);
});
test("exportarOpciones: montos con centavos no dan un falso 'NO coincide'", () => {
  const p = { ...plan, ops: [{ ...plan.ops[0], costos: [{ concepto: "A", monto: 100.4 }, { concepto: "B", monto: 100.4 }, { concepto: "C", monto: 100.4 }], total: 300 }, null, null] };
  const e = exportarOpciones(p, places, web, "x");
  assert.doesNotMatch(e.md, /NO coincide/);
  const q = { ...plan, ops: [{ ...plan.ops[0], costos: [{ concepto: "A", monto: 100 }], total: 500 }, null, null] };
  assert.match(exportarOpciones(q, places, web, "x").md, /NO coincide/);
});
