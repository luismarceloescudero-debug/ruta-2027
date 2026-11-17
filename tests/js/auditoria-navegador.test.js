const test = require("node:test");
const assert = require("node:assert");
const { cargar, declaracion } = require("./cargar.js");

const base = ["esc", "safeUrl", "gmSearch", "enc", "sanearDetalle", "servHTML", "coherenciaRuta", "restaurarIA", "RUTA_IA", "clon", "iaDe", "msgIA", "totFilas", "money"];
const enc = encodeURIComponent;
const G = (x = {}) => ({ enc, S: { plan: { ops: [] } }, ...x });

test("servHTML tolera detalle raro de la IA", () => {
  const { servHTML, sanearDetalle } = cargar(base, G());
  const raro = { servicios: [null, "x", { tramo: null, combustible: "texto", paradores: [1, "P<b>"], horas: "abc" }], puntos: [null, 3], consejos: 5 };
  const h = servHTML(raro);
  assert.ok(h.includes("texto") && h.includes("P&lt;b&gt;") && !h.includes("<b>P"));
  assert.doesNotThrow(() => servHTML(null));
  assert.doesNotThrow(() => servHTML({ servicios: "x" }));
  assert.equal(sanearDetalle("x"), null);
  const d = sanearDetalle(raro);
  assert.equal(d.servicios.length, 1);
  assert.deepEqual(d.servicios[0].combustible, ["texto"]);
  assert.deepEqual(d.puntos, []);
});

test("coherenciaRuta: seleccion a medias vuelve a lo de la IA", () => {
  const { coherenciaRuta } = cargar(base, G());
  const a = { rutaSel: { ida: "chile", vuelta: "principal" }, total: 5, costos: [{ monto: 5 }], rutaInfo: {}, _ia: { v: { total: 9, costos: [{ monto: 9 }] }, no: [] } };
  coherenciaRuta(a);
  assert.equal(a.rutaSel, undefined);
  assert.equal(a.total, 9);
  // aplicada y coherente: no se toca
  const b = { rutaSel: { ida: "chile" }, rutaAplic: JSON.stringify({ ida: "chile" }), notaRuta: "n", total: 5, _ia: { v: { total: 9 }, no: [] } };
  coherenciaRuta(b); assert.equal(b.total, 5);
  // eligio otra mientras la anterior estaba aplicada: incoherente
  const c = { rutaSel: { ida: "directa" }, rutaAplic: JSON.stringify({ ida: "chile" }), notaRuta: "n", total: 5, _ia: { v: { total: 9 }, no: [] } };
  coherenciaRuta(c); assert.equal(c.total, 9); assert.equal(c.rutaSel, undefined);
  // dato viejo ya aplicado (sin rutaAplic pero con nota): se respeta
  const d = { rutaSel: { ida: "chile" }, notaRuta: "n", total: 5 };
  coherenciaRuta(d); assert.equal(d.total, 5);
});

test("totFilas suma las filas redondeadas como se muestran", () => {
  const { totFilas } = cargar(base, G());
  assert.equal(totFilas([{ monto: 100.4 }, { monto: 100.4 }, { monto: 100.4 }], 0), 300);
  assert.equal(totFilas([{ monto: 10.5 }, { monto: -2.5, ajuste: true }], 0), 8);
  assert.equal(totFilas([], 77), 77);
});

test("detalle sin IA avisa que la IA no esta activa; tope_diario se distingue", async () => {
  const S = { sample: null, plan: { ops: [{ ruta: { ida: [{ lugar: "a" }] } }], detLoading: false } };
  const g = G({ S, render() {}, savePlan() {} });
  const { detalle, msgIA } = cargar(["detalle", "sanearDetalle", "msgIA"], g);
  await detalle(0);
  assert.equal(S.plan.err, msgIA("ia_no_autorizada"));
  S.sample = { json: async () => { throw { code: "tope_diario" }; } };
  await detalle(0);
  assert.equal(S.plan.err, msgIA("tope_diario"));
});

test("genLevel conserva la opcion anterior si la IA falla", async () => {
  const prev = { titulo: "vieja" };
  const S = { sample: { json: async () => { throw { code: "rate_limited" }; } }, plan: { ops: [null, prev, null], lv: [false, false, false] } };
  const g = G({ S, render() {}, savePlan() {}, levelPrompt: () => "p", setTimeout });
  const { genLevel } = cargar(["genLevel", "runLevel", "msgIA"], g);
  await genLevel(1, true);
  assert.equal(S.plan.ops[1], prev);
  assert.ok(S.plan.err.includes("anterior"));
});

test("el codigo usa personas del viaje y las guarda", () => {
  const fs = require("node:fs"), t = fs.readFileSync(require("node:path").join(__dirname, "..", "..", "index.html"), "utf8");
  assert.ok(t.includes("pers:Math.max(1,+t.personas||2)"));
  assert.ok(/personas:P\.personas\|\|2/.test(t));
});
