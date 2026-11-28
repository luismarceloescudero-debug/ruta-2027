const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

const M = cargar(["COSTO_KM", "ajusteViaje", "hTramo", "kmCreible", "puntoEnFrac", "nochesEnRuta", "kmTramo", "variantesRuta", "viaChile", "hav", "PASOS", "okPt", "PRM_DEF", "nochesLinea", "esPasoAl", "idxBase"], {});
const r = M.PRM_DEF;
const P = { transporte: "auto", horas: 7, personas: 2 };
// El caso del dueño: Mendoza, noche en Neuquén, base Villa Traful (11,6 h a la ida).
const o = { moneda: "ARS", total: 1050000,
  costos: [{ concepto: "Alojamiento base", monto: 800000 }, { concepto: "Noche de paso en Neuquén", monto: 70000 }, { concepto: "Comidas", monto: 180000 }],
  ruta: { ida: [
    { lugar: "Mendoza, Mendoza", lat: -32.8895, lng: -68.8458, tipo: "salida" },
    { lugar: "Neuquén capital, Neuquén", lat: -38.9516, lng: -68.0591, tipo: "paso", km: 750, horas: 8.5 },
    { lugar: "Villa Traful, Neuquén", lat: -40.6486, lng: -71.4, tipo: "base", km: 220, horas: 3.1 },
  ] } };
const vs = cargarVs();
function cargarVs() { return M.variantesRuta(o.ruta.ida.map((p) => [p.lat, p.lng])); }
const V = (id) => vs.find((x) => x.id === id);
const plano = (x) => JSON.parse(JSON.stringify(x));
const real = {
  principal: { km: 1194, h: 15.2, legs: [{ km: 788, h: 10 }, { km: 406, h: 5.2 }] },
  chile: { km: 1470, h: 19.2, legs: [{ km: 208, h: 3.1 }, { km: 1182, h: 14.9 }, { km: 80, h: 1.2 }] },
  directa: { km: 1177, h: 14.7, legs: [{ km: 1177, h: 14.7 }] },
};
// La IA dijo 220 km / 3,1 h de Neuquén a Villa Traful, menos que la línea recta (~342 km): ese tramo se toma como
// línea recta ×1,25 (428 km) a 75 km/h. Los km de base de la principal quedan 750 + 428 = 1178.
const KB = Math.round(750 + M.kmTramo(o.ruta.ida[1], o.ruta.ida[2])), HB = 8.5 + M.kmTramo(o.ruta.ida[1], o.ruta.ida[2]) / 75;
const sumaCostos = (a) => a.costos.reduce((s, c) => s + c.monto, 0);

test("ida y vuelta por la principal: sin cambios", () => {
  assert.strictEqual(M.ajusteViaje(o, V("principal"), V("principal"), P, r), null);
});

test("nochesEnRuta reparte parejo y no duerme si entra en el máximo", () => {
  assert.deepStrictEqual(plano(M.nochesEnRuta(7, 7)), []);
  assert.deepStrictEqual(plano(M.nochesEnRuta(14, 7)), [0.5]);
  const f = plano(M.nochesEnRuta(19.2, 7));
  assert.strictEqual(f.length, 2);
  assert.ok(Math.abs(f[0] - 1 / 3) < 1e-9 && Math.abs(f[1] - 2 / 3) < 1e-9);
});

test("puntoEnFrac: extremos y mitad", () => {
  const g = [[0, 0], [0, 1], [0, 2]];
  assert.deepStrictEqual(plano(M.puntoEnFrac(g, 0)), [0, 0]);
  assert.deepStrictEqual(plano(M.puntoEnFrac(g, 1)), [0, 2]);
  const m = M.puntoEnFrac(g, 0.5);
  assert.ok(Math.abs(m[0]) < 1e-9 && Math.abs(m[1] - 1) < 1e-9);
});

test("ida por Chile + vuelta principal: noches con lugar, sin la noche de la IA, total = suma", () => {
  const a = plano(M.ajusteViaje(o, V("chile"), V("principal"), P, r, real));
  assert.strictEqual(a.real, true);
  assert.deepStrictEqual(a.ida.paradas.filter((p) => p.tipo !== "paso").map((p) => p.tipo), ["salida", "frontera", "frontera", "base"]);
  assert.strictEqual(a.ida.km, KB + 276);
  assert.ok(Math.abs(a.ida.horas - (HB + 4)) < 0.05);
  assert.strictEqual(a.ida.noches, Math.ceil(a.ida.horas / 7) - 1);
  assert.strictEqual(a.vuelta.km, KB);
  assert.ok(!a.costos.some((c) => c.concepto === "Noche de paso en Neuquén"));
  const noches = a.costos.filter((c) => /^Noche de paso \((ida|vuelta)\)/.test(c.concepto));
  assert.strictEqual(noches.length, a.ida.noches + a.vuelta.noches);
  noches.forEach((c) => { assert.ok(c.ajuste); assert.strictEqual(c.monto, 70000, "precio por noche que usó la IA (línea en singular)"); });
  a.ida.paradas.filter((p) => p.tipo === "paso").forEach((p) => assert.ok(p.lat < 0 && p.lng < 0 && p.frac > 0 && p.frac < 1));
  a.ida.paradas.slice(1).forEach((p) => assert.ok(p.km >= 0 && p.horas >= 0));
  const comb = a.costos.find((c) => /Combustible/.test(c.concepto));
  assert.ok(Math.abs(comb.monto - 276 * (r.consumo / 100 * r.nafta + r.peaje / 100)) < 1);
  assert.strictEqual(a.costos.filter((c) => /frontera/i.test(c.concepto)).length, 1);
  assert.ok(Math.abs(a.total - sumaCostos(a)) < 1e-6);
});

test("ida y vuelta por Chile: la frontera se cobra una sola vez y la vuelta invierte los pasos", () => {
  const a = plano(M.ajusteViaje(o, V("chile"), V("chile"), P, r, real));
  assert.strictEqual(a.costos.filter((c) => /frontera/i.test(c.concepto)).length, 1);
  const fr = a.vuelta.paradas.filter((p) => p.tipo === "frontera");
  assert.match(fr[0].lugar, /Cardenal Samoré/);
  assert.match(fr[1].lugar, /Cristo Redentor/);
  assert.strictEqual(a.vuelta.paradas[0].lugar, "Villa Traful, Neuquén");
  assert.strictEqual(a.vuelta.km, KB + 276);
  assert.ok(/Combustible.*\+552 km/.test(a.costos.find((c) => /Combustible/.test(c.concepto)).concepto));
  assert.ok(Math.abs(a.total - sumaCostos(a)) < 1e-6);
});

test("directa con 12 h: una noche por sentido (13,7 h corregidas), la línea de la IA se reemplaza", () => {
  const a = plano(M.ajusteViaje(o, V("directa"), V("directa"), { ...P, horas: 12 }, r, real));
  assert.ok(Math.abs(a.ida.horas - (HB - 0.5)) < 0.05);
  assert.strictEqual(a.ida.noches, 1);
  assert.strictEqual(a.vuelta.noches, 1);
  assert.ok(!a.costos.some((c) => c.concepto === "Noche de paso en Neuquén"));
  assert.strictEqual(a.costos.filter((c) => /^Noche de paso \(/.test(c.concepto)).length, 2);
  assert.ok(!a.costos.some((c) => /frontera/i.test(c.concepto)));
  assert.ok(Math.abs(a.total - sumaCostos(a)) < 1e-6);
});

test("sin medida real usa la estimación y lo marca", () => {
  const a = plano(M.ajusteViaje(o, V("chile"), V("principal"), P, r));
  assert.strictEqual(a.real, false);
  assert.ok(a.ida.km > KB);
  assert.ok(a.ida.paradas.filter((p) => p.tipo === "paso").every((p) => isFinite(p.lat) && isFinite(p.lng)));
});

test("en dólares convierte los agregados; en micro no suma combustible", () => {
  const u = plano(M.ajusteViaje({ ...o, moneda: "USD", total: 1000 }, V("chile"), V("principal"), P, r, real));
  assert.ok(Math.abs(u.costos.find((c) => /frontera/i.test(c.concepto)).monto - r.frontera / r.usd) < 0.01);
  const m = plano(M.ajusteViaje(o, V("chile"), V("principal"), { ...P, transporte: "micro" }, r, real));
  assert.ok(!m.costos.some((c) => /Combustible/.test(c.concepto)));
});

test("fechas fijas: las noches de paso extra se restan a las de la base y puede no entrar", () => {
  const ob = { ...o, alojamientos: [{ rol: "Noche de paso", localidad: "Neuquén", noches: 1, precio_noche: 70000 }, { rol: "Base", localidad: "Villa Traful", noches: 2, precio_noche: 100000 }] };
  const a = plano(M.ajusteViaje(ob, V("chile"), V("chile"), P, r, real));
  assert.strictEqual(a.nochesBase.antes, 2);
  // la IA tenía 1 noche de paso (fila de alojamientos): la base pierde las que sobran sobre esa
  assert.strictEqual(a.nochesBase.ahora, 2 - (a.ida.noches + a.vuelta.noches - 1));
  assert.strictEqual(a.noEntra, true);
  const l = a.costos.find((c) => /^Noches en Villa Traful/.test(c.concepto));
  assert.ok(l && l.ajuste && l.monto === -200000);
  assert.ok(Math.abs(a.total - sumaCostos(a)) < 1e-6);
  // directa con 12 h: una noche por sentido (2) contra 1 de la IA, la base pierde 1
  const b = plano(M.ajusteViaje(ob, V("directa"), V("directa"), { ...P, horas: 12 }, r, real));
  assert.strictEqual(b.nochesBase.ahora, 1);
  assert.strictEqual(b.noEntra, false);
  // con fechas fijas, noches de paso + base es constante (3 = 1 + 2)
  assert.strictEqual(b.ida.noches + b.vuelta.noches + b.nochesBase.ahora, 3);
  assert.strictEqual(a.ida.noches + a.vuelta.noches + a.nochesBase.ahora, 3);
  assert.match(b.costos.find((c) => /^Noches en Villa Traful/.test(c.concepto)).concepto, /2 → 1/);
});

test("el sentido que sigue por la ruta principal conserva las paradas y la ciudad de noche de la IA", () => {
  const chile = V("chile"), pri = vs[0];
  const a = plano(M.ajusteViaje(o, chile, pri, P, r, null));
  assert.deepStrictEqual(a.vuelta.paradas.map((p) => p.lugar.split(",")[0]), ["Villa Traful", "Neuquén capital", "Mendoza"]);
  assert.deepStrictEqual(a.vuelta.paradas.map((p) => p.tipo), ["salida", "paso", "llegada"]);
  // el km increíble de la IA (220) no se muestra; el creíble (750) sí
  assert.strictEqual(a.vuelta.paradas[1].km, undefined);
  assert.strictEqual(a.vuelta.paradas[2].km, 750);
  assert.ok(a.costos.some((c) => /Noche de paso \(vuelta\) en Neuquén capital/.test(c.concepto)));
});

test("pasosChile y varianteChile: alternativas de cruce", () => {
  const X = cargar(["pasosChile", "varianteChile", "variantesRuta", "viaChile", "hav", "PASOS"], {});
  const O = [-32.8895, -68.8458], D = [-40.6486, -71.4];
  const pc = plano(X.pasosChile(O, D));
  assert.strictEqual(pc.sal[0], "Cristo Redentor");
  assert.ok(pc.sal.includes("Pehuenche"));
  assert.strictEqual(pc.ent[0], "Cardenal Samoré");
  assert.ok(pc.ent.includes("Mamuil Malal"));
  assert.deepStrictEqual(plano(X.pasosChile([-40, -70], [-33, -70])), { sal: [], ent: [] });
  const v = X.varianteChile(O, D, "Pehuenche", "Mamuil Malal");
  assert.deepStrictEqual(plano(v.coords), [O, [-35.98, -70.39], [-39.58, -71.47], D]);
  assert.strictEqual(v.key, "chile|Pehuenche|Mamuil Malal");
  assert.strictEqual(X.varianteChile(O, D, "Mamuil Malal", "Pehuenche"), null);
  assert.strictEqual(X.varianteChile(O, D, "Pehuenche", "Pehuenche"), null);
  assert.ok(X.variantesRuta([O, D]).find((x) => x.id === "chile").key.startsWith("chile|"));
});

test("ajusteViaje usa la medida real por key de variante", () => {
  const X = cargar(["varianteChile", "PASOS"], {});
  const vc = X.varianteChile([-32.8895, -68.8458], [-40.6486, -71.4], "Pehuenche", "Mamuil Malal");
  const rk = { principal: real.principal, "chile|Pehuenche|Mamuil Malal": { km: 1300, h: 16, legs: [{ km: 400, h: 5 }, { km: 800, h: 10 }, { km: 100, h: 1 }] } };
  const a = M.ajusteViaje(o, vc, V("principal"), P, r, rk);
  assert.strictEqual(a.real, true);
});
