// M7 (Fase B de la auditoria, docs/auditoria/mapa-cifras.md): las 14 cifras marcadas ROJO se prueban TAL COMO SE VEN en pantalla.
// Cada test arma la vista real (rankHTML, viewPlanear, opsHTML, precioHTML, rutaHTML, gastosHTML), lee la cifra del HTML y la compara con
// un oraculo calculado aparte en el propio test (haversine propio, sumas a mano), no con el valor interno de la funcion que la calcula.
const test = require("node:test");
const assert = require("node:assert/strict");
const { montar, run, norm, geoK } = require("./appmontada.js");

const sinTags = (h) => String(h).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
const num = (s) => Number(String(s).replace(/\D/g, ""));
const miles = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
// Oraculo de distancia: haversine escrito de nuevo (no se usa hav() de la app).
function distKm(a, b) {
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
const MENDOZA = [-32.8895, -68.8458], SANRAFAEL = [-34.6177, -68.3301], TUPUNGATO = [-33.3667, -69.1456], LUJAN = [-33.0355, -68.8796];
const GEO = {
  ["o|" + norm("Mendoza, Mendoza")]: [...MENDOZA, "Argentina", "loc"],
  [geoK("San Rafael", "Mendoza", "Cuyo")]: [...SANRAFAEL, "Argentina", "loc"],
  [geoK("Tupungato", "Mendoza", "Cuyo")]: [...TUPUNGATO, "Argentina", "loc"],
  [geoK("Luján de Cuyo", "Mendoza", "Cuyo")]: [...LUJAN, "Argentina", "loc"],
};
let n = 0;
const L = (o) => ({ kind: "place", id: "p" + ++n, nombre: "Lugar " + n, localidad: "San Rafael", provincia: "Mendoza", region: "Cuyo", tipo: "experiencia", estado: "quiero", ...o });
const ALOJ = (precio, o = {}) => L({ tipo: "alojamiento", nombre: "Cabana " + n, precio, ...o });
const PLAN = (o = {}) => ({ salida: "Mendoza, Mendoza", desde: "2027-03-24", hasta: "2027-03-28", monto: "800000", moneda: "ARS", modo: "max",
  personas: 2, transporte: "auto", horas: 7, nivel: 1, paises: ["Argentina"], zonas: [], excl: [], ...o });
function app(places, plan = PLAN()) {
  const ctx = montar();
  ctx.__d = { places, plan };
  run(ctx, "S.mode='ok';S.places=__d.places;S.plan=Object.assign({},PLAN_DEF,__d.plan);S.geo.map=" + JSON.stringify(GEO) + ";");
  return ctx;
}
const lugaresSR = () => [ALOJ("$100.000 la noche"), L({}), L({}), L({ localidad: "Tupungato" })];

// ---------------------------------------------------------------- filas 9, 10, 11, 17, 18: tarjeta «rinde mas»
test("filas 9 y 10: «N km» y «X h de manejo» salen de la distancia en linea recta x 1,25 y de 75 km/h", () => {
  const ctx = app(lugaresSR());
  const t = sinTags(run(ctx, "rankHTML()"));
  const km = distKm(MENDOZA, SANRAFAEL) * 1.25, horas = km / 75;
  assert.ok(t.includes(`Argentina, ${Math.round(km)} km`), `km esperado ${Math.round(km)} en: ${t.slice(0, 400)}`);
  const hTxt = horas.toLocaleString("es-AR", { maximumFractionDigits: 1 });
  assert.ok(t.includes(`${hTxt} h de manejo`), `horas esperadas ${hTxt}`);
});
test("filas 10 y 11: «X de D dias alla» y «N noches de paso» con tope de 2 h por dia de manejo", () => {
  // 8 noches, D=9. Horas ida = 237/75 = 3,2 > tope 2: dias de viaje por tramo = ceil(3,2/2) = 2, noches de paso por tramo = 1.
  const ctx = app(lugaresSR(), PLAN({ desde: "2027-03-20", hasta: "2027-03-28", horas: 2 }));
  const t = sinTags(run(ctx, "rankHTML()"));
  const horas = (distKm(MENDOZA, SANRAFAEL) * 1.25) / 75, tope = 2, D = 9;
  const tramo = Math.ceil(horas / tope), pasoPorTramo = tramo - 1;
  assert.ok(t.includes(`${D - 2 * tramo} de ${D} días allá`), `esperaba ${D - 2 * tramo} de ${D} dias en: ${t.slice(0, 500)}`);
  assert.ok(t.includes(`con ${2 * pasoPorTramo} noches de paso`), "noches de paso (ida + vuelta)");
});
test("filas 11 y 17: sin paso no hay leyenda de noches de paso; «por dia alla» = total / dias en destino", () => {
  const ctx = app(lugaresSR());
  const t = sinTags(run(ctx, "rankHTML()"));
  assert.doesNotMatch(t, /noches de paso/);
  const total = num(/Total[^A-Z]*?ARS ([\d.]+)/.exec(t)[1]);
  const horas = (distKm(MENDOZA, SANRAFAEL) * 1.25) / 75;
  const leg = horas <= 3 ? 0.25 : 0.5; // 3,2 h: medio dia por tramo
  const dias = 5 - 2 * leg;
  assert.ok(t.includes(`${dias} de 5 días allá`));
  const porDia = /ARS ([\d.]+) por día allá/.exec(t);
  assert.ok(porDia, "falta «por dia alla»");
  assert.equal(num(porDia[1]), Math.round(total / dias));
});
test("fila 18: «N lugares guardados a menos de 1 h» cuenta los que estan a 60 km o menos en linea recta", () => {
  const ps = lugaresSR(); // 3 en San Rafael (0 km) + 1 en Tupungato (lejos)
  const ctx = app(ps);
  const t = sinTags(run(ctx, "rankHTML()"));
  const esperado = ps.filter((p) => distKm(SANRAFAEL, { "San Rafael": SANRAFAEL, Tupungato: TUPUNGATO }[p.localidad]) <= 60).length;
  assert.equal(esperado, 3);
  assert.ok(t.includes(`${esperado} lugares guardados a menos de 1 h`), t.slice(0, 600));
  const uno = app([ALOJ("$100.000 la noche")]);
  assert.ok(sinTags(run(uno, "rankHTML()")).includes("1 lugar guardado a menos de 1 h"), "singular");
});

// ---------------------------------------------------------------- filas 24, 25, 26: tarjeta «Para tus fechas»
const OP = "S.plan.ops=[{titulo:'t',destino:'San Rafael',fechas:'f',resumen:'r',moneda:'ARS',total:1000,entra:true,lugares:[],costos:[],alojamientos:[],ruta:{ida:[],vuelta:[]},_t:0},null,null]";
test("fila 25: «a N km» de «Para tus fechas» es la distancia en linea recta x 1,25 redondeada", () => {
  const ctx = app(lugaresSR());
  run(ctx, OP);
  const t = sinTags(run(ctx, "viewPlanear()"));
  const km = Math.round(distKm(MENDOZA, SANRAFAEL) * 1.25);
  assert.ok(t.includes(`a ${km} km`), `esperaba «a ${km} km»`);
});
test("fila 24: «Se pasa por X» = costo estimado que se ve - monto (en pesos)", () => {
  const ctx = app(lugaresSR(), PLAN({ monto: "100000" }));
  run(ctx, OP);
  const t = sinTags(run(ctx, "viewPlanear()"));
  const pasa = /Se pasa por ARS ([\d.]+)/.exec(t), costo = /ARS ([\d.]+) estimado/.exec(t);
  assert.ok(pasa && costo, "falta la insignia o el costo: " + t.slice(0, 300));
  assert.equal(num(pasa[1]), num(costo[1]) - 100000);
});
test("fila 26: «Monto sugerido» es el costo mas barato entre los destinos que se ven", () => {
  const ctx = app(lugaresSR(), PLAN({ monto: "" }));
  run(ctx, OP);
  const t = sinTags(run(ctx, "viewPlanear()"));
  const sug = /Monto sugerido: ARS ([\d.]+)/.exec(t);
  assert.ok(sug, "falta el monto sugerido: " + t.slice(0, 300));
  const costos = [...t.matchAll(/ARS ([\d.]+) estimado/g)].map((m) => num(m[1]));
  assert.ok(costos.length >= 1);
  assert.equal(num(sug[1]), Math.min(...costos));
});

// ---------------------------------------------------------------- filas 29, 30, 33: los 3 presupuestos
const OPS = (o, monto, moneda = "ARS") => {
  const ctx = app([], PLAN({ monto: String(monto), moneda }));
  ctx.__o = { titulo: "Escapada", destino: "San Rafael", fechas: "f", resumen: "r", moneda: "ARS", total: 0, entra: true, lugares: [], alojamientos: [], ruta: { ida: [], vuelta: [] }, _t: 0,
    costos: [{ concepto: "Nafta", monto: 100000 }, { concepto: "Alojamiento", monto: 300000 }], ...o };
  run(ctx, "S.plan.ops=[null,__o,null];S.plan.nivel=1");
  return ctx;
};
test("fila 29: el total de la tarjeta es la suma de los costos que se listan (400.000), no el «total» suelto de la IA", () => {
  const ctx = OPS({ total: 999 }, 500000);
  const h = String(run(ctx, "opsHTML()")), t = sinTags(h);
  assert.ok(new RegExp(`<b>ARS ${miles(400000)}</b>`).test(h), "la tarjeta comparativa muestra la suma");
  assert.ok(t.includes(`Total estimado ARS ${miles(400000)}`));
});
test("fila 30: la insignia «Entra / Se pasa» sigue al total que se ve contra el tope", () => {
  const entra = String(run(OPS({}, 500000), "opsHTML()"));
  assert.match(entra, /<span class="badge ok">Entra<\/span>/);
  assert.doesNotMatch(entra, /badge no/);
  const pasa = String(run(OPS({}, 300000), "opsHTML()"));
  assert.match(pasa, /<span class="badge no">Se pasa<\/span>/);
  assert.doesNotMatch(pasa, /badge ok/);
  // el modelo dijo «entra» pero la suma no entra: manda la suma
  assert.match(String(run(OPS({ entra: true }, 399999), "opsHTML()")), /badge no/);
  // una opcion en USD se compara en pesos (dolar de partida 1570): 300 USD = 471.000 ARS
  const usd = String(run(OPS({ moneda: "USD", costos: [{ concepto: "Todo", monto: 300 }] }, 400000), "opsHTML()"));
  assert.match(usd, /badge no/);
});
test("fila 33: «por persona», «por noche» y «te sobran / te faltan» salen del total que se ve", () => {
  const sobra = sinTags(run(OPS({}, 500000), "opsHTML()"));
  assert.match(sobra, new RegExp(`ARS ${miles(400000 / 2)} por persona`));
  assert.match(sobra, new RegExp(`ARS ${miles(400000 / 4)} por noche`));
  assert.match(sobra, new RegExp(`ARS ${miles(100000)} te sobran`));
  const falta = sinTags(run(OPS({}, 300000), "opsHTML()"));
  assert.match(falta, new RegExp(`ARS ${miles(100000)} te faltan`));
  assert.doesNotMatch(falta, /te sobran/);
});

// ---------------------------------------------------------------- fila 45: seguimiento de precio
test("fila 45: «Bajo N%» / «Subio N%» sale del primer y el ultimo precio anotado", () => {
  const ctx = app([]);
  const prec = (a, b) => ({ id: "t1", precios: [{ f: "2026-11-01", total: a, cur: "ARS" }, { f: "2026-11-20", total: b, cur: "ARS" }], alojamientos: [] });
  ctx.__t = prec(100000, 80000);
  let t = sinTags(run(ctx, "precioHTML(__t)"));
  assert.match(t, /Bajó 20% desde que lo guardaste/);
  assert.match(t, new RegExp(`Ahorrás ARS ${miles(20000)} frente al primer precio`));
  ctx.__t = prec(100000, 125000);
  t = sinTags(run(ctx, "precioHTML(__t)"));
  assert.match(t, /Subió 25% desde que lo guardaste/);
  assert.match(t, new RegExp(`Pagarías ARS ${miles(25000)} más que al primer precio`));
  ctx.__t = prec(100000, 101000); // 1 %: dentro del margen, no se anuncia como cambio
  t = sinTags(run(ctx, "precioHTML(__t)"));
  assert.match(t, /El precio se mantiene/);
  assert.doesNotMatch(t, /Bajó|Subió/);
});

// ---------------------------------------------------------------- fila 49: ruta de la ficha guardada
const RUTA = { ida: [{ lugar: "Mendoza", horas: 0, tipo: "origen" }, { lugar: "San Rafael", horas: 3.2, tipo: "base" }], vuelta: [] };
test("fila 49: las horas de la ficha suman los tramos de la ruta guardada", () => {
  const ctx = app([]);
  ctx.__o = { ruta: { ida: [RUTA.ida[0], { lugar: "Pareditas", horas: 1.5 }, RUTA.ida[1]], vuelta: [] } };
  const t = sinTags(run(ctx, "rutaHTML(__o)"));
  assert.match(t, /Ruta, 4,7 h de manejo a la ida/);
  assert.match(t, /Vuelta por el mismo camino, 4,7 h/);
});
test("fila 49: al guardar el viaje se conserva la nota de si los km y horas son reales o aproximados (rutaInfo)", async () => {
  const ctx = app([]);
  const info = { calc: "", real: false, ida: { km: 237, horas: 3.2, noches: 0 }, vuelta: { km: 237, horas: 3.2, noches: 0 }, hmax: 7 };
  ctx.__o = { titulo: "Escapada", destino: "San Rafael", moneda: "ARS", total: 400000, costos: [], ruta: RUTA, rutaInfo: info };
  run(ctx, "S.plan.ops=[null,__o,null];S.plan.nivel=1;globalThis.__guardado=null;saveItem=async t=>{__guardado=t;};render=()=>{};window.scrollTo=()=>{}");
  await run(ctx, "saveProp()");
  const g = ctx.__guardado;
  assert.ok(g && g.rutaInfo, "el viaje guardado perdio rutaInfo");
  ctx.__t = g;
  const t = sinTags(run(ctx, "rutaHTML(__t)"));
  assert.match(t, /Kilómetros y horas aproximados \(no pude calcular la ruta real\)/);
  // una ruta que todavia estaba calculando no se guarda a medias (quedaria el cartel «Calculando…» para siempre)
  ctx.__o.rutaInfo = { calc: "cargando" };
  await run(ctx, "saveProp()");
  assert.ok(!ctx.__guardado.rutaInfo, "una ruta calculando no se guarda");
});

// ---------------------------------------------------------------- fila 51: total gastado
test("fila 51: «Total gastado» suma los gastos en pesos y convierte las otras monedas al cambio de hoy", () => {
  const ctx = app([]);
  const usd = run(ctx, "prm().usd"), clp = run(ctx, "prm().clp");
  ctx.__t = { id: "t1", gastos: [
    { id: "g1", rubro: "nafta", monto: 50000, moneda: "ARS", litros: 20 },
    { id: "g2", rubro: "comida", monto: 100, moneda: "USD" },
    { id: "g3", rubro: "otros", monto: 10000, moneda: "CLP" },
    { id: "g4", rubro: "comida", monto: -5, moneda: "ARS" }, // invalido: no suma
  ] };
  const t = sinTags(run(ctx, "gastosHTML(__t)"));
  const esperado = 50000 + 100 * usd + 10000 * clp;
  assert.match(t, new RegExp(`Total gastado: ARS ${miles(esperado)}`));
  assert.equal(run(ctx, "Math.round(gastosResumen(__t).total)"), Math.round(esperado));
  ctx.__t = { id: "t2", gastos: [] };
  assert.doesNotMatch(sinTags(run(ctx, "gastosHTML(__t)")), /Total gastado/);
});
