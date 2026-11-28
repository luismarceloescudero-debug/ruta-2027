// F3 de cuentas reales (docs/specs/cuentas-reales.md): datos de referencia por cron. El dolar y las monedas vienen del BCRA
// (Estadisticas Cambiarias v1.0, sin token) y el IPC nacional de la API de Series de Tiempo (INDEC). Se guardan en KV con su fecha;
// el cliente los lee por /api/ref. Si una fuente cae queda el ultimo valor con su fecha. Ningun test toca la red.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const cargar = () => import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));

// Formas reales de las respuestas (recortadas), vistas el 28/11/2026.
const BCRA = { status: 200, metadata: { resultset: { count: 1, offset: 0, limit: 1000 } }, results: { fecha: "2026-11-27", detalle: [
  { codigoMoneda: "ARS", descripcion: "PESO", tipoPase: 0.000623, tipoCotizacion: 0 },
  { codigoMoneda: "BRL", descripcion: "REAL", tipoPase: 0.180587, tipoCotizacion: 289.841986 },
  { codigoMoneda: "CLP", descripcion: "PESO CHILENO", tipoPase: 0.000967, tipoCotizacion: 1.551279 },
  { codigoMoneda: "USD", descripcion: "DOLAR E.E.U.U.", tipoPase: 0, tipoCotizacion: 1605 },
  { codigoMoneda: "UYU", descripcion: "PESO URUGUAYO", tipoPase: 0.024615, tipoCotizacion: 39.506623 } ] } };
const IPC = { data: [["2026-10-01", 12785.9321], ["2026-09-01", 12514.1508], ["2026-08-01", 12276.766]], count: 119, meta: [{ frequency: "month" }] };

const kv = (inicial = {}) => { const m = { ...inicial }; return { m, get: async (k) => (k in m ? m[k] : null), put: async (k, v) => { m[k] = v; } }; };
const red = (rutas) => async (u) => { const x = rutas.find(([re]) => re.test(String(u))); if (!x) throw new Error("sin red: " + u); const v = x[1]; if (v instanceof Error) throw v; return { ok: v.status !== 500, status: v.status || 200, json: async () => v.cuerpo }; };
const BCRA_OK = [/api\.bcra\.gob\.ar/, { cuerpo: BCRA }], IPC_OK = [/apis\.datos\.gob\.ar\/series/, { cuerpo: IPC }];
const con = async (rutas, fn) => { const f = globalThis.fetch; globalThis.fetch = red(rutas); try { return await fn(); } finally { globalThis.fetch = f; } };

test("leerBcra saca dolar, peso chileno, real y uruguayo con su fecha", async () => {
  const { leerBcra } = await cargar();
  assert.deepEqual(leerBcra(BCRA), { fecha: "2026-11-27", usd: 1605, clp: 1.551279, brl: 289.841986, uyu: 39.506623 });
});
test("leerBcra descarta lo que no es un numero positivo o no tiene fecha ISO (no inventa ni guarda basura)", async () => {
  const { leerBcra } = await cargar();
  const roto = (mut) => { const c = JSON.parse(JSON.stringify(BCRA)); mut(c.results); return leerBcra(c); };
  assert.equal(roto((r) => { r.fecha = "ayer"; }), null);
  assert.equal(roto((r) => { r.detalle = r.detalle.filter((x) => x.codigoMoneda !== "USD"); }), null, "sin dolar no hay dato");
  assert.equal(roto((r) => { r.detalle.find((x) => x.codigoMoneda === "USD").tipoCotizacion = -5; }), null);
  assert.equal(roto((r) => { r.detalle.find((x) => x.codigoMoneda === "USD").tipoCotizacion = "1605"; }), null, "un texto no vale");
  assert.equal(leerBcra(null), null);
  assert.equal(leerBcra({}), null);
  // una moneda secundaria rota no tira el dolar: queda null esa sola
  const sinReal = roto((r) => { r.detalle.find((x) => x.codigoMoneda === "BRL").tipoCotizacion = 0; });
  assert.equal(sinReal.usd, 1605); assert.equal(sinReal.brl, null);
});
test("leerIpc devuelve meses ascendentes con su indice y descarta filas rotas", async () => {
  const { leerIpc } = await cargar();
  assert.deepEqual(leerIpc(IPC), [{ mes: "2026-08", indice: 12276.766 }, { mes: "2026-09", indice: 12514.1508 }, { mes: "2026-10", indice: 12785.9321 }]);
  assert.deepEqual(leerIpc({ data: [["2026-10-01", 0], ["x", 5], ["2026-09-01", "1"], ["2026-08-01", 100]] }), [{ mes: "2026-08", indice: 100 }]);
  assert.deepEqual(leerIpc(null), []);
});

test("actualizarRef guarda en KV con fecha y fuente de cada dato", async () => {
  const { actualizarRef } = await cargar(), SITIO = kv();
  const ref = await con([BCRA_OK, IPC_OK], () => actualizarRef({ SITIO }, Date.parse("2026-11-28T08:17:00Z")));
  assert.equal(ref.usd, 1605); assert.equal(ref.clp, 1.551279); assert.equal(ref.fecha, "2026-11-27");
  assert.equal(ref.ipc.length, 3); assert.equal(ref.ipcHasta, "2026-10");
  assert.equal(ref.fuentes.bcra.ok, true); assert.equal(ref.fuentes.ipc.ok, true);
  assert.match(ref.fuentes.bcra.url, /^https:\/\/api\.bcra\.gob\.ar\//);
  assert.deepEqual(JSON.parse(SITIO.m.ref), ref, "lo que sirve /api/ref es lo guardado");
});
test("si el BCRA cae queda el ultimo valor con SU fecha, y el IPC se actualiza igual", async () => {
  const { actualizarRef } = await cargar(), SITIO = kv();
  await con([BCRA_OK, IPC_OK], () => actualizarRef({ SITIO }, 1));
  const ref = await con([[/api\.bcra\.gob\.ar/, new Error("caido")], [/apis\.datos\.gob\.ar\/series/, { cuerpo: { data: [["2026-11-01", 13000]] } }]], () => actualizarRef({ SITIO }, 2));
  assert.equal(ref.usd, 1605, "queda el ultimo valor");
  assert.equal(ref.fecha, "2026-11-27", "con la fecha de cuando se leyo, no con la de hoy");
  assert.equal(ref.fuentes.bcra.ok, false);
  assert.equal(ref.fuentes.ipc.ok, true); assert.equal(ref.ipcHasta, "2026-11");
});
test("una respuesta de error (500, JSON roto o sin datos) no pisa lo guardado", async () => {
  const { actualizarRef } = await cargar(), SITIO = kv();
  await con([BCRA_OK, IPC_OK], () => actualizarRef({ SITIO }, 1));
  for (const mala of [{ status: 500 }, { cuerpo: { status: 200, results: { fecha: "2026-11-30", detalle: [] } } }, { cuerpo: null }]) {
    const ref = await con([[/api\.bcra\.gob\.ar/, mala], [/apis\.datos\.gob\.ar\/series/, { cuerpo: { data: [] } }]], () => actualizarRef({ SITIO }, 3));
    assert.equal(ref.usd, 1605); assert.equal(ref.fecha, "2026-11-27");
    assert.equal(ref.ipc.length, 3, "el IPC viejo se conserva");
  }
});
test("sin KV o con KV roto, actualizarRef no explota", async () => {
  const { actualizarRef } = await cargar();
  const roto = { get: async () => { throw new Error("kv"); }, put: async () => { throw new Error("kv"); } };
  const ref = await con([BCRA_OK, IPC_OK], () => actualizarRef({ SITIO: roto }, 1));
  assert.equal(ref.usd, 1605);
});

test("GET /api/ref es publico, sin datos personales, y devuelve usd, clp, ipc[] y fecha", async () => {
  const w = (await cargar()).default, SITIO = kv();
  await con([BCRA_OK, IPC_OK], async () => { const { actualizarRef } = await cargar(); await actualizarRef({ SITIO }, 1); });
  const r = await w.fetch(new Request("https://x.test/api/ref"), { SITIO, DB: {} });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.usd, 1605); assert.equal(j.clp, 1.551279); assert.equal(j.fecha, "2026-11-27"); assert.ok(Array.isArray(j.ipc) && j.ipc.length === 3);
  assert.equal(r.headers.get("access-control-allow-origin"), null);
  assert.doesNotMatch(JSON.stringify(j), /cookie|clave|token|secret/i);
});
test("GET /api/ref sin datos todavia devuelve nulls y arreglo vacio (no 500)", async () => {
  const w = (await cargar()).default;
  const r = await w.fetch(new Request("https://x.test/api/ref"), { SITIO: kv(), DB: {} });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.usd, null); assert.equal(j.fecha, null); assert.deepEqual(j.ipc, []);
});
test("/api/ref solo acepta GET", async () => {
  const w = (await cargar()).default;
  const r = await w.fetch(new Request("https://x.test/api/ref", { method: "POST", body: "{}" }), { SITIO: kv(), DB: {} });
  assert.ok([404, 405].includes(r.status), "estado " + r.status);
});
test("el cron actualiza la referencia y la anota en la salud como chequeo «ref»", async () => {
  const { correrChequeos } = await cargar(), SITIO = kv();
  const filas = [];
  const DB = { prepare: (sql) => ({ bind: (...a) => ({ run: async () => { filas.push([sql, a]); return {}; }, first: async () => null, all: async () => ({ results: [] }) }), all: async () => ({ results: [] }), first: async () => null, run: async () => ({}) }) };
  await con([BCRA_OK, IPC_OK, [/./, new Error("sin red")]], () => correrChequeos({ DB, SITIO }, Date.now()).catch(() => {}));
  assert.ok(SITIO.m.ref, "el cron guardo la referencia");
  assert.ok(filas.some(([sql, a]) => /INSERT INTO salud/i.test(sql) && a.includes("ref")), "y anoto el chequeo ref");
});
