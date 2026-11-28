// F0 de "numeros reales y cuentas exactas" (docs/specs/cuentas-reales.md, seccion 6). Los 7 hallazgos de aritmetica de la lectura de Opus
// se PRUEBAN antes de arreglar nada. Mientras la fase que los arregla (F1) no este mergeada, cada uno va marcado `todo`
// (corre y se ve en el informe, pero no tira abajo la CI). `CUENTAS_ESTRICTO=1 node --test tests/js/cuentas-reales.test.js`
// quita las marcas y muestra que fallan de verdad. F1 saca la marca de cada uno al arreglarlo.
const test = require("node:test");
const assert = require("node:assert/strict");
const { montar, run, norm, geoK } = require("./appmontada.js");
const { totalARS } = require("./auditor.js");

const pend = (fase) => (process.env.CUENTAS_ESTRICTO ? {} : { todo: "pendiente " + fase });
const F1 = {}; // F1 arreglo estos 7: ya no estan pendientes (`pend("F2")` para lo que quede).

const GEO = {
  [geoK("San Rafael", "Mendoza", "Cuyo")]: [-34.6177, -68.3301, "Argentina", "loc"],
  [geoK("Luján de Cuyo", "Mendoza", "Cuyo")]: [-33.0355, -68.8796, "Argentina", "loc"],
  ["o|" + norm("Mendoza, Mendoza")]: [-32.8895, -68.8458, "Argentina", "loc"],
};
const lugar = (o) => ({ kind: "place", id: "p" + Math.random().toString(36).slice(2, 8), nombre: "Cabaña", localidad: "San Rafael", provincia: "Mendoza", region: "Cuyo",
  tipo: "alojamiento", estado: "quiero", precio: "$100.000 la noche", ...o });
const plan = (o = {}) => ({ salida: "Mendoza, Mendoza", desde: "2027-03-24", hasta: "2027-03-28", monto: "", moneda: "ARS", modo: "max", personas: 2,
  transporte: "auto", horas: 7, nivel: 1, paises: ["Argentina"], zonas: [], excl: [], ...o });
function app(lugares, p) {
  const ctx = montar();
  ctx.__d = { lugares, p, geo: GEO };
  run(ctx, "S.mode='ok';S.places=__d.lugares;S.plan=Object.assign({},PLAN_DEF,__d.p);S.geo.map=__d.geo;");
  return ctx;
}
const json = (ctx, js) => JSON.parse(run(ctx, `JSON.stringify(${js})`));

// ---------- 1. evaluar con monto en USD compara pesos contra dolares ----------
test("1. evaluar: un plan en USD con monto holgado en pesos dice «entra» (hoy compara pesos contra dolares)", F1, () => {
  const base = json(app([lugar()], plan()), "evaluar()").viables[0];
  assert.ok(base && base.total > 100000, "el escenario tiene que calcular un total en ARS");
  const usd = (json(app([lugar()], plan()), "prm().usd"));
  const montoUSD = Math.ceil((base.rango.max * 1.1) / usd); // 10 % mas que el MAXIMO del rango, en dolares (desde F5 «entra» pide que entre el maximo)
  const v = json(app([lugar()], plan({ monto: String(montoUSD), moneda: "USD" })), "evaluar()").viables[0];
  assert.equal(v.entra, true, `${montoUSD} USD alcanzan para ${Math.round(base.total)} ARS`);
});

// ---------- 2, 3. precioNoche ----------
const noche = (texto, pers = 2, extra = {}) => run(app([], plan()), `precioNoche(${JSON.stringify(lugar({ precio: texto, ...extra }))},prm(),${pers})`);
test("2. precioNoche: «$80.000 la noche, fin de semana» sigue siendo 80.000 por noche (hoy lo divide por 7)", F1, () => {
  assert.equal(noche("$80.000 la noche, fin de semana"), 80000);
});
test("3. precioNoche: «$100.000 para 4» con 2 personas es 100.000 (hoy da la mitad)", F1, () => {
  assert.equal(noche("$100.000 para 4", 2), 100000);
});
test("precioNoche: guardia, «$60.000 por semana» sigue dividiendo por 7 y «por persona» multiplica", () => {
  assert.equal(Math.round(noche("$70.000 por semana", 2)), 10000);
  assert.equal(noche("$40.000 por persona", 2), 80000);
});

// ---------- 4. recPrecioLugar toma el primer numero del texto ----------
test("4. recPrecioLugar: «abre 9 a 18, $15.000» cuesta 15.000 por persona (hoy toma el 9)", F1, () => {
  const p = lugar({ tipo: "experiencia", precio: "abre 9 a 18, $15.000" });
  assert.equal(run(app([], plan()), `recPrecioLugar(${JSON.stringify(p)},prm(),2)`), 30000);
});

// ---------- 5. recomendar dice «entra» sin contar traslado ni comida ----------
test("5. recomendar: no dice «entra» si solo entra sin contar la nafta y la comida", F1, () => {
  const L = [lugar({ precio: "$150.000 la noche" })];
  const d = json(app(L, plan({ monto: "800000" })), "recomendar(S.places,S.plan,S.geo.map,Date.now(),{})").destinos[0];
  assert.ok(d, "tiene que haber un destino");
  // 4 noches x 150.000 = 600.000 < 800.000, pero traslado (~80.000) y comida (45.000 x 2 x 5 = 450.000) lo llevan a mas de 1.100.000
  assert.notEqual(d.entra, true, `costo mostrado: ${Math.round(d.costo)}`);
});

// ---------- 6. moneda de la IA distinta a la del plan ----------
test("6. la moneda de la IA distinta a la del plan no cambia «entra» (900 USD son 1,4 M ARS y el tope es 1 M)", F1, () => {
  const ctx = app([], plan({ monto: "1000000", moneda: "ARS", nivel: 0 }));
  run(ctx, `S.plan.ops=[{titulo:"IA",destino:"X",moneda:"USD",total:900,entra:true,costos:[{concepto:"todo",monto:900}],alojamientos:[],lugares:[],ruta:{ida:[],vuelta:[]},reservas:[]},null,null];`);
  const h = String(run(ctx, "opsHTML()"));
  assert.match(h, /Se pasa/, "900 USD no entran en 1.000.000 ARS");
});

// ---------- 7. precio en vivo «por persona» se cuenta como por habitacion ----------
test("7. un precio en vivo «por persona» se cuenta para el grupo (2 personas: 2 x el precio)", F1, async () => {
  const web = { resultados: [{ url: "https://turismo.sanrafael.gob.ar/cabanas", titulo: "Cabañas", resumen: "Tarifa: ARS 50.000 por persona por noche" }] };
  const red = async (u) => ({ ok: true, json: async () => (/\/api\/web$/.test(u) ? web : {}) });
  const ctx = montar(red);
  ctx.__d = { lugares: [lugar({ tipo: "experiencia", precio: "" })], p: plan({ monto: "9000000" }), geo: GEO };
  run(ctx, "S.mode='ok';S.places=__d.lugares;S.plan=Object.assign({},PLAN_DEF,__d.p);S.geo.map=__d.geo;");
  const R = json(ctx, "recomendar(S.places,S.plan,S.geo.map,Date.now(),{})");
  await run(ctx, `recRefrescar(${JSON.stringify(R.destinos)},{forzar:true})`);
  const d = json(ctx, "recomendar(S.places,S.plan,S.geo.map,Date.now(),S.rec.vivos)").destinos[0];
  assert.ok(d && d.precio, "tiene que quedar el precio leido de la web");
  assert.equal(Math.round(d.precio.noche), 100000, "50.000 por persona x 2 personas");
});

// ---------- Auditor independiente: coincide con evaluar() en el caso simple (ARS, auto, Argentina) ----------
test("auditor: recalculado por otro camino, coincide con evaluar() en ARS (linea base, tolerancia 1 ARS)", () => {
  for (const personas of [1, 2, 3, 4, 5]) for (const precio of ["$90.000 la noche", "$150.000 la noche"]) {
    const ctx = app([lugar({ precio })], plan({ personas, monto: "" }));
    const v = json(ctx, "evaluar()").viables[0];
    assert.ok(v, `sin viable con ${personas} personas`);
    const prm = json(ctx, "prm()");
    const rooms = Math.max(1, Math.ceil(personas / 2));
    const caso = { transporte: "auto", km: v.km, noches: 4, nochesDestino: v.nochesDest, nochesPaso: v.nochesPaso, personas, pais: v.pais, cruzaFrontera: false,
      precioNoche: Number(precio.replace(/\D/g, "")) * rooms };
    const a = totalARS(caso, prm);
    assert.ok(Math.abs(a.total - v.total) <= 1, `${personas} personas, ${precio}: evaluar ${Math.round(v.total)} vs auditor ${Math.round(a.total)}`);
  }
});
