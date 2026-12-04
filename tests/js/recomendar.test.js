// Fase 5 (recomendaciones, tarjeta «Para tus fechas»): casos de la seccion 6 de docs/specs/fase5-recomendaciones.md.
// Cargan el <script> real de index.html en un contexto aislado (sin DOM real) y prueban la funcion pura `recomendar`,
// el refresco en vivo (/api/web + respaldo de IA), el HTML de la tarjeta y los invariantes (esc, safeUrl, tope diario).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const src = scripts.reduce((a, b) => (b.length > a.length ? b : a), "");

const VENENO = `"><img src=x onerror=alert(1)><b id=pwn>`;
const PELIGRO = /<img src=x|<b id=pwn|"><img/;

function elemento() {
  const guardado = {};
  const p = new Proxy(function () {}, {
    get(_, k) {
      if (k in guardado) return guardado[k];
      if (k === "dataset" || k === "style" || k === "classList") return new Proxy({}, { get: () => () => {}, set: () => true });
      if (k === Symbol.toPrimitive) return () => "";
      if (k === "length") return 0;
      return p;
    },
    set(_, k, v) { guardado[k] = v; return true; },
    apply() { return p; },
  });
  return p;
}

// Arma la app completa en un contexto; `red` reemplaza a fetch (cuenta las llamadas).
function montar(codigo = src, red = null) {
  const el = elemento();
  const doc = new Proxy({}, {
    get: (_, k) => (k === "querySelectorAll" ? () => [] : k === "addEventListener" ? () => {} : el),
    set: () => true,
  });
  const almacen = { ruta2027_clave: "ABCDEFGHIJKLMNOPQRSTUVWXYZ" };
  const llamadas = [];
  const ctx = vm.createContext({
    document: doc, URL, URLSearchParams, Date, Math, JSON, Promise, console: { log() {}, warn() {}, error() {} },
    localStorage: { getItem: (k) => almacen[k] ?? null, setItem: (k, v) => { almacen[k] = String(v); }, removeItem: (k) => { delete almacen[k]; } },
    navigator: {}, location: { protocol: "http:", hostname: "localhost", href: "http://localhost/", search: "", origin: "http://localhost" },
    history: { replaceState() {} }, MutationObserver: class { observe() {} }, IntersectionObserver: class { observe() {} },
    fetch: (u, o) => { if (/\/api\/(web|ia)$/.test(String(u))) llamadas.push({ url: String(u), body: o && o.body ? JSON.parse(o.body) : null }); return red ? red(String(u), o) : Promise.reject(new Error("sin red")); },
    AbortSignal: { timeout: () => ({}) }, AbortController,
    matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {}, requestAnimationFrame: () => 0,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    TextEncoder, Intl, Blob: class {}, FileReader: class {}, structuredClone,
    window: {}, alert() {}, confirm: () => false, prompt: () => null,
  });
  ctx.window = ctx;
  ctx.__llamadas = llamadas; ctx.__almacen = almacen;
  try { vm.runInContext(codigo, ctx); } catch (e) { /* init() puede fallar sin DOM real */ }
  return ctx;
}
const run = (ctx, code) => vm.runInContext(code, ctx);

// ---- datos de muestra (los mismos de tests/e2e/recorrido.py: plan Mendoza, 24-28/03/2027, $800.000) ----
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
const geoK = (a, b, c) => norm([a, b, c].join("|"));
const GEO = {
  [geoK("Luján de Cuyo", "Mendoza", "Cuyo")]: [-33.0355, -68.8796, "Argentina", "loc"],
  [geoK("Las Heras", "Mendoza", "Cuyo")]: [-32.8526, -68.8284, "Argentina", "loc"],
  [geoK("Uspallata", "Mendoza", "Cuyo")]: [-32.5944, -69.3478, "Argentina", "loc"],
  [geoK("Tupungato", "Mendoza", "Cuyo")]: [-33.3667, -69.1456, "Argentina", "loc"],
  [geoK("San Rafael", "Mendoza", "Cuyo")]: [-34.6177, -68.3301, "Argentina", "loc"],
  [geoK("Potrerillos", "Mendoza", "Cuyo")]: [-32.9667, -69.1833, "Argentina", "loc"],
  [geoK("El Calafate", "Santa Cruz", "Patagonia")]: [-50.3378, -72.2644, "Argentina", "loc"],
  [geoK("San Martín de los Andes", "Neuquén", "Patagonia")]: [-40.1573, -71.3532, "Argentina", "loc"],
  [geoK("Santiago", "Metropolitana", "Chile")]: [-33.4489, -70.6693, "Chile", "loc"],
  ["o|" + norm("Mendoza, Mendoza")]: [-32.8895, -68.8458, "Argentina", "loc"],
};
const PLAN = () => ({ salida: "Mendoza, Mendoza", desde: "2027-03-24", hasta: "2027-03-28", monto: "800000", moneda: "ARS", modo: "max",
  personas: 2, transporte: "auto", horas: 7, nivel: 1, paises: ["Argentina"], zonas: [], excl: [] });
const HOY = new Date(2026, 10, 27, 14, 5).getTime();
// Desde F1 (cuentas reales) el costo de un destino suma traslado y comida: «base» es lo de antes (alojamiento + actividades).
const base = (d) => d.costo - d.trasl - d.com;
const miles = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
let n = 0;
const L = (o) => ({ kind: "place", id: "p" + ++n, nombre: "Lugar " + n, localidad: "Luján de Cuyo", provincia: "Mendoza", region: "Cuyo", tipo: "experiencia", estado: "quiero", ...o });
const ALOJ = (precio, o = {}) => L({ tipo: "alojamiento", nombre: "Cabaña " + n, precio, ...o });

function prep(places, plan = PLAN(), geo = GEO, vivos = {}, red = null) {
  const ctx = montar(src, red);
  ctx.__d = { places, plan, geo, vivos, hoy: HOY };
  run(ctx, "S.mode='ok';S.places=__d.places;S.plan=Object.assign({},PLAN_DEF,__d.plan);S.geo.map=__d.geo;");
  return ctx;
}
function rec(places, plan = PLAN(), geo = GEO, vivos = {}) {
  const ctx = prep(places, plan, geo, vivos);
  return { ctx, r: JSON.parse(run(ctx, "JSON.stringify(recomendar(__d.places,S.plan,__d.geo,__d.hoy,__d.vivos))")) };
}

// ---------------------------------------------------------------- 1, 17, 16: estados sin recomendacion
test("1. sin desde/hasta: estado sin_fechas y ninguna recomendacion", () => {
  const { r } = rec([ALOJ("$100.000 la noche")], { ...PLAN(), desde: "", hasta: "" });
  assert.equal(r.estado, "sin_fechas");
  assert.ok(!r.destinos || r.destinos.length === 0);
});
test("17. fechas invertidas o 0 noches: fechas_invalidas", () => {
  assert.equal(rec([ALOJ("$100.000 la noche")], { ...PLAN(), desde: "2027-03-28", hasta: "2027-03-24" }).r.estado, "fechas_invalidas");
  assert.equal(rec([ALOJ("$100.000 la noche")], { ...PLAN(), desde: "2027-03-24", hasta: "2027-03-24" }).r.estado, "fechas_invalidas");
});
test("fechas en el pasado: avisa y no recomienda", () => {
  const { r } = rec([ALOJ("$100.000 la noche")], { ...PLAN(), desde: "2026-01-10", hasta: "2026-01-12" });
  assert.equal(r.estado, "pasadas");
  assert.ok(!r.destinos || r.destinos.length === 0);
});
test("16. catalogo vacio, un solo lugar o todos visitados: mensaje claro y sin excepcion", () => {
  for (const lugares of [[], [L({})], [L({ estado: "visitado" }), L({ estado: "visitado", nombre: "otro" })]]) {
    const { ctx, r } = rec(lugares);
    assert.equal(r.estado, "ok");
    if (!r.destinos.length) assert.ok(typeof r.porQue === "string" && r.porQue.length > 10, "tiene que explicar por que no hay nada");
    ctx.__r = r;
    const h = String(run(ctx, "recHTML(__r)"));
    assert.ok(h.length > 30);
  }
});

// ---------------------------------------------------------------- 2-5: descartes y distancia
test("2. descarta visitado, tip, excluido y fuera de zona", () => {
  const ok = L({ localidad: "Luján de Cuyo", nombre: "OK" });
  const vis = L({ estado: "visitado", nombre: "VIS", localidad: "Uspallata" });
  const tip = L({ tipo: "tip", nombre: "TIP", localidad: "Tupungato" });
  const exc = L({ nombre: "EXC", localidad: "Las Heras" });
  const fuera = L({ nombre: "FUERA", localidad: "San Martín de los Andes", provincia: "Neuquén", region: "Patagonia" });
  const { r } = rec([ok, vis, tip, exc, fuera], { ...PLAN(), excl: ["l:Las Heras"], zonas: ["Argentina|Cuyo"] });
  const nombres = r.destinos.flatMap((d) => d.lugares.map((l) => l.nombre));
  assert.deepEqual(nombres, ["OK"]);
});
test("3. respeta la distancia maxima: 1.200 km queda afuera con 7 h/dia", () => {
  const cerca = L({ nombre: "CERCA" }), lejos = L({ nombre: "LEJOS", localidad: "El Calafate", provincia: "Santa Cruz", region: "Patagonia" });
  const { r } = rec([cerca, lejos]);
  const nombres = r.destinos.flatMap((d) => d.lugares.map((l) => l.nombre));
  assert.deepEqual(nombres, ["CERCA"]);
  // con mas horas (14 h => 980 km) sigue afuera, y el motivo del vacio nombra las horas cuando no queda nada
  const { r: r2 } = rec([lejos]);
  assert.equal(r2.destinos.length, 0);
  assert.match(r2.porQue, /7 h|horas/i);
});
test("4. sin coordenadas: no se descarta, dice 'ubicacion a confirmar' y puntua menos", () => {
  const conGeo = L({ nombre: "A", localidad: "Luján de Cuyo" });
  const sinGeo = L({ nombre: "B", localidad: "Pueblo Fantasma" });
  const { r } = rec([conGeo, sinGeo]);
  const a = r.destinos.find((d) => d.nombre.includes("Luján")), b = r.destinos.find((d) => d.nombre.includes("Fantasma"));
  assert.ok(b, "el destino sin coordenadas tiene que aparecer");
  assert.ok(b.motivos.concat(b.chips || []).some((m) => /ubicaci[oó]n a confirmar/i.test(m)));
  assert.ok(b.puntaje < a.puntaje, "puntaje menor sin coordenadas");
  assert.equal(r.destinos[0].nombre, a.nombre);
});
test("5. sin origen (salida vacia): no filtra por distancia y avisa", () => {
  const lejos = L({ nombre: "LEJOS", localidad: "El Calafate", provincia: "Santa Cruz", region: "Patagonia" });
  const { r } = rec([lejos], { ...PLAN(), salida: "" });
  assert.equal(r.destinos.length, 1);
  assert.equal(r.sinOrigen, true);
  assert.ok(r.avisos.some((a) => /salida|origen/i.test(a)));
});

// ---------------------------------------------------------------- 6-7: presupuesto
test("6. presupuesto: se pasa => marcado con 'pasa'; sin precio nunca se descarta ni se inventa", () => {
  const caro = ALOJ("$500.000 la noche", { localidad: "Uspallata", nombre: "Caro" });
  const barato = ALOJ("$100.000 la noche", { localidad: "Tupungato", nombre: "Barato" });
  const sinPrecio = L({ localidad: "Las Heras", nombre: "SinPrecio" });
  const { r } = rec([caro, barato, sinPrecio], { ...PLAN(), monto: "1500000" }); // con traslado y comida, 800.000 ya no alcanza ni para el barato
  const d = (t) => r.destinos.find((x) => x.nombre.includes(t));
  assert.equal(Math.round(base(d("Uspallata"))), 2000000);
  assert.equal(d("Uspallata").entra, false);
  assert.equal(Math.round(d("Uspallata").pasa), Math.round(d("Uspallata").costo - 1500000));
  assert.equal(d("Tupungato").entra, true);
  assert.equal(d("Las Heras").costo, null);
  assert.equal(d("Las Heras").entra, null);
  assert.ok(d("Las Heras"), "sin precio no se descarta");
});
test("15g. los que se pasan del monto van al final con 'se pasa por $X'", () => {
  const caro = ALOJ("$500.000 la noche", { localidad: "Uspallata", nombre: "Caro", estado: "quiero" });
  const c2 = L({ localidad: "Uspallata", nombre: "mas1" }), c3 = L({ localidad: "Uspallata", nombre: "mas2" });
  const barato = ALOJ("$100.000 la noche", { localidad: "Tupungato", nombre: "Barato" });
  const { r, ctx } = rec([caro, c2, c3, barato], { ...PLAN(), monto: "1500000" });
  assert.match(r.destinos[0].nombre, /Tupungato/);
  assert.match(r.destinos[r.destinos.length - 1].nombre, /Uspallata/);
  ctx.__r = r;
  assert.match(String(run(ctx, "recHTML(__r)")), /se pasa por/i);
});
test("7. precio en USD se convierte con aARS (misma logica que precioNoche)", () => {
  const aloj = ALOJ("USD 100 la noche", { localidad: "Luján de Cuyo" });
  const act = L({ localidad: "Luján de Cuyo", precio: "USD 10 por persona" });
  const { r } = rec([aloj, act]);
  // 100 USD x 1570 x 4 noches + 10 USD x 1570 x 2 personas
  assert.equal(Math.round(base(r.destinos[0])), 100 * 1570 * 4 + 10 * 1570 * 2);
});
test("monto en USD se compara en pesos con el mismo tipo de cambio", () => {
  const aloj = ALOJ("$100.000 la noche");
  const C = rec([aloj], { ...PLAN(), monto: "99999999" }).r.destinos[0].costo; // costo en pesos, con traslado y comida
  const Cmax = rec([aloj], { ...PLAN(), monto: "99999999" }).r.destinos[0].rango.max; // desde F5 «entra» pide que entre el maximo
  const holgado = Math.ceil((Cmax * 1.1) / 1570), justo = Math.floor((C * 0.9) / 1570); // mismo tipo de cambio (1.570) en los dos sentidos
  assert.equal(rec([aloj], { ...PLAN(), moneda: "USD", monto: String(holgado) }).r.destinos[0].entra, true);
  assert.equal(rec([aloj], { ...PLAN(), moneda: "USD", monto: String(justo) }).r.destinos[0].entra, false);
});

// ---------------------------------------------------------------- 8: temporada y alertas
test("8. paso cerrado en invierno saca el destino; finde largo suma el chip", () => {
  const stgo = L({ nombre: "Santiago", localidad: "Santiago", provincia: "Metropolitana", region: "Chile" });
  const luj = L({ nombre: "Lujan", localidad: "Luján de Cuyo" });
  const planInv = { ...PLAN(), desde: "2027-07-10", hasta: "2027-07-13", paises: ["Argentina", "Chile"] };
  const inv = rec([stgo, luj], planInv).r;
  assert.ok(!inv.destinos.some((d) => /Santiago/.test(d.nombre)), "el paso cierra en julio: se saca");
  assert.ok(inv.destinos.some((d) => /Luj/.test(d.nombre)));
  const mar = rec([stgo, luj], { ...PLAN(), paises: ["Argentina", "Chile"] }).r;
  assert.ok(mar.destinos.some((d) => /Santiago/.test(d.nombre)), "en marzo el paso no esta cerrado");
  const d = mar.destinos.find((x) => /Luj/.test(x.nombre));
  assert.ok(d.chips.some((c) => /fin de semana largo/i.test(c)), "24-28/03 es Semana Santa");
});

// ---------------------------------------------------------------- 9-11: reservados, tope 3x3, orden estable
test("9. los reservados van en la franja aparte y no ocupan los 3 destinos", () => {
  const res = L({ estado: "reservado", nombre: "RESERVADO", localidad: "Potrerillos" });
  const a = L({ nombre: "A", localidad: "Luján de Cuyo" });
  const { r } = rec([res, a]);
  assert.deepEqual(r.reservados.map((x) => x.nombre), ["RESERVADO"]);
  assert.ok(!r.destinos.some((d) => d.lugares.some((l) => l.nombre === "RESERVADO")));
  assert.ok(!r.destinos.some((d) => /Potrerillos/.test(d.nombre)), "un destino solo con reservados no es un destino");
});
test("10. agrupa por destino: maximo 3 destinos x 3 lugares", () => {
  const locs = ["Luján de Cuyo", "Las Heras", "Uspallata", "Tupungato", "San Rafael"];
  const ps = locs.flatMap((loc) => [1, 2, 3, 4, 5].map((i) => L({ localidad: loc, nombre: `${loc} ${i}` })));
  const { r } = rec(ps);
  assert.equal(r.destinos.length, 3);
  r.destinos.forEach((d) => assert.ok(d.lugares.length <= 3 && d.lugares.length >= 1));
});
test("10b. mismo nombre de localidad en otra provincia = otro destino", () => {
  const a = L({ localidad: "Santa Rosa", provincia: "Mendoza", nombre: "SR Mendoza" });
  const b = L({ localidad: "Santa Rosa", provincia: "La Pampa", region: "Centro", nombre: "SR Pampa" });
  const { r } = rec([a, b], { ...PLAN(), salida: "" });
  assert.equal(r.destinos.length, 2);
});
test("11. determinismo: mezclar S.places no cambia la salida", () => {
  const locs = ["Luján de Cuyo", "Las Heras", "Uspallata", "Tupungato"];
  const ps = locs.flatMap((loc) => [1, 2, 3].map((i) => L({ localidad: loc, nombre: `${loc} ${i}`, precio: i === 1 ? "$90.000 la noche" : "", tipo: i === 1 ? "alojamiento" : "experiencia" })));
  const a = JSON.stringify(rec(ps).r);
  const mezcla = [...ps].sort((x, y) => (x.id < y.id ? 1 : -1));
  const b = JSON.stringify(rec(mezcla).r);
  assert.equal(a, b);
});
test("12. rendimiento: 455 lugares reales en menos de 500 ms", () => {
  const locs = Object.keys(GEO).filter((k) => !k.startsWith("o|")).map((k) => k);
  const ps = Array.from({ length: 455 }, (_, i) => L({ localidad: ["Luján de Cuyo", "Las Heras", "Uspallata", "Tupungato", "San Rafael", "Potrerillos", "Pueblo " + (i % 40)][i % 7], nombre: "P" + i, precio: i % 3 ? "$20.000 por persona" : "" }));
  const ctx = prep(ps);
  const t0 = Date.now();
  run(ctx, "recomendar(__d.places,S.plan,__d.geo,__d.hoy,__d.vivos)");
  const ms = Date.now() - t0;
  assert.ok(ms < 500, `tardo ${ms} ms`);
  assert.ok(locs.length > 0);
});
test("18. datos corruptos (null, nombre numerico) no rompen la lista", () => {
  const raros = [L({ nombre: 12345, localidad: null, provincia: null, precio: 99, region: undefined }), L({ nombre: null, localidad: "Luján de Cuyo", precio: { x: 1 } }), L({})];
  const ctx = prep(raros);
  ctx.__x = [null, undefined, 5, "texto", ...raros];
  assert.doesNotThrow(() => { const r = run(ctx, "recomendar(__x,S.plan,__d.geo,__d.hoy,__d.vivos)"); ctx.__r = r; run(ctx, "recHTML(__r)"); });
});

// ---------------------------------------------------------------- 13-14: veneno (esc / safeUrl) con control de mutacion
function poison() {
  const v = VENENO;
  return [L({ nombre: v, localidad: v, provincia: v, region: "Cuyo", tipo: "alojamiento", precio: v, nota: v, link: "javascript:alert(1)" }),
    L({ nombre: v, localidad: "Luján de Cuyo", provincia: "Mendoza", tipo: "experiencia", precio: v, nota: v, link: `https://x.com/"><img src=x onerror=alert(1)>` }),
    L({ nombre: v, localidad: "Luján de Cuyo", estado: "reservado", precio: v, link: "javascript:alert(2)" })];
}
function htmlVeneno(codigo = src) {
  const ctx = montar(codigo);
  ctx.__d = { places: poison(), geo: GEO, hoy: HOY, vivos: { x: 1 } };
  run(ctx, `S.mode='ok';S.places=__d.places;S.plan=Object.assign({},PLAN_DEF,{salida:'Mendoza, Mendoza',desde:'2027-03-24',hasta:'2027-03-28',monto:'800000',moneda:${JSON.stringify(VENENO)},paises:['Argentina'],personas:2});S.geo.map=__d.geo;`);
  ctx.__vivos = { [run(ctx, "recomendar(__d.places,S.plan,__d.geo,__d.hoy,{}).destinos.map(d=>d.clave)[0]||'x'")]: { ars: 90000, ts: HOY, tipo: "vivo", dom: VENENO, url: "javascript:alert(3)" } };
  return String(run(ctx, "recHTML(recomendar(__d.places,S.plan,__d.geo,__d.hoy,__vivos))"));
}
test("13. veneno: ninguna etiqueta sin escapar en la tarjeta (nombre, localidad, moneda, nota, dominio)", () => {
  const h = htmlVeneno();
  assert.match(h, /&lt;img src=x/, "el texto del usuario tiene que verse, pero escapado");
  assert.doesNotMatch(h, PELIGRO);
});
test("13b. control de mutacion: sin esc() la prueba del veneno lo detecta", () => {
  const roto = src.replace(/^const esc=.*$/m, 'const esc=v=>String(v??"");');
  assert.notEqual(roto, src);
  assert.match(htmlVeneno(roto), PELIGRO);
});
test("14. link con javascript: no se renderiza (safeUrl)", () => {
  const h = htmlVeneno();
  assert.doesNotMatch(h, /javascript:/i);
});
test("14b. control de mutacion: sin safeUrl() el javascript: llegaria a la tarjeta", () => {
  const roto = src.replace(/^const safeUrl=.*$/m, 'const safeUrl=v=>String(v??"");');
  assert.notEqual(roto, src);
  assert.match(htmlVeneno(roto), /javascript:/i);
});

// ---------------------------------------------------------------- 15: red, refresco en vivo, IA de respaldo
const resp = (j, ok = true, status = 200) => Promise.resolve({ ok, status, json: async () => j });
const LUJAN = () => [ALOJ("$100.000 la noche", { localidad: "Luján de Cuyo", nombre: "Cabaña Luján" })];
function conRed(places, red, plan = PLAN()) {
  const ctx = prep(places, plan, GEO, {}, red);
  const destinos = JSON.parse(run(ctx, "JSON.stringify(recomendar(__d.places,S.plan,__d.geo,__d.hoy,{}).destinos)"));
  ctx.__dest = destinos;
  return { ctx, destinos };
}
const web = (items) => (u) => (u.endsWith("/api/web") ? resp({ resultados: items, cache: false }) : resp({ code: "x" }, false, 400));
const OFICIAL = { url: "https://turismo.mendoza.gob.ar/alojamiento", titulo: "Alojamiento en Luján de Cuyo", resumen: "Cabañas desde $ 95.000 por noche para dos personas." };
const recargar = (ctx) => JSON.parse(run(ctx, "JSON.stringify(recomendar(__d.places,S.plan,__d.geo,Date.now(),S.rec.vivos))"));

test("15. primer pintado sin fetch; el refresco hace como maximo 3 consultas y devuelve una promesa (no bloquea)", async () => {
  const locs = ["Luján de Cuyo", "Las Heras", "Uspallata", "Tupungato", "San Rafael"];
  const ps = locs.map((l) => ALOJ("$100.000 la noche", { localidad: l }));
  const { ctx, destinos } = conRed(ps, web([OFICIAL]));
  run(ctx, "recHTML(recomendar(__d.places,S.plan,__d.geo,__d.hoy,{}))");
  assert.equal(ctx.__llamadas.length, 0, "el primer pintado no toca la red");
  const p = run(ctx, "recRefrescar(__dest,{})");
  assert.ok(p && typeof p.then === "function");
  await p;
  assert.ok(ctx.__llamadas.length >= 1 && ctx.__llamadas.length <= 3, `hizo ${ctx.__llamadas.length} consultas`);
});
test("15b. precio en vivo reemplaza al guardado, queda con fecha y dice 'de hoy' con dominio", async () => {
  const { ctx } = conRed(LUJAN(), web([OFICIAL]));
  await run(ctx, "recRefrescar(__dest,{})");
  const r = recargar(ctx);
  assert.equal(r.destinos[0].precio.tipo, "vivo");
  assert.equal(r.destinos[0].precio.ars, 95000);
  assert.equal(Math.round(base(r.destinos[0])), 95000 * 4);
  ctx.__r = r;
  const h = String(run(ctx, "recHTML(__r)"));
  assert.match(h, /de hoy/i);
  assert.match(h, /turismo\.mendoza\.gob\.ar/);
  assert.ok(ctx.__almacen.ruta2027_rec && /95000/.test(ctx.__almacen.ruta2027_rec), "se guarda con fecha para la proxima vez");
});
test("15c. con fetch caido o tope diario agotado: se ven los guardados con 'guardado', sin error en pantalla", async () => {
  for (const red of [() => Promise.reject(new Error("sin red")), () => resp({ code: "tope_diario" }, false, 429)]) {
    const { ctx } = conRed(LUJAN(), red);
    await run(ctx, "recRefrescar(__dest,{})");
    const r = recargar(ctx);
    assert.equal(r.destinos[0].precio.tipo, "guardado");
    ctx.__r = r;
    const h = String(run(ctx, "recHTML(__r)"));
    assert.match(h, /guardado/i);
    assert.doesNotMatch(h, /error|undefined|NaN|\[object/i);
  }
});
test("15d. precio en vivo ilegible o de otro pais: se descarta y queda el guardado", async () => {
  for (const resumen of ["Cabañas desde $ por noche, consultá", "Cabañas desde CLP 95.000 por noche", "Alquiler desde R$ 480 por noche en la playa", "Entrada $ 95.000 al parque"]) {
    const { ctx } = conRed(LUJAN(), web([{ ...OFICIAL, resumen }]));
    await run(ctx, "recRefrescar(__dest,{})");
    assert.equal(recargar(ctx).destinos[0].precio.tipo, "guardado", resumen);
  }
});
test("15e. ningun destino entra: 'No hay propuestas para $X', minimo y boton; el monto no cambia sin confirmar", () => {
  const caro = ALOJ("$500.000 la noche", { localidad: "Uspallata" });
  const caro2 = ALOJ("$300.000 la noche", { localidad: "Tupungato" });
  const { ctx, r } = rec([caro, caro2]);
  assert.equal(r.nada, true);
  const minimo = Math.round(r.minimo.ars);
  assert.equal(minimo, Math.round(Math.min(...r.destinos.map((d) => d.costo))), "el minimo es el destino mas barato, con traslado y comida");
  assert.ok(minimo > 1200000, "y es mas que el alojamiento solo");
  ctx.__r = r;
  const h = String(run(ctx, "recHTML(__r)"));
  assert.match(h, /No hay propuestas para/);
  assert.ok(h.includes(miles(minimo)), "muestra el minimo real");
  assert.match(h, /Probar con/);
  ctx.confirm = () => false;
  run(ctx, `recAplicarMonto(${minimo})`);
  assert.equal(run(ctx, "S.plan.monto"), "800000", "sin confirmar no cambia");
  ctx.confirm = () => true;
  run(ctx, `recAplicarMonto(${minimo})`);
  assert.equal(run(ctx, "S.plan.monto"), String(minimo));
});
test("15f. sin monto cargado: propone el minimo 'sugerido'; confirmar lo guarda, ignorar no cambia nada", () => {
  const { ctx, r } = rec([ALOJ("$100.000 la noche", { localidad: "Tupungato" }), ALOJ("$150.000 la noche", { localidad: "Uspallata" })], { ...PLAN(), monto: "" });
  const sug = Math.round(r.sugerido.ars);
  assert.equal(sug, Math.round(Math.min(...r.destinos.map((d) => d.costo))), "lo sugerido es el destino mas barato, con traslado y comida");
  assert.ok(sug > 400000);
  ctx.__r = r;
  assert.match(String(run(ctx, "recHTML(__r)")), /sugerido/i);
  assert.equal(run(ctx, "S.plan.monto"), "");
  ctx.confirm = () => true;
  run(ctx, `recAplicarMonto(${sug})`);
  assert.equal(run(ctx, "S.plan.monto"), String(sug));
});
const IA_TEXTO = { url: "https://hotelx.com.ar/tarifas", titulo: "Hotel X", resumen: "Habitación doble 82.500 pesos la noche, desayuno incluido." };
const redIA = (iaRespuesta) => (u) => (u.endsWith("/api/web") ? resp({ resultados: [IA_TEXTO] }) : typeof iaRespuesta === "function" ? iaRespuesta() : resp({ result: iaRespuesta }));
test("15k. extraccion por IA con fetch simulado: monto + dominio y etiqueta 'leido por IA ... a confirmar'", async () => {
  const { ctx } = conRed(LUJAN(), redIA({ monto: 82500, moneda: "ARS", dominio: "hotelx.com.ar" }));
  await run(ctx, "recRefrescar(__dest,{})");
  const r = recargar(ctx);
  assert.equal(r.destinos[0].precio.tipo, "ia");
  assert.equal(r.destinos[0].precio.ars, 82500);
  ctx.__r = r;
  const h = String(run(ctx, "recHTML(__r)"));
  assert.match(h, /leído por IA de hotelx\.com\.ar, a confirmar/);
  assert.doesNotMatch(h, /de hoy/i, "lo leido por IA nunca dice 'precio de hoy' a secas");
});
test("15l. si la IA devuelve un monto que no aparece en el texto de la web, se descarta", async () => {
  const { ctx } = conRed(LUJAN(), redIA({ monto: 99999, moneda: "ARS", dominio: "hotelx.com.ar" }));
  await run(ctx, "recRefrescar(__dest,{})");
  assert.equal(recargar(ctx).destinos[0].precio.tipo, "guardado");
  const { ctx: c2 } = conRed(LUJAN(), redIA({ monto: 82500, moneda: "ARS", dominio: "inventado.com" }));
  await run(c2, "recRefrescar(__dest,{})");
  assert.equal(recargar(c2).destinos[0].precio.tipo, "guardado", "dominio que no vino de la web");
});
test("15m. sin resultados web no se llama a la IA para adivinar un precio", async () => {
  const { ctx } = conRed(LUJAN(), web([]));
  await run(ctx, "recRefrescar(__dest,{})");
  assert.equal(ctx.__llamadas.filter((c) => c.url.endsWith("/api/ia")).length, 0);
});
test("15n. IA sin saldo, no autorizada o con tope: la tarjeta sigue con lo guardado, sin error visible", async () => {
  for (const [code, status] of [["ia_no_autorizada", 403], ["tope_diario", 429], ["sin_saldo", 402], ["network", 500]]) {
    const { ctx } = conRed(LUJAN(), redIA(() => resp({ code }, false, status)));
    await run(ctx, "recRefrescar(__dest,{})");
    const r = recargar(ctx);
    assert.equal(r.destinos[0].precio.tipo, "guardado");
    ctx.__r = r;
    assert.doesNotMatch(String(run(ctx, "recHTML(__r)")), /error|undefined|NaN|\[object/i);
  }
});
test("tope IA: la busqueda automatica de precios nunca gasta cupo de IA (solo «Buscar precios en internet» puede)", async () => {
  const { ctx } = conRed(LUJAN(), redIA({ monto: 82500, moneda: "ARS", dominio: "hotelx.com.ar" }));
  run(ctx, "S.plan.ops=[{titulo:'t',destino:'d',fechas:'f',resumen:'r',moneda:'ARS',total:1,entra:true,lugares:[],costos:[],alojamientos:[],ruta:{ida:[],vuelta:[]},_t:0},null,null]");
  await run(ctx, "recAuto(__dest)");
  assert.ok(ctx.__llamadas.some((c) => c.url.endsWith("/api/web")), "la busqueda automatica si mira la web");
  assert.equal(ctx.__llamadas.filter((c) => c.url.endsWith("/api/ia")).length, 0, "pero 0 llamadas a /api/ia");
  await run(ctx, "recRefrescar(__dest,{forzar:true})");
  assert.ok(ctx.__llamadas.some((c) => c.url.endsWith("/api/ia")), "el boton «Buscar precios en internet» si puede usar la IA");
});
test("tope IA: la busqueda automatica que no encuentra precio no muestra el aviso «No encontré precios»", async () => {
  const { ctx } = conRed(LUJAN(), web([]));
  run(ctx, "S.plan.ops=[{titulo:'t',destino:'d',fechas:'f',resumen:'r',moneda:'ARS',total:1,entra:true,lugares:[],costos:[],alojamientos:[],ruta:{ida:[],vuelta:[]},_t:0},null,null]");
  await run(ctx, "recAuto(__dest)");
  assert.equal(run(ctx, "S.rec.msg"), "");
  await run(ctx, "recRefrescar(__dest,{forzar:true})");
  assert.match(run(ctx, "S.rec.msg"), /No encontré/, "el boton manual si avisa");
});
test("15o/15i. el tope de 12 por dia cuenta web + IA juntas", async () => {
  const { ctx } = conRed(LUJAN(), redIA({ monto: 82500, moneda: "ARS", dominio: "hotelx.com.ar" }));
  run(ctx, "S.rec.uso={d:hoyISO(),n:11}");
  await run(ctx, "recRefrescar(__dest,{})");
  assert.equal(ctx.__llamadas.length, 1, "queda 1 consulta: la web; la IA ya no entra");
  assert.equal(run(ctx, "recUso()"), 12);
  await run(ctx, "recRefrescar(__dest,{forzar:true})");
  assert.equal(ctx.__llamadas.length, 1, "con el tope agotado no hay mas red");
});
test("15h/4a. con precio de menos de 24 h no hay fetch automatico; 'Buscar precios en internet' si consulta", async () => {
  const { ctx } = conRed(LUJAN(), web([OFICIAL]));
  await run(ctx, "recRefrescar(__dest,{})");
  const antes = ctx.__llamadas.length;
  assert.ok(antes >= 1);
  await run(ctx, "recAuto(__dest)");
  assert.equal(ctx.__llamadas.length, antes, "segundo pintado del mismo dia: 0 consultas");
  // el precio ya tiene 2 h: sigue sin refrescarse solo, pero el boton si
  run(ctx, "Object.values(S.rec.vivos).forEach(v=>v.ts=Date.now()-2*3600e3)");
  await run(ctx, "recAuto(__dest)");
  assert.equal(ctx.__llamadas.length, antes);
  await run(ctx, "recRefrescar(__dest,{forzar:true})");
  assert.ok(ctx.__llamadas.length > antes);
});
test("15h2. con el precio viejo (mas de 24 h) se refresca solo, una vez por dia", async () => {
  const { ctx } = conRed(LUJAN(), web([OFICIAL]));
  run(ctx, "S.rec.vivos[__dest[0].clave]={ars:70000,ts:Date.now()-30*3600e3,tipo:'vivo',dom:'viejo.com'}");
  await run(ctx, "recAuto(__dest)");
  const n1 = ctx.__llamadas.length;
  assert.ok(n1 >= 1);
  run(ctx, "Object.values(S.rec.vivos).forEach(v=>v.ts=Date.now()-30*3600e3)");
  await run(ctx, "recAuto(__dest)");
  assert.equal(ctx.__llamadas.length, n1, "ya se intento hoy: no insiste");
});
test("15j. la etiqueta lleva el dominio y nunca dice 'precio para tus fechas'", async () => {
  const { ctx } = conRed(LUJAN(), web([OFICIAL]));
  await run(ctx, "recRefrescar(__dest,{})");
  const r = recargar(ctx);
  ctx.__r = r;
  const h = String(run(ctx, "recHTML(__r)"));
  assert.match(h, /turismo\.mendoza\.gob\.ar/);
  assert.doesNotMatch(h, /precio para tus fechas|cotizaci[oó]n para tus fechas/i);
});
test("reservados: no se refrescan en vivo", async () => {
  const res = L({ estado: "reservado", localidad: "Potrerillos", nombre: "RES" });
  const { ctx, destinos } = conRed([res, ...LUJAN()], web([OFICIAL]));
  await run(ctx, "recRefrescar(__dest,{})");
  assert.ok(!ctx.__llamadas.some((c) => /Potrerillos/.test(JSON.stringify(c.body))));
  assert.ok(destinos.length >= 1);
});

// ---------------------------------------------------------------- 15p: diseno (parte estatica; el resto, en tests/e2e/recomendaciones.py)
test("15p. CSS de la tarjeta: sin px en font-size, sin texto blanco fijo, sin colores nuevos", () => {
  const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || "";
  const reglas = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /(^|[\s,])(#rec\b|\.rc\b|\.rc-|\.c-rec\b)/.test(m[1]));
  assert.ok(reglas.length >= 3, "tiene que haber estilos de la tarjeta (.c-rec / .rc-*)");
  for (const [, sel, cuerpo] of reglas) {
    assert.doesNotMatch(cuerpo, /font-size:\s*[\d.]+px/i, `${sel.trim()} usa px en font-size`);
    assert.doesNotMatch(cuerpo, /color:\s*(#fff\b|#ffffff\b|white\b)/i, `${sel.trim()} usa texto blanco`);
    assert.doesNotMatch(cuerpo, /(^|[;\s])(color|background|border-color)\s*:[^;]*#[0-9a-f]{3,8}\b/i, `${sel.trim()} trae un color fijo nuevo (usar tokens)`);
  }
});
const OP_MIN = "S.plan.ops=[{titulo:'t',destino:'Mendoza',fechas:'f',resumen:'r',moneda:'ARS',total:1000,entra:true,lugares:[],costos:[],alojamientos:[],ruta:{ida:[],vuelta:[]},_t:0},null,null]";
test("la tarjeta va dentro de Planear (con presupuestos armados), despues del ranking y antes del boton 'Armar otras 3 opciones'", () => {
  const ctx = prep([ALOJ("$100.000 la noche")]);
  run(ctx, OP_MIN);
  const h = String(run(ctx, "viewPlanear()"));
  const i = h.indexOf('id="rec"'), j = h.indexOf('id="armar"'), k = h.indexOf("¿Cuándo?");
  assert.ok(i > k && i < j, "orden: fechas, tarjeta, boton");
});
// M2 (pedido del dueño 3/12): antes de armar presupuestos no se ve «Para tus fechas» ni sus botones, y no hay busquedas solas.
test("M2a. sin presupuestos armados no hay tarjeta «Para tus fechas», ni «Buscar precios en internet», ni «Armar otras 3 opciones»", () => {
  for (const ops of ["null", "[null,null,null]"]) {
    const ctx = prep([ALOJ("$100.000 la noche")]);
    run(ctx, "S.plan.ops=" + ops);
    const h = String(run(ctx, "viewPlanear()"));
    assert.doesNotMatch(h, /id="rec"/, "ops=" + ops);
    assert.doesNotMatch(h, /Para tus fechas|Buscar precios en internet|Armar otras 3 opciones/, "ops=" + ops);
    assert.match(h, /Ver 3 presupuestos/, "el boton para armarlos tiene que seguir");
  }
});
test("M2b. con presupuestos armados la tarjeta aparece, con «Buscar precios en internet» y «Armar otras 3 opciones»", () => {
  const ctx = prep([ALOJ("$100.000 la noche")]);
  run(ctx, OP_MIN);
  const h = String(run(ctx, "viewPlanear()"));
  assert.match(h, /Para tus fechas/);
  assert.match(h, /Armar otras 3 opciones/);
});
test("M2c. sin presupuestos armados ninguna busqueda automatica: 0 llamadas a /api/web e /api/ia", async () => {
  const { ctx } = conRed(LUJAN(), web([OFICIAL]));
  run(ctx, "S.plan.ops=null;S.rec.autoHecho=false");
  run(ctx, "viewPlanear();recBind()");
  await run(ctx, "Promise.resolve()");
  assert.equal(run(ctx, "S.rec.autoHecho"), false, "no se marca como hecha");
  assert.equal(ctx.__llamadas.length, 0);
});
test("sin fechas la tarjeta no aparece en Planear", () => {
  const ctx = prep([ALOJ("$100.000 la noche")], { ...PLAN(), desde: "", hasta: "" });
  assert.doesNotMatch(String(run(ctx, "viewPlanear()")), /id="rec"/);
});

// ---------------------------------------------------------------- F9a: cotizacion manda sobre el precio guardado
test("F9a. una cotizacion que cubre las fechas manda sobre el precio guardado y se marca como cotizacion", () => {
  const COT = { v: 95000, cur: "ARS", desde: "2027-03-20", hasta: "2027-03-30", fecha: "2026-11-26", canal: "mail" };
  const { r: sin } = rec([ALOJ("$30.000 la noche", { precioFecha: "2026-11-26" })]);
  const { r: con } = rec([ALOJ("$30.000 la noche", { precioFecha: "2026-11-26", cotizacion: COT })]);
  const a = sin.destinos[0], b = con.destinos[0];
  assert.ok(base(b) > base(a), "con cotizacion de 95.000 la noche el destino cuesta mas que con 30.000");
  const fila = b.filas.find((f) => f.rubro === "alojamiento");
  assert.equal(fila.origen, "cotizacion"); assert.equal(fila.sem, "verde");
  const { r: fuera } = rec([ALOJ("$30.000 la noche", { precioFecha: "2026-11-26", cotizacion: { ...COT, hasta: "2027-03-26" } })]);
  assert.equal(fuera.destinos[0].filas.find((f) => f.rubro === "alojamiento").origen, "guardado");
});

// ---------------------------------------------------------------- M3 reducida: el boton dice lo que hace
test("M3. el boton se llama «Buscar precios en internet», con su ayuda, y ya no dice «Actualizar precios»", () => {
  const ctx = prep([ALOJ("$100.000 la noche")]);
  run(ctx, OP_MIN);
  const h = String(run(ctx, "viewPlanear()"));
  assert.match(h, /id="recAct"[^>]*>Buscar precios en internet</);
  assert.match(h, /Busca el precio por noche publicado en la web para estos 3 destinos\. No consulta a nadie ni reserva\./);
  assert.doesNotMatch(h, /Actualizar precios/);
});
test("M3. mientras busca, el boton dice «Buscando precios…»", () => {
  const ctx = prep([ALOJ("$100.000 la noche")]);
  run(ctx, OP_MIN + ";S.rec.cargando=true");
  const h = String(run(ctx, "viewPlanear()"));
  assert.match(h, /Buscando precios…/);
  assert.doesNotMatch(h, /Actualizando precios/);
});
