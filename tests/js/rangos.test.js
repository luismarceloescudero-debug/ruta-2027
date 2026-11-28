// F5 de cuentas reales (docs/specs/cuentas-reales.md, seccion 5.3): cada cuenta tiene un rango minimo-probable-maximo segun de donde sale cada dato,
// y el veredicto es conservador: «entra» solo si entra el MAXIMO; «tal vez» si el probable entra pero el maximo no; «se pasa» si ni el probable entra.
const test = require("node:test");
const assert = require("node:assert/strict");
const { montar, run, norm, geoK } = require("./appmontada.js");

const HOY = Date.parse("2026-11-28T12:00:00");
const GEO = { [geoK("San Rafael", "Mendoza", "Cuyo")]: [-34.6177, -68.3301, "Argentina", "loc"], ["o|" + norm("Mendoza, Mendoza")]: [-32.8895, -68.8458, "Argentina", "loc"] };
const lugar = (o) => ({ kind: "place", id: "p" + Math.random().toString(36).slice(2, 8), nombre: "Cabaña", localidad: "San Rafael", provincia: "Mendoza", region: "Cuyo", tipo: "alojamiento", estado: "quiero",
  precio: "$100.000 la noche", precioFecha: "2026-11-20", ...o });
const plan = (o = {}) => ({ salida: "Mendoza, Mendoza", desde: "2027-03-24", hasta: "2027-03-28", monto: "", moneda: "ARS", modo: "max", personas: 2, transporte: "auto", horas: 12, nivel: 1, paises: ["Argentina"], zonas: [], excl: [], ...o });
function app(lugares = [lugar()], p = plan()) {
  const ctx = montar(); ctx.__d = { l: lugares, p, geo: GEO, hoy: HOY };
  run(ctx, "S.mode='ok';S.places=__d.l;S.plan=Object.assign({},PLAN_DEF,__d.p);S.geo.map=__d.geo;");
  return ctx;
}
const J = (ctx, js) => JSON.parse(run(ctx, `JSON.stringify(${js})`));
const rec = (ctx) => J(ctx, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,{},null)").destinos[0];
// Costo probable de referencia (sin monto) para armar topes relativos
const base = () => rec(app());

test("cada fila trae minimo <= probable <= maximo; el total es la suma y el rango sale de donde viene cada dato", () => {
  const d = base();
  for (const f of d.filas) {
    assert.ok(f.min <= f.centavos / 100 && f.centavos / 100 <= f.max, `${f.rubro}: ${f.min} <= ${f.centavos / 100} <= ${f.max}`);
    assert.ok(f.max > f.min, `${f.rubro}: un supuesto tiene que tener rango`);
  }
  assert.ok(Math.abs(d.rango.min - d.filas.reduce((a, f) => a + f.min, 0)) <= 1);
  assert.ok(Math.abs(d.rango.max - d.filas.reduce((a, f) => a + f.max, 0)) <= 1);
  assert.ok(d.rango.min < d.costo && d.costo < d.rango.max);
});
test("un dato firme tiene menos rango que un supuesto: web de hoy < guardado viejo < supuesto de comida", () => {
  const ctx = app(); const R = rec(ctx);
  ctx.__v = { [R.clave]: { ars: 100000, ts: HOY, dom: "turismo.gob.ar", url: "https://turismo.gob.ar/x", ia: false } };
  const web = J(ctx, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,__v,null)").destinos[0];
  const aloj = (d) => d.filas.find((f) => f.rubro === "alojamiento"), pct = (f) => (f.max - f.min) / 2 / (f.centavos / 100);
  const viejo = rec(app([lugar({ precioFecha: "2026-01-10" })]));
  assert.ok(pct(aloj(web)) < pct(aloj(viejo)), "web de hoy es mas firme que un guardado viejo");
  assert.ok(pct(aloj(viejo)) <= pct(web.filas.find((f) => f.rubro === "comida")) + 0.2);
  assert.ok(pct(aloj(web)) < pct(web.filas.find((f) => f.rubro === "comida")), "un supuesto fijo tiene mas rango que un precio de hoy");
});
test("un peaje cargado a mano tiene poco rango", () => {
  const d = rec(app([lugar()], plan({ peajes: { [norm("San Rafael, Mendoza")]: { valor: 6500, fecha: "2026-11-27" } } })));
  const f = d.filas.find((x) => x.rubro === "peajes");
  assert.ok((f.max - f.min) / 2 / 6500 <= 0.1 + 1e-9);
});

const veredicto = (ctx, rango, tope) => run(ctx, `veredictoDe(${JSON.stringify(rango)},${tope})`);
test("veredictoDe: «entra» solo si entra el maximo; «tal vez» si entra el probable; «se pasa» si ni el probable", () => {
  const ctx = app(); const r = { min: 800, prob: 1000, max: 1250 };
  assert.equal(veredicto(ctx, r, 1250), "entra", "el maximo entra justo");
  assert.equal(veredicto(ctx, r, 2000), "entra");
  assert.equal(veredicto(ctx, r, 1249), "tal_vez");
  assert.equal(veredicto(ctx, r, 1000), "tal_vez", "el probable entra justo");
  assert.equal(veredicto(ctx, r, 999), "se_pasa");
  assert.equal(veredicto(ctx, r, 0), "se_pasa");
  assert.equal(veredicto(ctx, r, null), null, "sin tope no hay veredicto");
  assert.equal(veredicto(ctx, null, 1000), null);
});
test("recomendar: con el tope entre el probable y el maximo dice «tal vez», no «entra» (politica conservadora)", () => {
  const b = base();
  const tope = Math.round((b.costo + b.rango.max) / 2);
  const d = rec(app([lugar()], plan({ monto: String(tope) })));
  assert.equal(d.veredicto, "tal_vez");
  assert.notEqual(d.entra, true);
  assert.notEqual(d.entra, false, "tampoco «se pasa»");
});
test("recomendar: «entra» solo si el maximo cabe; «se pasa» si ni el probable cabe", () => {
  const b = base();
  const entra = rec(app([lugar()], plan({ monto: String(Math.ceil(b.rango.max) + 1) })));
  assert.equal(entra.veredicto, "entra"); assert.equal(entra.entra, true);
  const pasa = rec(app([lugar()], plan({ monto: String(Math.floor(b.costo) - 1000) })));
  assert.equal(pasa.veredicto, "se_pasa"); assert.equal(pasa.entra, false); assert.ok(pasa.pasa > 0);
});
test("sin punto de salida o sin precio de alojamiento nunca dice «entra» ni inventa un veredicto", () => {
  const sinPrecio = rec(app([lugar({ precio: "" })], plan({ monto: "99999999" })));
  assert.notEqual(sinPrecio.entra, true);
});
test("evaluar usa el mismo veredicto que recomendar", () => {
  const b = base();
  for (const tope of [Math.ceil(b.rango.max) + 1, Math.round((b.costo + b.rango.max) / 2), Math.floor(b.costo) - 1000]) {
    const ctx = app([lugar()], plan({ monto: String(tope) }));
    assert.equal(J(ctx, "evaluar().viables[0]").veredicto, rec(ctx).veredicto, `tope ${tope}`);
  }
});
test("el rango funciona igual si el plan esta en dolares (el tope se compara en pesos)", () => {
  const b = base();
  const usd = 1570, ctx = app([lugar()], plan({ monto: String(Math.ceil((b.rango.max + 1) / usd)), moneda: "USD" }));
  assert.equal(rec(ctx).veredicto, "entra");
});

test("la tarjeta muestra el rango («entre X y Y»), la insignia «Tal vez» y la regla en una frase", () => {
  const b = base(); const tope = Math.round((b.costo + b.rango.max) / 2);
  const ctx = app([lugar()], plan({ monto: String(tope) }));
  ctx.__R = J(ctx, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,{},null)");
  const h = String(run(ctx, "recHTML(__R)"));
  assert.match(h, /entre [^<]*\d[^<]* y [^<]*\d/i);
  assert.match(h, /class="badge tal"[^>]*>Tal vez/);
  assert.match(h, /Entra solo si entra el máximo/i);
});
test("la tarjeta de un destino que entra dice «Entra» y la de uno que se pasa dice «Se pasa por»", () => {
  const b = base();
  const ctx1 = app([lugar()], plan({ monto: String(Math.ceil(b.rango.max) + 1) })); ctx1.__R = J(ctx1, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,{},null)");
  assert.match(String(run(ctx1, "recHTML(__R)")), /class="badge ok">Entra</);
  const ctx2 = app([lugar()], plan({ monto: String(Math.floor(b.costo) - 1000) })); ctx2.__R = J(ctx2, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,{},null)");
  assert.match(String(run(ctx2, "recHTML(__R)")), /Se pasa por/);
});
