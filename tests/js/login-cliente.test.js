// F3 del login con GitHub (spec docs/specs/login-github-cookie.md, seccion 10): el cliente de index.html.
// T22: con sesion por cookie y sin codigo en localStorage, la app sincroniza igual y no manda un header vacio.
const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

const CLAVE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const almacen = (v) => ({ getItem: () => v, setItem() {}, removeItem() {} });
const resp = (obj, ok = true) => ({ ok, json: async () => obj });
// Cada prueba junta los pedidos que hizo la app.
function entorno(clave, respuestas = {}) {
  const pedidos = [];
  const fetch = async (ruta, o) => { pedidos.push({ ruta, ...o }); return respuestas[ruta] ? respuestas[ruta] : resp({ docs: [] }); };
  return { pedidos, g: { localStorage: almacen(clave), JSON, AbortSignal, AbortController, setTimeout, clearTimeout, Promise, fetch,
    location: { protocol: "https:" }, document: { hidden: true }, setInterval: () => 0, FileReader: class {} } };
}
const NOMBRES = ["CLAVE_K", "claveGuardada", "SES", "haySesion", "conReintento", "apiFetch", "fueraDeClaude", "sesionCargar"];

test("T22: sin codigo y sin sesion, apiFetch no manda Authorization (antes mandaba 'Clave ' vacio)", async () => {
  const e = entorno("");
  const { apiFetch } = cargar(NOMBRES, e.g);
  await apiFetch("GET", "/api/datos");
  assert.equal(e.pedidos[0].headers.authorization, undefined);
  assert.equal(e.pedidos[0].headers["x-r27"], "1", "las escrituras con cookie piden x-r27");
  assert.equal(e.pedidos[0].credentials, "same-origin");
});

test("T22: con codigo guardado, apiFetch sigue mandando el header Clave (compatibilidad)", async () => {
  const e = entorno(CLAVE);
  const { apiFetch } = cargar(NOMBRES, e.g);
  await apiFetch("GET", "/api/datos");
  assert.equal(e.pedidos[0].headers.authorization, "Clave " + CLAVE);
});

test("T22: haySesion = codigo guardado o sesion completa; una sesion pendiente (sin vinculo) no cuenta", () => {
  const sin = cargar(NOMBRES, entorno("").g);
  assert.equal(sin.haySesion(), false);
  sin.SES.ok = true; sin.SES.vinc = false;
  assert.equal(sin.haySesion(), false, "pendiente: el Worker responde 401 sin_vinculo");
  sin.SES.vinc = true;
  assert.equal(sin.haySesion(), true);
  assert.equal(cargar(NOMBRES, entorno(CLAVE).g).haySesion(), true);
});

test("T22: con sesion por cookie y localStorage vacio, fueraDeClaude NO queda en 'sin clave'", async () => {
  const e = entorno("");
  const m = cargar(NOMBRES, e.g);
  const antes = await m.fueraDeClaude()("db");
  assert.equal(antes, null, "sin sesion no hay base");
  m.SES.ok = true; m.SES.vinc = true;
  const db = await m.fueraDeClaude()("db");
  assert.ok(db && db.collection, "con sesion hay base de datos");
});

test("sesionCargar lee /auth/sesion; si falla o no es JSON queda sin sesion", async () => {
  const bien = cargar(NOMBRES, entorno("", { "/auth/sesion": resp({ sesion: true, vinculada: true }) }).g);
  await bien.sesionCargar();
  assert.deepEqual([bien.SES.ok, bien.SES.vinc], [true, true]);
  const pend = cargar(NOMBRES, entorno("", { "/auth/sesion": resp({ sesion: true, vinculada: false }) }).g);
  await pend.sesionCargar();
  assert.deepEqual([pend.SES.ok, pend.SES.vinc], [true, false]);
  const mal = cargar(NOMBRES, { ...entorno("").g, fetch: async () => { throw new Error("red"); } });
  await mal.sesionCargar();
  assert.deepEqual([mal.SES.ok, mal.SES.vinc], [false, false]);
  const raro = cargar(NOMBRES, entorno("", { "/auth/sesion": resp({ sesion: "si", vinculada: 1 }) }).g);
  await raro.sesionCargar();
  assert.deepEqual([raro.SES.ok, raro.SES.vinc], [false, false], "solo true estricto cuenta");
});

test("sesionCargar con codigo guardado no pide nada (el codigo manda)", async () => {
  const e = entorno(CLAVE);
  const m = cargar(NOMBRES, e.g);
  await m.sesionCargar();
  assert.equal(e.pedidos.length, 0);
});
