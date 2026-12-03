// Guardia del service worker (M0): no puede tragarse las redirecciones (/ir, /auth/) ni servir la portada en lugar de
// ellas, y sin red tiene que devolver la portada guardada. Corre sw.js real dentro de un sandbox con red y cache falsos.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const codigo = fs.readFileSync(path.join(__dirname, "..", "..", "sw.js"), "utf8");
const ORIGEN = "https://ruta.test";

// Carga sw.js; `red(url, req)` simula fetch. Devuelve {fetchEvento(url, opts)} que dispara el evento fetch.
function cargar(red) {
  const oyentes = {};
  const guardado = new Map([["/", () => new Response("portada guardada", { status: 200 })]]);
  const cachesFalso = {
    match: async (req) => {
      const u = new URL(typeof req === "string" ? req : req.url, ORIGEN);
      const f = guardado.get(u.pathname);
      return f ? f() : undefined;
    },
    open: async () => ({ match: async () => undefined, put: async () => {}, addAll: async () => {} }),
    keys: async () => [],
    delete: async () => true,
  };
  const self = {
    location: { origin: ORIGEN },
    addEventListener: (n, f) => { oyentes[n] = f; },
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  };
  const ctx = vm.createContext({ self, caches: cachesFalso, fetch: red, crypto: globalThis.crypto, URL, Response, Promise, console });
  vm.runInContext(codigo, ctx);
  return {
    async fetchEvento(url, { mode = "navigate", method = "GET" } = {}) {
      let respuesta = null;
      const e = { request: { url: ORIGEN + url, method, mode }, respondWith: (p) => { respuesta = p; } };
      oyentes.fetch(e);
      return respuesta === null ? null : await respuesta;
    },
  };
}

const redOk = async () => new Response("de la red", { status: 200 });
const redCaida = async () => { throw new TypeError("sin red"); };

test("el service worker NO atiende /ir, /auth/, /api/, /version ni /_publicar (ni navegando ni con fetch)", async () => {
  const sw = cargar(redOk);
  for (const ruta of ["/ir?u=https%3A%2F%2Fwww.booking.com%2F", "/auth/github/login", "/auth/github/callback?code=1",
    "/api/estado", "/api/datos/p_x", "/version", "/_publicar"]) {
    for (const mode of ["navigate", "cors", "same-origin"]) {
      assert.equal(await sw.fetchEvento(ruta, { mode }), null, `${ruta} (${mode}) lo tiene que resolver el navegador, no el SW`);
    }
  }
});

test("el limite del regex: /irlanda, /apiary o /authors NO se excluyen (el SW si las atiende)", async () => {
  const sw = cargar(redOk);
  for (const ruta of ["/irlanda", "/apiary", "/authors", "/versiones"]) {
    assert.notEqual(await sw.fetchEvento(ruta), null, `${ruta} la tiene que atender el SW`);
  }
});

test("una navegacion que responde con redireccion pasa tal cual (no se cambia por la portada)", async () => {
  const redir = async () => ({ ok: false, type: "opaqueredirect", status: 0 });
  const sw = cargar(redir);
  const r = await sw.fetchEvento("/otra-ruta-con-redireccion");
  assert.equal(r.type, "opaqueredirect");
});

test("navegando a / con red devuelve lo de la red", async () => {
  const sw = cargar(redOk);
  assert.equal(await (await sw.fetchEvento("/")).text(), "de la red");
});

test("sin red, navegar devuelve la portada guardada (uso sin conexion)", async () => {
  const sw = cargar(redCaida);
  assert.equal(await (await sw.fetchEvento("/")).text(), "portada guardada");
});

test("si la red devuelve error 500, navegar cae a la portada guardada", async () => {
  const sw = cargar(async () => new Response("roto", { status: 500 }));
  assert.equal(await (await sw.fetchEvento("/")).text(), "portada guardada");
});

test("los archivos del OCR siguen con cache propio (cache primero)", async () => {
  const sw = cargar(redOk);
  const r = await sw.fetchEvento("/ocr/tesseract.min.js", { mode: "no-cors" });
  assert.equal(await r.text(), "de la red");
});
