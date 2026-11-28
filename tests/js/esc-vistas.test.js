// Recorre las vistas de la app con datos "envenenados" (HTML y comillas en TODOS los textos guardados)
// y comprueba que ningun dato del usuario llegue sin escapar al HTML. Complementa xss.test.js (casos puntuales).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const src = scripts.reduce((a, b) => (b.length > a.length ? b : a), "");

const VENENO = `"><img src=x onerror=alert(1)><b id=pwn>`;
// Peligro real = una etiqueta sin escapar (`<`) o una comilla que cierra un atributo. El texto "onerror=alert" escapado es inofensivo.
const PELIGRO = /<img src=x|<b id=pwn|"><img/;

// Elemento falso: acepta cualquier propiedad o llamada sin romper y guarda lo que se le asigna a innerHTML.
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

function montar(codigo = src) {
  const el = elemento();
  const doc = new Proxy({}, {
    get: (_, k) => (k === "querySelectorAll" ? () => [] : k === "addEventListener" ? () => {} : el),
    set: () => true,
  });
  const almacen = {};
  const ctx = vm.createContext({
    document: doc, URL, URLSearchParams, Date, Math, JSON, Promise, console: { log() {}, warn() {}, error() {} },
    localStorage: { getItem: (k) => almacen[k] ?? null, setItem: (k, v) => { almacen[k] = String(v); }, removeItem: (k) => { delete almacen[k]; } },
    navigator: {}, location: { protocol: "http:", hostname: "localhost", href: "http://localhost/", search: "", origin: "http://localhost" },
    history: { replaceState() {} }, MutationObserver: class { observe() {} }, IntersectionObserver: class { observe() {} },
    fetch: () => Promise.reject(new Error("sin red")), AbortSignal: { timeout: () => ({}) }, AbortController,
    matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {}, requestAnimationFrame: (f) => 0,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    TextEncoder, Intl, Blob: class {}, FileReader: class {}, structuredClone,
    window: {}, alert() {}, confirm: () => false, prompt: () => null,
  });
  ctx.window = ctx;
  try { vm.runInContext(codigo, ctx); } catch (e) { /* init() puede fallar sin DOM real: lo que importa son las funciones ya declaradas */ }
  return ctx;
}

// Cambia todos los textos de un objeto por el veneno, salvo los que la app usa como llave o formato.
const SALVAR = /^(id|kind|tipo|estado|nivel|rol|moneda|cur|desde|hasta|fecha|mes|dia|f|k|u)$/i;
function envenenar(v, clave = "") {
  if (typeof v === "string") return SALVAR.test(clave) ? v : VENENO;
  if (Array.isArray(v)) return v.map((x) => envenenar(x, clave));
  if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = envenenar(v[k], k); return o; }
  return v;
}

const run = (ctx, code) => vm.runInContext(code, ctx);

test("las vistas no dejan pasar HTML de los datos guardados", () => {
  const ctx = montar();
  assert.equal(run(ctx, 'typeof S'), "object", "no se pudo cargar el script de index.html en el contexto de prueba");

  const lugar = { id: "p1", kind: "place", nombre: "X", tipo: "tip", estado: "quiero", localidad: "L", provincia: "P", region: "R", notas: "n", link: "", coleccion: "C" };
  const viaje = { id: "t1", nombre: "V", destino: "D", desde: "2027-01-10", hasta: "2027-01-12", notas: "n", personas: 2, alojamientos: [{ rol: "base", nombre: "A", localidad: "L", noches: 2 }], checklist: [{ t: "c", ok: false }], gastos: [{ n: "g", m: 1 }] };
  ctx.__lugares = [envenenar(lugar), envenenar({ ...lugar, id: "p2" })];
  ctx.__viajes = [envenenar(viaje)];
  run(ctx, "S.places=__lugares; S.trips=__viajes;");

  const salidas = {};
  for (const [nombre, llamada] of [
    ["viewLugares", "viewLugares()"], ["viewTips", "viewTips()"], ["viewCuentas", "viewCuentas()"], ["viewViajes", "viewViajes()"],
    ["viewPlanear", "viewPlanear()"], ["rowHTML", "S.places.map(rowHTML).join('')"], ["chkHTML", "S.trips.map(chkHTML).join('')"],
    ["auditoriaHTML", "auditoriaHTML()"], ["syncHTML", "syncHTML()"],
  ]) {
    try { salidas[nombre] = String(run(ctx, llamada)); }
    catch (e) { salidas[nombre] = null; } // si la vista no corre con estos datos falsos, no se puede afirmar nada de ella
  }

  const probadas = Object.entries(salidas).filter(([, s]) => s !== null && s.length > 0);
  for (const n of ["rowHTML", "viewLugares", "viewTips", "viewViajes", "chkHTML"]) {
    assert.ok(probadas.some(([m]) => m === n), `${n} tiene que haberse probado con el veneno adentro (no corrio o salio vacia)`);
  }
  for (const [nombre, s] of probadas) assert.doesNotMatch(s, PELIGRO, `${nombre} dejo pasar HTML sin escapar`);
});

test("el veneno realmente llega a las vistas (la prueba no es vacia)", () => {
  const ctx = montar();
  ctx.__lugares = [envenenar({ id: "p1", kind: "place", nombre: "X", tipo: "tip", estado: "quiero", localidad: "L", provincia: "P" })];
  run(ctx, "S.places=__lugares;");
  const s = String(run(ctx, "S.places.map(rowHTML).join('')"));
  assert.match(s, /&lt;img src=x/, "el texto del usuario tiene que aparecer, pero escapado");
});

test("control: si esc() no escapara, esta prueba lo detecta", () => {
  const roto = src.replace(/^const esc=.*$/m, "const esc=v=>String(v??\"\");");
  assert.notEqual(roto, src, "no encontre la definicion de esc para romperla");
  const ctx = montar(roto);
  ctx.__lugares = [envenenar({ id: "p1", kind: "place", nombre: "X", tipo: "tip", estado: "quiero", localidad: "L", provincia: "P" })];
  run(ctx, "S.places=__lugares;");
  assert.match(String(run(ctx, "S.places.map(rowHTML).join('')")), PELIGRO);
});

// ---- Presupuestos de la IA (viewPlanear / opsHTML y sus partes): lo que devuelve la IA tambien es "dato no confiable" ----
function opcionVenenosa(i) {
  const e = (o) => envenenar(o);
  return {
    ...e({ titulo: "t", destino: "d, e", fechas: "f", resumen: "r", notaRuta: "n", itinerario: "i", ahorro: "a", reservas: ["r1", "r2"] }),
    moneda: "ARS", total: 1000, entra: true, lugares: [], _t: 0,
    costos: [{ concepto: VENENO, monto: 500 }, { concepto: VENENO, monto: -50, ajuste: true }],
    alojamientos: [{ rol: VENENO, nombre: VENENO, localidad: VENENO, noches: 2, precio_noche: 100 }],
    ruta: {
      ida: [{ lugar: VENENO, tipo: "salida" }, { lugar: VENENO, tipo: VENENO, horas: 3, km: 200 }, { lugar: VENENO, tipo: "base", horas: 2 }],
      vuelta: [{ lugar: VENENO, tipo: "base" }, { lugar: VENENO + "x", tipo: "salida", horas: 5 }],
    },
    detalle: { servicios: [{ tramo: VENENO, horas: 2, combustible: [VENENO], paradores: [VENENO], gomerias: [VENENO], aviso: VENENO }], consejos: VENENO },
  };
}

function conPlan(ctx) {
  ctx.__ops = [0, 1, 2].map(opcionVenenosa);
  run(ctx, `S.plan.ops=__ops; S.plan.nivel=0; S.plan.desde="2027-01-10"; S.plan.hasta="2027-01-12"; S.plan.monto=5000; S.plan.moneda="ARS";
            S.plan.salida=${JSON.stringify(VENENO)}; S.plan.foco=${JSON.stringify(VENENO)}; S.plan.err=${JSON.stringify(VENENO)};
            S.plan.excl=[${JSON.stringify("l:" + VENENO)}]; S.plan.lvErr=[${JSON.stringify(VENENO)}];`);
}

test("los presupuestos de la IA (plan envenenado) no dejan pasar HTML", () => {
  const ctx = montar();
  conPlan(ctx);
  const partes = [["viewPlanear", "viewPlanear()"], ["opsHTML", "opsHTML()"], ["alojHTML", "alojHTML(S.plan.ops[0],2,{desde:'2027-01-10',pers:2})"],
    ["rutaHTML", "rutaHTML(S.plan.ops[0],true)"], ["servHTML", "servHTML(S.plan.ops[0].detalle)"]];
  const salidas = {};
  for (const [n, c] of partes) { try { salidas[n] = String(run(ctx, c)); } catch (e) { salidas[n] = "ERROR " + e.message; } }
  for (const [n] of partes) {
    assert.ok(!salidas[n].startsWith("ERROR"), `${n} no corrio con el plan envenenado: ${salidas[n]}`);
    assert.ok(salidas[n].length > 50, `${n} salio vacia`);
    assert.doesNotMatch(salidas[n], PELIGRO, `${n} dejo pasar HTML sin escapar`);
  }
  assert.match(salidas.opsHTML, /&lt;img src=x/, "el texto de la IA tiene que verse, pero escapado");
});

test("la opcion que no salio muestra el error de la IA escapado", () => {
  const ctx = montar();
  conPlan(ctx);
  run(ctx, "S.plan.ops=[null,null,null]");
  const s = String(run(ctx, "opsHTML()"));
  assert.match(s, /&lt;img src=x/);
  assert.doesNotMatch(s, PELIGRO);
});

test("control: si esc() no escapara, la prueba del plan lo detecta", () => {
  const roto = src.replace(/^const esc=.*$/m, "const esc=v=>String(v??\"\");");
  const ctx = montar(roto);
  conPlan(ctx);
  assert.match(String(run(ctx, "opsHTML()")), PELIGRO);
});

test("la moneda que devuelve la IA tampoco deja pasar HTML (money() la escapa)", () => {
  const ctx = montar();
  conPlan(ctx);
  run(ctx, `S.plan.ops.forEach(o=>o.moneda=${JSON.stringify(VENENO)}); S.plan.moneda=${JSON.stringify(VENENO)};`);
  for (const c of ["opsHTML()", "viewPlanear()", "alojHTML(S.plan.ops[0],2,{desde:'2027-01-10',pers:2})"]) {
    assert.doesNotMatch(String(run(ctx, c)), PELIGRO, `${c} dejo pasar la moneda sin escapar`);
  }
});

// ---- F3 del login (T23 y estados de «Tus dispositivos») ----
const MSG_LOGIN = ["github_caido", "estado_invalido", "no_permitido", "login_no_configurado", "vincular"];

test("T23: ?login=<img onerror> no llega al HTML; un codigo desconocido da el mensaje generico", () => {
  const ctx = montar();
  assert.equal(run(ctx, "typeof loginMsg"), "function", "falta loginMsg()");
  const m = String(run(ctx, `loginMsg(${JSON.stringify(VENENO)})`));
  assert.doesNotMatch(m, /[<>]/);
  assert.ok(m.length > 10);
  for (const c of MSG_LOGIN) assert.ok(String(run(ctx, `loginMsg(${JSON.stringify(c)})`)).length > 10, c);
  run(ctx, `S.loginMsg=loginMsg(${JSON.stringify(VENENO)})`);
  assert.doesNotMatch(String(run(ctx, "viewCuentas()")), PELIGRO);
});

test("«Tus dispositivos»: un estado por situacion y todos pasan por esc()", () => {
  const ctx = montar();
  const sync = (js) => String(run(ctx, `${js};syncHTML()`));
  const nada = sync("SES.ok=false;SES.vinc=false");
  assert.match(nada, /href="\/auth\/github\/login"/, "boton Entrar con GitHub (un enlace, navega la ventana)");
  assert.match(nada, /id="syNew"/, "el codigo sigue andando");
  const pend = sync("SES.ok=true;SES.vinc=false");
  assert.match(pend, /id="syVin"/, "vinculacion guiada");
  assert.doesNotMatch(pend, /id="syNew"/);
  const ok = sync("SES.ok=true;SES.vinc=true");
  assert.match(ok, /Sesión iniciada/);
  assert.match(ok, /id="syOut"/);
  assert.match(ok, /id="syOutAll"/);
  assert.match(ok, /gestor de contraseñas/, "recomienda guardar el codigo de rescate");
});
