// Guardian de datos (src/almacen.js): decide DONDE se guardan lugares y viajes. La conducta es la que tenia index.html antes de moverlo.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const raiz = path.join(__dirname, "..", "..");
const fuente = fs.readFileSync(path.join(raiz, "src", "almacen.js"), "utf8");
const { crearAlmacen } = require("../../src/almacen.js");

const lugar = (id, x = {}) => ({ id, kind: "place", nombre: id, ...x });
const viaje = (id, x = {}) => ({ id, kind: "trip", nombre: id, ...x });

// Falsos: localStorage y una coleccion estilo Firestore (la misma forma que usan Claude y el Worker).
const storage = (ini = {}) => { const m = { ...ini }; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
function coleccion({ falla = null, desdeCache = false } = {}) {
  const docs = new Map(); const subs = [];
  const emitir = () => subs.forEach((s) => s.cb({ metadata: { fromCache: desdeCache }, docs: [...docs.values()].map((d) => ({ data: () => d })) }));
  return { docs, subs, emitir,
    doc: (id) => ({ set: async (d) => { if (falla) throw falla; docs.set(id, d); emitir(); }, delete: async () => { if (falla) throw falla; docs.delete(id); emitir(); } }),
    onSnapshot(cb, err) { subs.push({ cb, err }); emitir(); return () => {}; } };
}
function armar({ claude = false, worker = false, st = storage() } = {}) {
  return { st, a: crearAlmacen({ claude: { hay: () => claude }, worker: { hay: () => worker }, local: { storage: st, clave: "ruta2027" } }) };
}
const leido = async (a) => { let r = null; a.cargar((d) => { r = d; }); return r; };

test("modo: Claude si hay window.claude.use; si no, worker si hay sesion; si no, local", () => {
  assert.equal(armar({ claude: true, worker: true }).a.modo(), "claude");
  assert.equal(armar({ worker: true }).a.modo(), "worker");
  assert.equal(armar().a.modo(), "local");
});

test("modo se evalua cada vez (la sesion se carga despues de crear el almacen)", () => {
  let w = false;
  const a = crearAlmacen({ claude: { hay: () => false }, worker: { hay: () => w }, local: { storage: storage(), clave: "k" } });
  assert.equal(a.modo(), "local");
  w = true;
  assert.equal(a.modo(), "worker");
});

test("abrir: con coleccion y uid usa la nube; sin base o sin uid cae a local (aunque haya Claude)", () => {
  const { a } = armar({ claude: true });
  assert.equal(a.abrir(coleccion(), null), false);
  assert.equal(a.abrir(null, "u1"), false);
  assert.equal(a.nube(), false);
  assert.equal(a.modo(), "claude", "el modo describe el entorno, no la puerta: los mensajes de 'abri desde Claude' lo usan");
  const db = { collection: (r) => { db.ruta = r; return coleccion(); } };
  assert.equal(a.abrir(db, "u1"), true);
  assert.equal(db.ruta, "data/users/u1");
  assert.equal(a.nube(), true);
});

for (const puerta of ["local", "claude", "worker"]) {
  test(`(${puerta}) guardar y leer el mismo documento; guardar de nuevo reemplaza; borrar lo saca`, async () => {
    const { a } = armar({ claude: puerta === "claude", worker: puerta === "worker" });
    const col = coleccion();
    if (puerta === "local") a.abrir(null, null); else a.abrir({ collection: () => col }, "u");
    let ultimo = null; let definitivo = null;
    a.cargar((d, def) => { ultimo = d; definitivo = def; });
    const l = lugar("p_1", { link: "https://x.com" });
    const r1 = await a.guardar(l);
    if (puerta === "local") assert.deepEqual(r1, [l]); else { assert.equal(r1, undefined); assert.deepEqual(ultimo, [l]); }
    await a.guardar(lugar("p_1", { nombre: "nuevo" }));
    await a.guardar(viaje("t_1"));
    const r2 = await a.borrar(lugar("p_1"));
    const quedan = puerta === "local" ? r2 : ultimo;
    assert.deepEqual(quedan.map((d) => d.id), ["t_1"]);
    assert.equal(definitivo, true);
  });
}

test("local: lo guardado queda en localStorage 'ruta2027' (lugares y luego viajes) y se vuelve a leer", async () => {
  const { a, st } = armar();
  a.abrir(null, null);
  a.cargar(() => {});
  await a.guardar(viaje("t_1"));
  await a.guardar(lugar("p_1"));
  assert.deepEqual(JSON.parse(st.m.ruta2027).map((d) => d.id), ["p_1", "t_1"]);
  const otro = armar({ st }); otro.a.abrir(null, null);
  assert.deepEqual((await leido(otro.a)).map((d) => d.id), ["p_1", "t_1"]);
});

test("local: JSON roto, o que no es una lista, se lee como vacio; sin storage no explota", async () => {
  for (const crudo of ["{no", "{}", "null", ""]) {
    const { a } = armar({ st: storage({ ruta2027: crudo }) }); a.abrir(null, null);
    assert.deepEqual(await leido(a), [], crudo);
  }
  const a = crearAlmacen({ claude: { hay: () => false }, worker: { hay: () => false }, local: { storage: { getItem() { throw new Error("x"); }, setItem() { throw new Error("x"); } }, clave: "k" } });
  a.abrir(null, null);
  assert.deepEqual(await leido(a), []);
  // Desde la auditoria 2/12: si el navegador no deja escribir, se avisa y no queda nada a medias en memoria.
  await assert.rejects(a.guardar(lugar("p_1")), (e) => e.code === "quota_exceeded");
  assert.deepEqual(await leido(a), []);
});

test("local: un lugar nuevo va al final y no reordena viajes (no ordena como la carga inicial)", async () => {
  const { a } = armar(); a.abrir(null, null); a.cargar(() => {});
  await a.guardar(viaje("t_b", { desde: "2027-05-01" }));
  const r = await a.guardar(viaje("t_a", { desde: "2027-01-01" }));
  assert.deepEqual(r.map((d) => d.id), ["t_b", "t_a"]);
});

test("nube: un fallo al guardar se propaga y NO toca el localStorage (no hay copia local de respaldo, como hoy)", async () => {
  const { a, st } = armar({ worker: true });
  const err = { code: "network" };
  a.abrir({ collection: () => coleccion({ falla: err }) }, "u");
  await assert.rejects(a.guardar(lugar("p_1")), (e) => e === err);
  await assert.rejects(a.borrar(lugar("p_1")), (e) => e === err);
  assert.deepEqual(st.m, {});
});

test("nube: cargar avisa si el snapshot vino de cache (definitivo=false) y reenvia los errores", () => {
  const { a } = armar({ claude: true });
  const col = coleccion({ desdeCache: true });
  a.abrir({ collection: () => col }, "u");
  const vistos = []; let errVisto = null;
  a.cargar((d, def) => vistos.push(def), (e) => { errVisto = e; });
  assert.deepEqual(vistos, [false]);
  col.subs[0].err({ code: "x" });
  assert.deepEqual(errVisto, { code: "x" });
});

test("avisoDeError: mismos textos que saveItem: quota_exceeded, tope_escrituras y el resto", () => {
  const { a } = armar();
  assert.equal(a.avisoDeError({ code: "quota_exceeded" }), "Se llenó el espacio de la app. Borrá algunos lugares para seguir agregando.");
  assert.equal(a.avisoDeError({ code: "tope_escrituras" }), "Llegaste al tope de guardados de hoy. Probá mañana.");
  assert.equal(a.avisoDeError({ code: "network" }), "No se pudo guardar el cambio. Revisá tu conexión y probá de nuevo.");
  assert.equal(a.avisoDeError(null), "No se pudo guardar el cambio. Revisá tu conexión y probá de nuevo.");
});

test("el almacen no usa S, document, window, localStorage ni fetch; solo recibe puertas por parametro", () => {
  const codigo = fuente.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
  for (const prohibido of ["S", "document", "window", "localStorage", "sessionStorage", "fetch", "location", "navigator", "render", "setNotice", "apiFetch"]) {
    const re = new RegExp(String.raw`(?<![\w$.])${prohibido}(?![\w$])`, "g");
    assert.deepEqual(codigo.match(re) || [], [], `el almacen usa ${prohibido}`);
  }
});

test("index.html lleva el almacen incrustado una sola vez y coincide con src/almacen.js (armar --check)", () => {
  const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  assert.equal(html.split("/*ALMACEN:inicio*/").length, 2);
  assert.equal(html.split("/*ALMACEN:fin*/").length, 2);
  const r = spawnSync(process.execPath, [path.join(raiz, "tools", "armar.js"), "--check"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

test("index.html decide el almacenamiento solo por el almacen (sin S.col ni window.claude.use sueltos fuera de la entrada)", () => {
  const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  assert.ok(!/S\.col\b/.test(html), "S.col ya no existe");
  assert.ok(!/function (loadLocal|saveLocal)\b/.test(html));
  const sueltos = html.split("\n").filter((l) => /window\.claude/.test(l));
  assert.ok(sueltos.length <= 2, "solo la definicion de la puerta Claude y la eleccion de `use` en init: " + sueltos.length);
});

// Auditoria 2/12 (docs/specs/guardar-o-avisar.md): si el navegador no deja guardar, no se finge el guardado.
const storageLleno = (ini = {}) => { const s = storage(ini); s.setItem = () => { const e = new Error("lleno"); e.name = "QuotaExceededError"; throw e; }; return s; };
test("local: si setItem falla, guardar rechaza con quota_exceeded y la lista vuelve a la de antes", async () => {
  const st = storageLleno({ ruta2027: JSON.stringify([lugar("p_1")]) });
  const { a } = armar({ st });
  await assert.rejects(a.guardar(lugar("p_2")), (e) => e.code === "quota_exceeded");
  assert.deepEqual((await leido(a)).map((d) => d.id), ["p_1"]);
  assert.match(a.avisoDeError({ code: "quota_exceeded" }), /espacio/);
});
test("local: si setItem falla, borrar rechaza y el lugar sigue", async () => {
  const st = storageLleno({ ruta2027: JSON.stringify([lugar("p_1")]) });
  const { a } = armar({ st });
  await assert.rejects(a.borrar(lugar("p_1")), (e) => e.code === "quota_exceeded");
  assert.deepEqual((await leido(a)).map((d) => d.id), ["p_1"]);
});
