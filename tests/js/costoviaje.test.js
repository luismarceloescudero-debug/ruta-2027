// F2 de cuentas reales (docs/specs/cuentas-reales.md): UNA sola cuenta de costo, en centavos enteros, con filas {rubro, cant, unidad, precio, origen, fecha}.
// El auditor independiente (tests/js/auditor.js, otro camino) tiene que coincidir en 10.000 casos aleatorios con tolerancia de 1 ARS.
const test = require("node:test");
const assert = require("node:assert/strict");
const { montar, run, src } = require("./appmontada.js");
const { totalARS } = require("./auditor.js");

const ctx = montar();
const PRM = JSON.parse(run(ctx, "JSON.stringify(PRM_DEF)"));
ctx.__p = PRM;
const costo = (plan, dest) => { ctx.__a = { plan, dest }; return JSON.parse(run(ctx, "JSON.stringify(costoViaje(__a.plan,__a.dest,__p))")); };

// Generador con semilla (determinista): el mismo resultado en cada corrida.
function prng(semilla) { let a = semilla >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const elegir = (r, xs) => xs[Math.floor(r() * xs.length)];
function caso(r) {
  const noches = 1 + Math.floor(r() * 14), nochesPaso = r() < 0.3 ? Math.floor(r() * 3) : 0;
  return { transporte: elegir(r, ["auto", "micro", "avion"]), km: Math.round(r() * 3000 * 10) / 10, noches, nochesDestino: Math.max(0, noches - 2 * nochesPaso), nochesPaso,
    personas: 1 + Math.floor(r() * 8), pais: elegir(r, ["Argentina", "Chile", "Brasil"]), cruzaFrontera: r() < 0.3,
    precioNoche: r() < 0.15 ? 0 : Math.round(8000 + r() * 400000), actividades: r() < 0.4 ? Math.round(r() * 200000) : 0 };
}
const aPlanDest = (c) => ({ plan: { transporte: c.transporte, pers: c.personas, noches: c.noches },
  dest: { km: c.km, pais: c.pais, cruza: c.cruzaFrontera, nochesDest: c.nochesDestino, nochesPaso: c.nochesPaso, precioNoche: c.precioNoche || null, acts: c.actividades } });

test("costoViaje devuelve filas con rubro, cant, unidad, precio, origen y fecha, y el total son centavos enteros", () => {
  const { plan, dest } = aPlanDest({ transporte: "auto", km: 400, noches: 4, nochesDestino: 4, nochesPaso: 0, personas: 2, pais: "Argentina", cruzaFrontera: false, precioNoche: 150000, actividades: 30000 });
  const c = costo(plan, dest);
  assert.ok(Number.isInteger(c.centavos), "centavos enteros");
  assert.equal(c.centavos, c.filas.reduce((a, f) => a + f.centavos, 0), "el total es la suma exacta de las filas");
  for (const f of c.filas) {
    for (const k of ["rubro", "cant", "unidad", "precio", "origen", "fecha", "grupo", "centavos"]) assert.ok(f[k] !== undefined && f[k] !== null, `${f.rubro}: falta ${k}`);
    assert.ok(Number.isInteger(f.centavos));
    assert.ok(["supuesto", "guardado", "web", "oficial", "cotizacion", "ia"].includes(f.origen), `${f.rubro}: origen ${f.origen}`);
  }
  assert.deepEqual(c.filas.map((f) => f.rubro).sort(), ["actividades", "alojamiento", "comida", "nafta"], "sin peaje cargado no hay fila de peajes");
});

test("el auditor independiente coincide en 10.000 casos aleatorios (tolerancia 1 ARS)", () => {
  const r = prng(20271);
  let peor = 0;
  for (let i = 0; i < 10000; i++) {
    const c = caso(r), { plan, dest } = aPlanDest(c);
    const mio = costo(plan, dest).centavos / 100, otro = totalARS(c, PRM).total;
    peor = Math.max(peor, Math.abs(mio - otro));
    assert.ok(Math.abs(mio - otro) <= 1, `caso ${i}: costoViaje ${mio} vs auditor ${otro} ${JSON.stringify(c)}`);
  }
  assert.ok(peor <= 1);
});

test("propiedades: mas noches nunca baja el total; mas personas nunca baja la comida; el orden de las filas no cambia el total", () => {
  const r = prng(7);
  for (let i = 0; i < 300; i++) {
    const c = caso(r), { plan, dest } = aPlanDest(c);
    const base = costo(plan, dest);
    const mas = costo({ ...plan, noches: plan.noches + 1 }, { ...dest, nochesDest: dest.nochesDest + 1 });
    assert.ok(mas.centavos >= base.centavos, "mas noches no baja el total");
    const comida = (x) => x.filas.filter((f) => f.rubro === "comida").reduce((a, f) => a + f.centavos, 0);
    assert.ok(comida(costo({ ...plan, pers: plan.pers + 1 }, dest)) >= comida(base), "mas personas no baja la comida");
    assert.equal(base.filas.slice().reverse().reduce((a, f) => a + f.centavos, 0), base.centavos);
  }
});

test("sin precio de alojamiento no hay fila de alojamiento (nunca un 0 inventado) y sin km no hay traslado", () => {
  const sin = costo({ transporte: "auto", pers: 2, noches: 3 }, { km: 200, pais: "Argentina", nochesDest: 3, precioNoche: null });
  assert.ok(!sin.filas.some((f) => f.rubro === "alojamiento"));
  const sinKm = costo({ transporte: "auto", pers: 2, noches: 3 }, { km: null, pais: "Argentina", nochesDest: 3, precioNoche: 100000 });
  assert.ok(!sinKm.filas.some((f) => ["nafta", "micro", "avion"].includes(f.rubro)));
  assert.equal(sinKm.sinTraslado, true);
});

test("una sola cuenta: evaluar, recomendar y ajusteViaje usan costoViaje / COSTO_KM, sin repetir la formula de nafta", () => {
  const formula = src.match(/consumoRuta\/100/g) || [];
  assert.equal(formula.length, 1, `consumoRuta/100 aparece ${formula.length} veces; tiene que estar solo en COSTO_KM (los litros salen de litrosViaje)`);
  assert.equal((src.match(/litrosViaje\(/g) || []).length, 1, "litrosViaje se usa una sola vez, dentro de costoViaje");
  assert.match(src, /const litrosViaje=/, "y se define una sola vez");
  assert.match(src, /COSTO_KM\(r\)/, "ajusteViaje usa COSTO_KM");
  assert.ok((src.match(/costoViaje\(/g) || []).length >= 3, "evaluar y recomendar llaman a costoViaje");
});

test("recomendar y evaluar dan el mismo costo para el mismo viaje (una sola cuenta)", () => {
  const { geoK, norm } = require("./appmontada.js");
  const GEO = { [geoK("San Rafael", "Mendoza", "Cuyo")]: [-34.6177, -68.3301, "Argentina", "loc"], ["o|" + norm("Mendoza, Mendoza")]: [-32.8895, -68.8458, "Argentina", "loc"] };
  const a = { kind: "place", id: "p1", nombre: "Cabaña", localidad: "San Rafael", provincia: "Mendoza", region: "Cuyo", tipo: "alojamiento", estado: "quiero", precio: "$150.000 la noche" };
  const x = montar();
  x.__d = { l: [a], geo: GEO, p: { salida: "Mendoza, Mendoza", desde: "2027-03-24", hasta: "2027-03-28", monto: "9999999", moneda: "ARS", modo: "max", personas: 2, transporte: "auto", horas: 12, nivel: 1, paises: ["Argentina"], zonas: [], excl: [] } };
  run(x, "S.mode='ok';S.places=__d.l;S.plan=Object.assign({},PLAN_DEF,__d.p);S.geo.map=__d.geo;");
  const ev = JSON.parse(run(x, "JSON.stringify(evaluar().viables[0])")), rc = JSON.parse(run(x, "JSON.stringify(recomendar(S.places,S.plan,S.geo.map,Date.now(),{}).destinos[0])"));
  assert.ok(Math.abs(ev.total - rc.costo) <= 1, `evaluar ${Math.round(ev.total)} vs recomendar ${Math.round(rc.costo)}`);
});
