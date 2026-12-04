// Punto 4 del reporte del 3/12: «Armar presupuesto» deja opciones vacias y tarda. Causa raiz (medida en la D1 real: el
// contador de la IA llego a 44 contra un tope de 30): (1) el Worker contaba TODA llamada, tambien las rechazadas y las que
// el modelo no pudo contestar, asi que los reintentos gastaban cupo; (2) runLevel tiraba la primera opcion valida si la
// segunda pasada (repetida/tope) fallaba, y la opcion quedaba vacia.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { cargar } = require("./cargar.js");
const { d1 } = require("./d1sqlite.js");

const CLAVE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const hashDe = async (c) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ruta2027:" + c)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const cargarWorker = () => import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js"))).then((m) => m.default);
const pedir = (w, env) => w.fetch(new Request("https://x.test/api/ia", { method: "POST", headers: { authorization: "Clave " + CLAVE, "content-type": "application/json" }, body: JSON.stringify({ prompt: "x" }) }), env);
const usado = (db) => db.db.prepare("SELECT n FROM ia_uso").get()?.n ?? 0;

test("Worker: lo que el proveedor rechazo sin generar (500, 429) no gasta cupo; el JSON roto y el timeout SI (ya gasto tokens)", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE), db = d1(), f = globalThis.fetch;
  const env = { DEEPSEEK_API_KEY: "k", IA_USUARIOS: u, IA_TOPE_DIA: "30", DB: db };
  try {
    for (const resp of [() => new Response("", { status: 500 }), () => new Response("", { status: 429 })]) {
      globalThis.fetch = async () => resp();
      assert.notEqual((await pedir(w, env)).status, 200);
    }
    assert.equal(usado(db), 0, "dos rechazos del proveedor gastaron cupo");
    globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: "sin json" } }] }));
    assert.equal((await pedir(w, env)).status, 502);
    assert.equal(usado(db), 1, "el JSON roto ya gasto tokens: cuenta");
    globalThis.fetch = async () => { const e = new Error("t"); e.name = "TimeoutError"; throw e; };
    assert.equal((await pedir(w, env)).status, 504);
    assert.equal(usado(db), 2, "el timeout cuenta (el modelo puede seguir generando)");
    globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }));
    assert.equal((await pedir(w, env)).status, 200);
    assert.equal(usado(db), 3, "una respuesta buena gasta una");
  } finally { globalThis.fetch = f; }
});

test("Worker: los pedidos rechazados por el tope no siguen sumando (el contador se queda en el tope)", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE), db = d1(), f = globalThis.fetch;
  const env = { DEEPSEEK_API_KEY: "k", IA_USUARIOS: u, IA_TOPE_DIA: "2", DB: db };
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }));
  try {
    const estados = [];
    for (let i = 0; i < 6; i++) estados.push((await pedir(w, env)).status);
    assert.deepEqual(estados, [200, 200, 429, 429, 429, 429]);
    assert.equal(usado(db), 2);
  } finally { globalThis.fetch = f; }
});

test("Worker: una excepcion nuestra (AI.run revienta) devuelve el cupo", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE), db = d1();
  const env = { AI: { run: async () => { throw new TypeError("boom"); } }, IA_USUARIOS: u, DB: db };
  const r = await pedir(w, env);
  assert.notEqual(r.status, 200);
  assert.equal(usado(db), 0);
});

// ---- cliente: runLevel ----
const NOMBRES = ["runLevel", "cleanOp", "norm", "baseLoc", "baseProv", "idxBase", "totFilas", "okPt", "msgIA", "NIVELES"];
const op = (destino, total = 100) => ({ titulo: "t", destino, total, costos: [], alojamientos: [{ rol: "Base", localidad: destino + ", Prov", noches: 1 }], ruta: {}, lugares: [] });
function montar(respuestas, plan = {}) {
  const llamadas = [];
  const S = { places: [], sample: { json: async (pr, o) => { llamadas.push(o); const r = respuestas.shift(); if (r instanceof Error || (r && r.code)) throw r; return r; } },
    plan: { ops: [null, null, null], lv: [false, false, false], lvErr: [], modo: "max", monto: 1000, ...plan } };
  const g = { S, render() {}, savePlan() {}, setTimeout() {}, reelsBuscar() {}, ULT_TOPE: null, Date };
  return { S, llamadas, ...cargar(NOMBRES, g) };
}

test("runLevel: si la segunda pasada falla, queda la primera opcion (antes quedaba vacia)", async () => {
  const m = montar([op("Mendoza", 5000), { code: "ia_error" }], { monto: 1000 }); // 1.ª pasa el tope: se rehace; 2.ª cae
  await m.runLevel(1, "p");
  assert.ok(m.S.plan.ops[1], "la opcion quedo vacia");
  assert.equal(m.S.plan.ops[1].destino, "Mendoza");
  assert.equal(m.S.plan.lv[1], false);
});

test("runLevel: sin la segunda pasada si el tope diario ya se alcanzo, y se conserva la primera", async () => {
  const m = montar([op("Salta", 5000)], { monto: 1000, topeIA: true });
  await m.runLevel(2, "p");
  assert.equal(m.llamadas.length, 1, "gasto otra consulta con el tope alcanzado");
  assert.equal(m.S.plan.ops[2].destino, "Salta");
});

test("runLevel: un tope diario en un nivel avisa a los demas (no gastan reintentos)", async () => {
  const m = montar([{ code: "tope_diario" }]);
  await m.runLevel(0, "p");
  assert.equal(m.S.plan.topeIA, true);
  assert.equal(m.S.plan.ops[0], null);
  assert.match(m.S.plan.lvErr[0], /tope/i);
});

test("runLevel: la primera pasada reintenta como mucho una vez la falla de red (cada reintento tarda hasta 150 s)", async () => {
  const m = montar([op("Tilcara", 100)]);
  await m.runLevel(0, "p");
  assert.equal(m.llamadas[0].reintentos, 1);
});
