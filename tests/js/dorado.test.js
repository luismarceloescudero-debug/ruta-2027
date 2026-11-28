// Set dorado (docs/specs/cuentas-reales.md, seccion 5 y docs/specs/dorado-formato.md): viajes REALES cargados por el dueño.
// Mide el error de `evaluar` contra lo que se pago de verdad. Sin viajes reales el MAPE no se puede medir y la prueba queda pendiente.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { montar, run, norm, geoK } = require("./appmontada.js");

const archivo = path.join(__dirname, "..", "fixtures", "dorado.json");
const dorado = JSON.parse(fs.readFileSync(archivo, "utf8"));
const lineaBase = path.join(__dirname, "..", "fixtures", "dorado-linea-base.json");

// Estimacion de la app para un caso: evaluar() con el alojamiento tal como lo decia la publicacion.
function estimar(c) {
  const ctx = montar();
  const loc = c.destino.nombre, prov = c.destino.provincia || "", reg = c.destino.region || "";
  const lugarAloj = { kind: "place", id: "a1", nombre: "Alojamiento", localidad: loc, provincia: prov, region: reg, tipo: "alojamiento", estado: "quiero", precio: c.alojamientoTexto || "" };
  ctx.__d = { lugares: [lugarAloj], geo: { [geoK(loc, prov, reg)]: [c.destino.lat, c.destino.lng, c.destino.pais, "loc"], ["o|" + norm(c.origen.nombre)]: [c.origen.lat, c.origen.lng, c.origen.pais, "loc"] },
    plan: { salida: c.origen.nombre, desde: c.desde, hasta: c.hasta, personas: c.personas, transporte: c.transporte, horas: 7, nivel: 1, monto: "", moneda: "ARS", modo: "max",
      paises: [c.destino.pais, c.origen.pais], zonas: [], excl: [] } };
  run(ctx, "S.mode='ok';S.places=__d.lugares;S.plan=Object.assign({},PLAN_DEF,__d.plan);S.geo.map=__d.geo;");
  const v = JSON.parse(run(ctx, "JSON.stringify(evaluar())")).viables;
  return v && v[0] ? v[0].total : null;
}
const mape = (casos) => {
  const e = casos.map((c) => ({ c, est: estimar(c) })).filter((x) => x.est != null).map((x) => Math.abs(x.est - x.c.real.total) / x.c.real.total);
  return e.length ? (100 * e.reduce((a, b) => a + b, 0)) / e.length : null;
};

test("dorado.json tiene el formato esperado", () => {
  assert.equal(dorado.version, 1);
  assert.ok(Array.isArray(dorado.viajes));
  for (const c of dorado.viajes) {
    for (const k of ["id", "origen", "destino", "desde", "hasta", "personas", "transporte", "real"]) assert.ok(c[k] !== undefined, `${c.id}: falta ${k}`);
    assert.ok(c.real.total > 0, `${c.id}: real.total tiene que ser mayor que 0`);
    assert.doesNotMatch(JSON.stringify(c), /@|https?:\/\/|\+54|\b\d{7,8}\b/, `${c.id}: sin datos personales ni contactos`);
  }
});

test("la cuenta del MAPE funciona (caso sintetico, NO es del set dorado y no cuenta para la metrica)", () => {
  const sintetico = { id: "sintetico", origen: { nombre: "Mendoza", lat: -32.89, lng: -68.85, pais: "Argentina" },
    destino: { nombre: "San Rafael", provincia: "Mendoza", region: "Cuyo", lat: -34.62, lng: -68.33, pais: "Argentina" },
    desde: "2027-03-24", hasta: "2027-03-28", personas: 2, transporte: "auto", alojamientoTexto: "$100.000 la noche", real: { total: 1000000 } };
  const est = estimar(sintetico);
  assert.ok(est > 0);
  assert.equal(Math.round(mape([{ ...sintetico, real: { total: est } }]) * 1000) / 1000, 0, "si lo real es igual a lo estimado el error es 0");
});

test("MAPE del total contra el set dorado no empeora mas de 2 puntos", { todo: dorado.viajes.length ? false : "sin viajes reales cargados todavia (los carga el dueño)" }, () => {
  const m = mape(dorado.viajes);
  assert.ok(m != null);
  if (!fs.existsSync(lineaBase)) { fs.writeFileSync(lineaBase, JSON.stringify({ mape: m }, null, 1) + "\n"); return; }
  const base = JSON.parse(fs.readFileSync(lineaBase, "utf8")).mape;
  assert.ok(m <= base + 2, `MAPE ${m.toFixed(1)} % vs linea base ${base.toFixed(1)} %`);
});
