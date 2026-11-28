// F6 ampliada de cuentas reales (docs/specs/cuentas-reales.md, seccion 11): perfil del vehiculo (consumo en ruta y en ciudad, tanque), nafta en LITROS
// y peajes como valor manual por destino (editable, recalcula, sin dato = "sin peajes conocidos", nunca un 0 inventado).
const test = require("node:test");
const assert = require("node:assert/strict");
const { montar, run, norm, geoK } = require("./appmontada.js");
const { totalARS } = require("./auditor.js");

const VENENO = `"><img src=x onerror=alert(1)><b id=pwn>`;
const PELIGRO = /<img src=x|<b id=pwn|"><img/;
const HOY = Date.parse("2026-11-28T12:00:00");
const GEO = { [geoK("San Rafael", "Mendoza", "Cuyo")]: [-34.6177, -68.3301, "Argentina", "loc"], ["o|" + norm("Mendoza, Mendoza")]: [-32.8895, -68.8458, "Argentina", "loc"] };
const lugar = (o) => ({ kind: "place", id: "p" + Math.random().toString(36).slice(2, 8), nombre: "Cabaña", localidad: "San Rafael", provincia: "Mendoza", region: "Cuyo", tipo: "alojamiento", estado: "quiero",
  precio: "$100.000 la noche", precioFecha: "2026-11-20", ...o });
const plan = (o = {}) => ({ salida: "Mendoza, Mendoza", desde: "2027-03-24", hasta: "2027-03-28", monto: "9999999", moneda: "ARS", modo: "max", personas: 2, transporte: "auto", horas: 12, nivel: 1, paises: ["Argentina"], zonas: [], excl: [], ...o });
function app(lugares = [lugar()], p = plan()) {
  const ctx = montar();
  ctx.__d = { l: lugares, p, geo: GEO, hoy: HOY };
  run(ctx, "S.mode='ok';S.places=__d.l;S.plan=Object.assign({},PLAN_DEF,__d.p);S.geo.map=__d.geo;");
  return ctx;
}
const J = (ctx, js) => JSON.parse(run(ctx, `JSON.stringify(${js})`));
const rec = (ctx) => J(ctx, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,{},null)").destinos[0];

test("el perfil de partida es el del dueño: 7 L/100 en ruta, 10 en ciudad, tanque de 50 L; ya no hay consumo unico ni peaje plano", () => {
  const r = J(app(), "PRM_DEF");
  assert.equal(r.consumoRuta, 7); assert.equal(r.consumoCiudad, 10); assert.equal(r.tanque, 50);
  assert.equal(r.consumo, undefined, "el consumo unico se reemplaza");
  assert.equal(r.peaje, undefined, "adios al peaje plano de $1.500 cada 100 km");
});
test("un plan viejo con prm.consumo sigue andando: ese valor sirve para ruta y ciudad hasta que se carguen los dos", () => {
  const a = J(app([], plan({ prm: { consumo: 9 } })), "prm()");
  assert.equal(a.consumoRuta, 9); assert.equal(a.consumoCiudad, 9);
  const b = J(app([], plan({ prm: { consumo: 9, consumoRuta: 6 } })), "prm()");
  assert.equal(b.consumoRuta, 6, "lo explicito gana"); assert.equal(b.consumoCiudad, 9);
  const c = J(app([], plan({ prm: { consumo: "x" } })), "prm()");
  assert.equal(c.consumoRuta, 7, "un valor roto no pisa el de partida");
});

const costo = (ctx, p, d) => { ctx.__a = { p, d }; return J(ctx, "costoViaje(__a.p,__a.d,prm())"); };
test("la nafta se cuenta en LITROS: ida y vuelta en ruta + 40 km por dia de destino en ciudad", () => {
  const c = costo(app(), { transporte: "auto", pers: 2, noches: 4 }, { km: 247, pais: "Argentina", nochesDest: 4, precioNoche: 100000 });
  const litros = (2 * 247 * 7 + 40 * 3 * 10) / 100; // 34,58 + 12 = 46,58
  const f = c.filas.find((x) => x.rubro === "nafta");
  assert.ok(Math.abs(f.cant - litros) < 1e-9, `litros ${f.cant}`);
  assert.equal(f.unidad, "litro");
  assert.ok(Math.abs(c.litros - litros) < 1e-9);
  assert.ok(Math.abs(c.autonomiaKm - (50 / 7) * 100) < 1e-6);
  assert.ok(Math.abs(c.tanques - litros / 50) < 1e-9);
});
test("el perfil editable cambia el total: mas consumo, mas litros y mas plata", () => {
  const base = costo(app(), { transporte: "auto", pers: 2, noches: 4 }, { km: 247, pais: "Argentina", nochesDest: 4, precioNoche: 100000 });
  const gastador = costo(app([], plan({ prm: { consumoRuta: 12, consumoCiudad: 16 } })), { transporte: "auto", pers: 2, noches: 4 }, { km: 247, pais: "Argentina", nochesDest: 4, precioNoche: 100000 });
  assert.ok(gastador.litros > base.litros && gastador.centavos > base.centavos);
});
test("sin peajes cargados no hay fila de peajes ni un 0 inventado, y se avisa", () => {
  const c = costo(app(), { transporte: "auto", pers: 2, noches: 4 }, { km: 247, pais: "Argentina", nochesDest: 4, precioNoche: 100000 });
  assert.ok(!c.filas.some((f) => f.rubro === "peajes"));
  assert.equal(c.sinPeajes, true);
});
test("un peaje cargado a mano entra como fila con su origen «manual» y su fecha", () => {
  const c = costo(app(), { transporte: "auto", pers: 2, noches: 4 }, { km: 247, pais: "Argentina", nochesDest: 4, precioNoche: 100000, peajes: { valor: 6000, fecha: "2026-11-27" } });
  const f = c.filas.find((x) => x.rubro === "peajes");
  assert.equal(f.centavos, 600000); assert.equal(f.origen, "manual"); assert.equal(f.fecha, "2026-11-27"); assert.equal(f.grupo, "traslado");
  assert.ok(!c.sinPeajes);
  const cero = costo(app(), { transporte: "auto", pers: 2, noches: 4 }, { km: 247, pais: "Argentina", nochesDest: 4, precioNoche: 100000, peajes: { valor: 0, fecha: "2026-11-27" } });
  assert.ok(!cero.filas.some((x) => x.rubro === "peajes"), "un 0 no es un peaje");
});
test("semaforo del valor manual: reciente verde, de meses amarillo, viejo o sin fecha rojo", () => {
  const ctx = app();
  const s = (f) => run(ctx, `semaforo("manual",${JSON.stringify(f)},__d.hoy,false)`);
  assert.equal(s("2026-11-01"), "verde"); assert.equal(s("2026-06-01"), "amarillo"); assert.equal(s("2025-01-01"), "rojo"); assert.equal(s(""), "rojo");
});

test("recomendar suma el peaje del destino y al editarlo recalcula", () => {
  const sin = rec(app());
  const ctx = app([lugar()], plan({ peajes: { [norm("San Rafael, Mendoza")]: { valor: 8000, fecha: "2026-11-27" } } }));
  const con = rec(ctx);
  assert.ok(Math.abs(con.costo - sin.costo - 8000) <= 1, `diferencia ${con.costo - sin.costo}`);
  assert.equal(con.filas.find((f) => f.rubro === "peajes").origen, "manual");
  run(ctx, `S.plan.peajes[${JSON.stringify(norm("San Rafael, Mendoza"))}].valor=12000`);
  assert.ok(Math.abs(rec(ctx).costo - sin.costo - 12000) <= 1);
});
test("evaluar y recomendar siguen dando el mismo costo con peaje cargado (una sola cuenta)", () => {
  const ctx = app([lugar()], plan({ peajes: { [norm("San Rafael, Mendoza")]: { valor: 8000, fecha: "2026-11-27" } } }));
  const ev = J(ctx, "evaluar().viables[0]");
  assert.ok(Math.abs(ev.total - rec(ctx).costo) <= 1);
});
test("recPeaje guarda, corrige y borra el valor de un destino; ignora lo invalido", () => {
  const ctx = app();
  const k = norm("San Rafael, Mendoza");
  run(ctx, `recPeaje(${JSON.stringify(k)},"6.500")`);
  assert.equal(run(ctx, `S.plan.peajes[${JSON.stringify(k)}].valor`), 6500);
  assert.match(run(ctx, `S.plan.peajes[${JSON.stringify(k)}].fecha`), /^\d{4}-\d{2}-\d{2}$/);
  run(ctx, `recPeaje(${JSON.stringify(k)},"-5")`);
  assert.equal(run(ctx, `S.plan.peajes[${JSON.stringify(k)}].valor`), 6500, "un negativo no pisa");
  run(ctx, `recPeaje(${JSON.stringify(k)},"abc")`);
  assert.equal(run(ctx, `S.plan.peajes[${JSON.stringify(k)}].valor`), 6500);
  run(ctx, `recPeaje(${JSON.stringify(k)},"")`);
  assert.equal(run(ctx, `S.plan.peajes[${JSON.stringify(k)}]`), undefined, "vacio borra");
  run(ctx, `recPeaje("__proto__","5000")`);
  assert.equal(run(ctx, "({}).valor"), undefined, "no contamina Object.prototype");
});

test("la tarjeta muestra los litros, el tanque, el vehiculo y «sin peajes conocidos» con su campo para cargarlo", () => {
  const ctx = app([lugar()], plan({ vehiculo: "Peugeot 207 Compact XS 1.4" }));
  ctx.__R = J(ctx, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,{},null)");
  const h = String(run(ctx, "recHTML(__R)"));
  assert.match(h, /\d+(,\d+)? L/, "litros a la vista");
  assert.match(h, /tanque/i);
  assert.match(h, /Peugeot 207 Compact XS 1\.4/);
  assert.match(h, /sin peajes conocidos/i);
  assert.match(h, /data-peaje="san rafael, mendoza"/);
});
test("la tarjeta con un peaje cargado lo muestra como fila «manual» con su fecha", () => {
  const ctx = app([lugar()], plan({ peajes: { [norm("San Rafael, Mendoza")]: { valor: 8000, fecha: "2026-11-27" } } }));
  ctx.__R = J(ctx, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,{},null)");
  const h = String(run(ctx, "recHTML(__R)"));
  assert.match(h, /data-rubro="peajes"/); assert.match(h, /cargado por vos/i); assert.match(h, /27\/11/);
  assert.doesNotMatch(h, /sin peajes conocidos/i);
});
test("veneno: el nombre del vehiculo y las notas del peaje no dejan pasar HTML", () => {
  const ctx = app([lugar()], plan({ vehiculo: VENENO, peajes: { [norm("San Rafael, Mendoza")]: { valor: 8000, fecha: "2026-11-27", nota: VENENO } } }));
  ctx.__R = J(ctx, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,{},null)");
  assert.doesNotMatch(String(run(ctx, "recHTML(__R)")), PELIGRO);
  assert.doesNotMatch(String(run(ctx, "viewPlanear()")), PELIGRO);
});

test("auditor independiente: coincide con costoViaje con litros en ruta y ciudad y con peajes manuales", () => {
  const ctx = app();
  const PRM = J(ctx, "prm()");
  let n = 0;
  for (const km of [30, 247, 800, 2100]) for (const noches of [1, 4, 10]) for (const personas of [1, 2, 5]) for (const peajes of [0, 6500]) {
    const caso = { transporte: "auto", km, noches, nochesDestino: noches, nochesPaso: 0, personas, pais: "Argentina", cruzaFrontera: false, precioNoche: 90000, actividades: 0, peajes };
    const mio = costo(ctx, { transporte: "auto", pers: personas, noches }, { km, pais: "Argentina", nochesDest: noches, precioNoche: 90000, ...(peajes ? { peajes: { valor: peajes, fecha: "2026-11-27" } } : {}) }).centavos / 100;
    const otro = totalARS(caso, PRM).total;
    assert.ok(Math.abs(mio - otro) <= 1, `${JSON.stringify(caso)}: ${mio} vs ${otro}`); n++;
  }
  assert.equal(n, 72);
});

test("al guardar un peaje el desplegable de ese destino queda abierto (no se cierra al recalcular)", () => {
  const ctx = app();
  const k = norm("San Rafael, Mendoza");
  ctx.__R = J(ctx, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,{},null)");
  assert.doesNotMatch(String(run(ctx, "recHTML(__R)")), /<details class="rc-det" data-k="san rafael, mendoza" open/);
  run(ctx, `recPeaje(${JSON.stringify(k)},"6500")`);
  ctx.__R = J(ctx, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,{},null)");
  assert.match(String(run(ctx, "recHTML(__R)")), /<details class="rc-det" data-k="san rafael, mendoza" open/);
});
