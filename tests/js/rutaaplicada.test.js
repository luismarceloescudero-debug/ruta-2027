const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

const plano = (x) => JSON.parse(JSON.stringify(x));
const NOMS = ["prmDe", "COSTO_KM", "elegirRuta", "mapaKey", "varSentido", "varianteChile", "pasosChile", "variantesRuta", "viaChile", "hav", "PASOS", "okPt",
  "ajusteViaje", "hTramo", "kmCreible", "baseIA", "RUTA_IA", "clon", "iaDe", "guardarIA", "restaurarIA", "nombreSent", "notaRutaTxt", "lugarNoche", "alojDeRuta", "aplicarRuta", "totFilas",
  "kmTramo", "puntoEnFrac", "nochesEnRuta", "nochesLinea", "esPasoAl", "idxBase", "osrmRuta", "rutaOSRM", "rutaCaminos", "haySesion", "NOMBRES", "nom", "guardarNombres", "nombreLugar", "prm", "PRM_DEF"];
const mk = () => ({ moneda: "ARS", total: 1050000, entra: true, resumen: "r", itinerario: "Dia 1 Neuquén",
  costos: [{ concepto: "Alojamiento base", monto: 800000 }, { concepto: "Noche de paso en Neuquén", monto: 70000 }, { concepto: "Comidas", monto: 180000 }],
  alojamientos: [{ rol: "Noche de paso", localidad: "Neuquén", noches: 1, precio_noche: 70000 }, { rol: "Base", nombre: "Cabañas", localidad: "Villa Traful", noches: 3, precio_noche: 100000 }],
  ruta: { ida: [
    { lugar: "Mendoza, Mendoza", lat: -32.8895, lng: -68.8458, tipo: "salida" },
    { lugar: "Neuquén capital, Neuquén", lat: -38.9516, lng: -68.0591, tipo: "paso", km: 750, horas: 8.5 },
    { lugar: "Villa Traful, Neuquén", lat: -40.6486, lng: -71.4, tipo: "base", km: 220, horas: 3.1 }] } });
const osrmOk = (u) => {
  const m = u.match(/driving\/([^?]*)/)[1].split(";").map((s) => s.split(",").map(Number)), km = []; let t = 0;
  for (let i = 1; i < m.length; i++) { const d = Math.hypot((m[i][0] - m[i - 1][0]) * 95, (m[i][1] - m[i - 1][1]) * 111) * 1.2; km.push(d); t += d; }
  return { routes: [{ distance: t * 1000, duration: t / 70 * 3600, legs: km.map((d) => ({ distance: d * 1000, duration: d / 70 * 3600 })), geometry: { coordinates: m } }] };
};
function entorno(opts = {}) {
  const S = { plan: { transporte: "auto", horas: 7, personas: 2, monto: 5000000, modo: "max", nivel: 0, ops: [mk(), mk(), mk()] }, mapa: {} };
  const g = { S, render() {}, savePlan() {}, AbortSignal: { timeout: () => undefined }, Promise, Date, setTimeout: (f) => f(),
    localStorage: opts.ls, calls: [], osrmFail: new Set(),
    fetch: async (u, init) => {
      g.calls.push({ u, init });
      if (/osrm/.test(u)) { if (g.osrmFail === true || (g.osrmFail.size && [...g.osrmFail].some((k) => u.includes(k)))) throw new Error("x"); return { ok: true, json: async () => g.osrmJson ? g.osrmJson(u) : osrmOk(u) }; }
      if (g.nomFail) return { ok: false, json: async () => ({}) };
      return { ok: true, json: async () => ({ address: { city: "Ciudad" + g.calls.length, state: "X" } }) };
    } };
  g.M = cargar(NOMS, g);
  return g;
}
const pasos = { sal: "Pehuenche", ent: "Mamuil Malal" };

test("nochesLinea: '2 noches', 'noches de paso (2)', 'x2'; sin número = 1", () => {
  const { M } = entorno();
  assert.strictEqual(M.nochesLinea("Noche de paso en Neuquén"), 1);
  assert.strictEqual(M.nochesLinea("Alojamiento de paso, 2 noches en Neuquén"), 2);
  assert.strictEqual(M.nochesLinea("Noches de paso (2)"), 2);
  assert.strictEqual(M.nochesLinea("Noche de paso x2"), 2);
});

test("osrmRuta: valida números y coordenadas; si no, falla", () => {
  const { M } = entorno();
  const ok = osrmOk("driving/-68,-32;-71,-40?x");
  assert.ok(M.osrmRuta(ok).km > 0);
  const malos = [null, {}, { routes: [] }, { routes: [{ distance: "1", duration: 1, legs: [], geometry: { coordinates: [] } }] },
    { routes: [{ distance: 1, duration: NaN, legs: [{ distance: 1, duration: 1 }], geometry: { coordinates: [[1, 1]] } }] },
    { routes: [{ distance: 1, duration: 1, legs: [{ distance: 1, duration: "x" }], geometry: { coordinates: [[1, 1]] } }] },
    { routes: [{ distance: 1, duration: 1, legs: [{ distance: 1, duration: 1 }], geometry: { coordinates: "no" } }] }];
  malos.forEach((j) => assert.throws(() => M.osrmRuta(j)));
});

test("guardarIA / restaurarIA devuelven el objeto exacto (borra claves que no existían)", () => {
  const { M } = entorno();
  const o = mk(); delete o.alojamientos; delete o.entra;
  const orig = plano(o);
  M.guardarIA(o);
  o.costos = []; o.total = 1; o.alojamientos = [{ x: 1 }]; o.entra = false; o.notaRuta = "n"; o.rutaSel = { ida: "chile" }; o.rutaInfo = { calc: "" };
  M.restaurarIA(o);
  assert.deepStrictEqual(plano(o), orig);
  assert.ok(!("alojamientos" in o) && !("_ia" in o) && !("rutaSel" in o) && !("notaRuta" in o));
  const p = mk(), po = plano(p); M.restaurarIA(p); assert.deepStrictEqual(plano(p), po);
});

test("ajusteViaje acota las horas de manejo a 4..12", () => {
  const { M } = entorno(), o = mk(), vs = M.variantesRuta(o.ruta.ida.map((p) => [p.lat, p.lng])), ch = vs.find((v) => v.id === "chile");
  const n = (h) => M.ajusteViaje(o, ch, vs[0], { transporte: "auto", horas: h, personas: 2 }, M.PRM_DEF, null).hmax;
  assert.strictEqual(n(1), 4); assert.strictEqual(n(99), 12); assert.strictEqual(n(8), 8);
  assert.strictEqual(M.ajusteViaje(o, ch, vs[0], { transporte: "micro", horas: 5, personas: 2 }, M.PRM_DEF, null).hmax, 12);
});

test("elegirRuta: alojamientos con una fila por noche, base con noches nuevas, nota y restauración exacta", async () => {
  const g = entorno(), o = g.S.plan.ops[0], orig = plano(o);
  await g.M.elegirRuta(0, "ida", "chile", pasos);
  const a = o.alojamientos, nIda = o.rutaInfo.ida.noches, nVue = o.rutaInfo.vuelta.noches;
  assert.strictEqual(a.filter((x) => x.rol === "paso").length, nIda + nVue);
  assert.deepStrictEqual(plano(a.map((x) => x.rol).slice(0, nIda)), Array(nIda).fill("paso"));
  assert.strictEqual(a[nIda].rol, "Base");
  assert.strictEqual(a[nIda].noches, Math.max(0, 3 + 1 - nIda - nVue));
  a.filter((x) => x.rol === "paso").forEach((x) => { assert.strictEqual(x.noches, 1); assert.strictEqual(x.precio_noche, 70000); assert.ok(x.localidad); });
  assert.match(o.notaRuta, /^Ruta elegida: ida por Chile \(cruce Pehuenche, regreso Mamuil Malal\) y vuelta por la ruta principal\. El resumen/);
  assert.strictEqual(o.rutaInfo.calc, "");
  assert.ok(g.calls.filter((c) => c.init && c.init.referrerPolicy === "no-referrer").length === g.calls.length);
  assert.ok(Math.abs(o.total - o.costos.reduce((s, c) => s + c.monto, 0)) < 1e-6);
  await g.M.elegirRuta(0, "ida", "principal");
  assert.deepStrictEqual(plano(o), orig);
});

test("sin nombre de Nominatim: km aproximado desde la salida, nada de 'cerca del km 0'", async () => {
  const g = entorno(); g.nomFail = true;
  const o = g.S.plan.ops[0];
  await g.M.elegirRuta(0, "ida", "chile", pasos);
  const noches = o.ruta.ida.filter((p) => p.tipo === "paso");
  assert.ok(noches.length > 0);
  noches.forEach((p) => { assert.match(p.lugar, /^Noche de paso, km [1-9]\d* desde (Mendoza|Villa Traful)$/); });
  assert.strictEqual(o.rutaInfo.nombresAprox, true);
  assert.ok(o.costos.some((c) => /Noche de paso \(ida\) en km \d+ desde Mendoza/.test(c.concepto)));
  assert.ok(!JSON.stringify(o).includes("cerca del km"));
  assert.ok(o.alojamientos.some((x) => x.rol === "paso" && /km \d+ desde/.test(x.localidad)));
});

test("elegirRuta: si OSRM falla en parte, cachea las que llegaron; calc nunca queda colgado", async () => {
  const g = entorno(); g.osrmFail = new Set(["-35.98"]);
  await g.M.elegirRuta(0, "ida", "chile", pasos);
  const o = g.S.plan.ops[0];
  assert.strictEqual(o.rutaInfo.calc, "");
  assert.strictEqual(o.rutaInfo.real, false);
  const key = Object.keys(g.S.mapa)[0];
  assert.ok(g.S.mapa[key].osrm.principal, "la principal sí se cacheó");
  // una excepción inesperada en el cálculo deja un error visible y sin 'cargando'
  const h = entorno(); h.osrmJson = () => { throw new Error("boom"); }; h.osrmFail = new Set();
  h.M.ajusteViaje = undefined;
  await h.M.elegirRuta(0, "ida", "chile", pasos);
  const q = h.S.plan.ops[0].rutaInfo;
  assert.ok(q.calc === "" && (q.error || q.real === false));
});

test("elegirRuta: lista blanca de sentido, ruta y pasos", async () => {
  for (const args of [["adentro", "chile", pasos], ["ida", "inventada", null], ["ida", "chile", { sal: "Nada", ent: "Mamuil Malal" }], ["ida", "directa", pasos]]) {
    const g = entorno(); await g.M.elegirRuta(0, ...args);
    assert.strictEqual(g.calls.length, 0, JSON.stringify(args));
    assert.ok(!g.S.plan.ops[0].rutaSel && !g.S.plan.ops[0]._ia);
  }
});

test("nombreLugar: no cachea errores, espera 1,1 s entre pedidos y persiste en localStorage (máx. 300)", async () => {
  const guardado = {}, ls = { getItem: (k) => guardado[k] || null, setItem: (k, v) => { guardado[k] = v; } };
  const g = entorno({ ls }); const esperas = [];
  g.setTimeout = undefined;
  const g2 = { ...g };
  // reconstruye con un setTimeout que registra la espera pedida
  const S = g.S; let n = 0;
  const ctx = { S, AbortSignal: { timeout: () => undefined }, Promise, Date, localStorage: ls, setTimeout: (f, ms) => { esperas.push(ms); f(); },
    fetch: async () => (++n === 1 ? { ok: false, json: async () => ({}) } : { ok: true, json: async () => ({ address: { city: "Zapala", state: "Neuquén" } }) }) };
  const M = cargar(["NOMBRES", "nom", "guardarNombres", "nombreLugar", "nombreNominatim", "norm"], ctx);
  assert.strictEqual(await M.nombreLugar(-39, -70), "");
  assert.deepStrictEqual(Object.keys(M.NOMBRES), [], "el error no se cachea");
  assert.strictEqual(await M.nombreLugar(-39, -70), "Zapala, Neuquén");
  assert.ok(esperas.some((ms) => ms > 0 && ms <= 1100), "esperó entre pedidos");
  assert.deepStrictEqual(JSON.parse(guardado.ruta2027_nombres2), { "-39.00,-70.00": "Zapala, Neuquén" });
  await M.nombreLugar(-39, -70); assert.strictEqual(n, 2, "segunda vez sale de la caché");
  for (let i = 0; i < 320; i++) M.NOMBRES["k" + i] = "n"; M.guardarNombres();
  assert.strictEqual(Object.keys(JSON.parse(guardado.ruta2027_nombres2)).length, 300);
});

test("alojHTML con las filas nuevas: fechas de check-in acumuladas en orden ida, base, vuelta", () => {
  const S = { places: [], web: {}, plan: { nivel: 0, moneda: "ARS" } };
  const g = { S, esc: (v) => String(v ?? ""), money: (v, c) => c + v, irLink: (u) => u, puedeWeb: () => false, webHTML: () => "", safeUrl: (u) => u, location: { protocol: "https:", hostname: "x" } };
  const M = cargar(["alojHTML", "busquedaAloj", "AL_FILTRO", "enc", "gmSearch", "norm", "iso", "parse", "shortDate", "lugarQ", "PAIS_RE", "llOk", "coordsAloj", "geoGet", "geoK", "fechasAloj", "esPasoAl", "llTxt", "paisDe_"], g);
  const o = mk();
  o.alojamientos = [{ rol: "paso", localidad: "A", noches: 1 }, { rol: "Base", localidad: "B", noches: 2 }, { rol: "paso", localidad: "C", noches: 1 }];
  const html = M.alojHTML(o, 4, { desde: "2027-01-10", pers: 2 });
  const cks = [...html.matchAll(/checkin=(\d{4}-\d\d-\d\d)&checkout=(\d{4}-\d\d-\d\d)/g)].map((m) => m[1] + ">" + m[2]).filter((v, i, a) => a.indexOf(v) === i);
  assert.deepStrictEqual(cks, ["2027-01-10>2027-01-11", "2027-01-11>2027-01-13", "2027-01-13>2027-01-14"]);
  assert.ok(!/Ojo: las noches suman/.test(html));
});

test("exportarOpciones y saveProp incluyen notaRuta", () => {
  const E = cargar(["exportarOpciones", "totFilas", "NIVELES", "safeUrl", "okPt"], { });
  const o = mk(); o.notaRuta = "Ruta elegida: X";
  const r = E.exportarOpciones({ ops: [o, null, null], moneda: "ARS" }, [], {}, "2027-01-01");
  assert.strictEqual(r.json.opciones[0].notaRuta, "Ruta elegida: X");
  assert.ok(r.md.includes("Ruta elegida: X"));
});

test("una sola línea 'Noches de paso (ida y vuelta)' se reparte entre las noches de paso de la IA (no se cobra doble)", async () => {
  const g = entorno(), o = mk();
  o.costos = [{ concepto: "Alojamiento base", monto: 300000 }, { concepto: "Noches de paso (ida y vuelta)", monto: 140000 }];
  o.alojamientos = [{ rol: "Noche de paso ida", localidad: "Neuquén", noches: 1, precio_noche: 70000 },
    { rol: "Base", localidad: "Villa Traful", noches: 3, precio_noche: 100000 },
    { rol: "Noche de paso vuelta", localidad: "Neuquén", noches: 1, precio_noche: 70000 }];
  g.S.plan.ops[0] = o;
  await g.M.elegirRuta(0, "ida", "directa");
  const pasoC = o.costos.filter((c) => /^Noche de paso/.test(c.concepto));
  assert.ok(pasoC.length > 0);
  pasoC.forEach((c) => assert.strictEqual(c.monto, 70000));
});

test("entra se decide con el total que se muestra (redondeado por fila), no con la suma cruda", () => {
  const { aplicarRuta } = cargar(["totFilas", "clon", "esPasoAl", "idxBase", "alojDeRuta", "aplicarRuta", "okPt"], { JSON });
  const o = { rutaSel: { ida: "chile" }, alojamientos: [] };
  const a = { costos: [{ concepto: "Alojamiento", monto: 60000 }, { concepto: "Combustible y peajes (+1 km)", monto: 208.4 }, { concepto: "Comidas", monto: 39791.7 }],
    total: 60000 + 208.4 + 39791.7, ida: { paradas: [], km: 1, horas: 1, noches: 0 }, vuelta: { paradas: [], km: 1, horas: 1, noches: 0 }, noEntra: false, real: true, pPaso: 0 };
  aplicarRuta(o, a, { monto: 100000, modo: "max" }, false, "nota", false);
  assert.equal(o.total, 100000);
  assert.equal(o.entra, true);
});
