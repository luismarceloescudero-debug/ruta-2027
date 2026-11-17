// Hallazgos de la auditoría del 17/11: total coherente con las filas y base correcta aunque la IA no diga "base".
const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

const F = cargar(["cleanOp", "totFilas", "okPt", "baseLoc", "baseProv", "idxBase", "esPasoAl"], { NIVELES: [["Económico"], ["Equilibrado"], ["Confort"]], S: { places: [] } });

test("cleanOp: el total es la suma de las filas que se muestran (no el que declara la IA)", () => {
  const o = F.cleanOp({ titulo: "t", total: 1050000, costos: [{ concepto: "a", monto: 800000 }, { concepto: "b", monto: 150000 }] }, 0);
  assert.strictEqual(o.total, 950000);
  assert.strictEqual(F.cleanOp({ titulo: "t", total: 400 }, 0).total, 400, "sin filas se queda con el declarado");
});

test("baseLoc / baseProv: con la base sin 'base' en el rol y noches de paso adelante, devuelve la base", () => {
  const o = { destino: "x", alojamientos: [{ rol: "paso", localidad: "Ciudad3, X", noches: 1 }, { rol: "Alojamiento", localidad: "Villa Traful, Neuquén", noches: 2 }] };
  assert.strictEqual(F.baseLoc(o), "Villa Traful");
  assert.strictEqual(F.baseProv(o), "Neuquén");
  assert.strictEqual(F.baseLoc({ destino: "Merlo, San Luis", alojamientos: [] }), "Merlo");
});
