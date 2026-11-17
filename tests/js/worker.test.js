const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const firmar = async (claims, kid = "k1") => {
  const { publicKey, privateKey } = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const b64u = (b) => Buffer.from(b).toString("base64url");
  const h = b64u(JSON.stringify({ alg: "RS256", kid })), p = b64u(JSON.stringify(claims));
  const f = b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(h + "." + p)));
  const jwk = await crypto.subtle.exportKey("jwk", publicKey);
  return { jwt: `${h}.${p}.${f}`, jwks: { keys: [{ ...jwk, kid: "k1" }] } };
};
const BUENO = { iss: "https://token.actions.githubusercontent.com", aud: "ruta-2027-worker",
  repository: "luismarceloescudero-debug/ruta-2027", ref: "refs/heads/main", exp: 2e9, nbf: 1e9 };

test("verificar acepta solo el token de la CI de main de este repo", async () => {
  const { verificar } = await import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));
  const ok = await firmar(BUENO);
  assert.equal(await verificar(ok.jwt, ok.jwks, 1.5e9), true);
  for (const cambio of [{ repository: "otro/ruta-2027" }, { ref: "refs/heads/rama" }, { aud: "otro" },
    { iss: "https://evil.example" }, { exp: 1.4e9 }]) {
    const t = await firmar({ ...BUENO, ...cambio });
    assert.equal(await verificar(t.jwt, t.jwks, 1.5e9), false, JSON.stringify(cambio));
  }
  const otraClave = await firmar(BUENO);
  assert.equal(await verificar(ok.jwt, otraClave.jwks, 1.5e9), false, "firma con otra clave");
  const kidMalo = await firmar(BUENO, "k9");
  assert.equal(await verificar(kidMalo.jwt, kidMalo.jwks, 1.5e9), false, "kid desconocido");
  assert.equal(await verificar("basura", ok.jwks), false);
  assert.equal(await verificar("", ok.jwks), false);
});

test("claveValida y primerJSON", async () => {
  const { claveValida, primerJSON } = await import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));
  assert.equal(claveValida("ABCDEFGHIJKLMNOPQRSTUVWXYZ"), true);
  for (const c of ["", "abc", "ABCDEFGHIJKLMNOPQRSTUVWXY1", "ABCDEFGHIJKLMNOPQRSTUVWXYZA", null]) assert.equal(claveValida(c), false, String(c));
  assert.deepEqual(primerJSON('{"a":1}'), { a: 1 });
  assert.deepEqual(primerJSON('```json\n[1,2]\n```'), [1, 2]);
  assert.deepEqual(primerJSON('Acá va: {"titulo":"X"} listo'), { titulo: "X" });
  assert.equal(primerJSON("nada"), null);
});

// ---- /api/ia: motor DeepSeek, lista de codigos permitidos y tope diario ----
const CLAVE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const hashDe = async (c) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ruta2027:" + c)))]
  .map((b) => b.toString(16).padStart(2, "0")).join("");
const cargarWorker = () => import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js"))).then((m) => m.default);

// D1 de mentira: solo entiende la tabla de uso diario de la IA.
const dbFalsa = () => {
  const uso = new Map();
  return { uso, prepare: (sql) => ({ bind: (...a) => ({
    first: async () => { if (!/ia_uso/.test(sql)) return null; const k = a[0] + "|" + a[1]; uso.set(k, (uso.get(k) || 0) + 1); return { n: uso.get(k) }; },
    run: async () => ({}), all: async () => ({ results: [] }) }) }) };
};
const pedir = (w, env, ruta, { clave = CLAVE, body, metodo = "POST" } = {}) =>
  w.fetch(new Request("https://x.test" + ruta, { method: metodo, headers: { authorization: "Clave " + clave, "content-type": "application/json" },
    body: metodo === "GET" ? undefined : JSON.stringify(body || {}) }), env);

test("/api/estado: ia solo es true para un codigo permitido, y devuelve el id para pedir acceso", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE);
  const env = { DEEPSEEK_API_KEY: "k", IA_USUARIOS: u, DB: dbFalsa() };
  assert.deepEqual(await (await pedir(w, env, "/api/estado", { metodo: "GET" })).json(), { ia: true, id: u });
  const otra = "BCDEFGHIJKLMNOPQRSTUVWXYZA";
  const r = await (await pedir(w, env, "/api/estado", { metodo: "GET", clave: otra })).json();
  assert.equal(r.ia, false);
  assert.equal(r.id, await hashDe(otra));
  const sin = await w.fetch(new Request("https://x.test/api/estado"), env);
  assert.deepEqual(await sin.json(), { ia: false });
  assert.deepEqual(await (await pedir(w, { IA_USUARIOS: u, DB: dbFalsa() }, "/api/estado", { metodo: "GET" })).json(), { ia: false, id: u }, "sin ninguna clave de IA");
});

test("/api/ia rechaza codigos que no estan en IA_USUARIOS y no llama al modelo", async () => {
  const w = await cargarWorker();
  let llamadas = 0; const f = globalThis.fetch; globalThis.fetch = async () => { llamadas++; return new Response("{}"); };
  try {
    for (const lista of [undefined, "", "abc,def"]) {
      const r = await pedir(w, { DEEPSEEK_API_KEY: "k", IA_USUARIOS: lista, DB: dbFalsa() }, "/api/ia", { body: { prompt: "hola" } });
      assert.equal(r.status, 403, String(lista));
      assert.equal((await r.json()).code, "ia_no_autorizada");
    }
    const sinClave = await w.fetch(new Request("https://x.test/api/ia", { method: "POST", body: "{}" }), { DEEPSEEK_API_KEY: "k", DB: dbFalsa() });
    assert.equal(sinClave.status, 401);
    const sinIA = await pedir(w, { IA_USUARIOS: await hashDe(CLAVE), DB: dbFalsa() }, "/api/ia", { body: { prompt: "hola" } });
    assert.equal(sinIA.status, 503);
    assert.equal(llamadas, 0);
  } finally { globalThis.fetch = f; }
});

test("/api/ia llama a DeepSeek con la clave del servidor y devuelve el JSON", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE);
  const vistos = []; const f = globalThis.fetch;
  globalThis.fetch = async (url, init) => { vistos.push({ url: String(url), init });
    return new Response(JSON.stringify({ choices: [{ message: { content: '```json\n{"dias":[{"d":1}]}\n```' } }] })); };
  try {
    const env = { DEEPSEEK_API_KEY: "sk-secreta", IA_USUARIOS: u + ",otro", DB: dbFalsa() };
    const r = await pedir(w, env, "/api/ia", { body: { prompt: "Armá un itinerario" } });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { result: { dias: [{ d: 1 }] } });
    assert.equal(vistos.length, 1);
    assert.equal(vistos[0].url, "https://api.deepseek.com/chat/completions");
    assert.equal(vistos[0].init.headers.authorization, "Bearer sk-secreta");
    const cuerpo = JSON.parse(vistos[0].init.body);
    assert.equal(cuerpo.messages[0].role, "user");
    assert.match(cuerpo.messages[0].content, /Armá un itinerario/);
    assert.match(cuerpo.messages[0].content, /JSON válido/);
    assert.ok(cuerpo.model && cuerpo.max_tokens <= 8000);
    const conModelo = await pedir(w, { ...env, IA_MODELO: "otro-modelo" }, "/api/ia", { body: { prompt: "x" } });
    assert.equal(conModelo.status, 200);
    assert.equal(JSON.parse(vistos[1].init.body).model, "otro-modelo");
  } finally { globalThis.fetch = f; }
});

test("/api/ia: tope diario por codigo y errores del modelo", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE);
  let modo = "ok"; const f = globalThis.fetch;
  globalThis.fetch = async () => modo === "ok" ? new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }))
    : modo === "429" ? new Response("", { status: 429 }) : modo === "500" ? new Response("", { status: 500 })
    : new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "texto sin json" } }] }));
  try {
    const env = { DEEPSEEK_API_KEY: "k", IA_USUARIOS: u, IA_TOPE_DIA: "2", DB: dbFalsa() };
    assert.equal((await pedir(w, env, "/api/ia", { body: { prompt: "a" } })).status, 200);
    assert.equal((await pedir(w, env, "/api/ia", { body: { prompt: "b" } })).status, 200);
    const tope = await pedir(w, env, "/api/ia", { body: { prompt: "c" } });
    assert.equal(tope.status, 429);
    assert.equal((await tope.json()).code, "tope_diario");
    for (const [m, st, code] of [["429", 429, "rate_limited"], ["500", 502, "ia_error"], ["texto", 502, "invalid_json"]]) {
      modo = m; const r = await pedir(w, { ...env, IA_TOPE_DIA: "99", DB: dbFalsa() }, "/api/ia", { body: { prompt: "z" } });
      assert.equal(r.status, st, m); const cuerpo = await r.json(); assert.equal(cuerpo.code, code, m);
      if (m === "texto") assert.deepEqual([cuerpo.fin, cuerpo.largo], ["stop", 14]);
    }
  } finally { globalThis.fetch = f; }
});

test("/api/ia: con imagenes usa Claude si hay clave; con DeepSeek solo avisa y no gasta el tope", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE);
  const img = { type: "image/png", data: "AAAA" };
  const f = globalThis.fetch; const urls = [];
  globalThis.fetch = async (url) => { urls.push(String(url)); return new Response(JSON.stringify({ content: [{ type: "text", text: '{"ok":1}' }] })); };
  try {
    const db = dbFalsa();
    const solo = await pedir(w, { DEEPSEEK_API_KEY: "k", IA_USUARIOS: u, DB: db }, "/api/ia", { body: { prompt: "x", images: [img] } });
    assert.equal(solo.status, 422); assert.equal((await solo.json()).code, "sin_imagenes");
    assert.equal(db.uso.size, 0);
    assert.equal(urls.length, 0);
    const ambos = await pedir(w, { DEEPSEEK_API_KEY: "k", ANTHROPIC_API_KEY: "a", IA_USUARIOS: u, DB: dbFalsa() }, "/api/ia", { body: { prompt: "x", images: [img] } });
    assert.equal(ambos.status, 200);
    assert.deepEqual(await ambos.json(), { result: { ok: 1 } });
    assert.equal(urls[0], "https://api.anthropic.com/v1/messages");
  } finally { globalThis.fetch = f; }
});

test("/ir redirige solo a Booking, Airbnb y Google Maps, sin referrer y sin guardar nada", async () => {
  const w = await cargarWorker();
  const pedir = (u) => w.fetch(new Request("https://x.test/ir?u=" + encodeURIComponent(u)), {});
  for (const ok of ["https://www.booking.com/searchresults.es.html?ss=Merlo", "https://www.airbnb.com.ar/s/Merlo/homes?adults=2", "https://www.google.com/maps/dir/?api=1&origin=a&destination=b"]) {
    const r = await pedir(ok);
    assert.equal(r.status, 302, ok);
    assert.equal(r.headers.get("location"), ok);
    assert.equal(r.headers.get("referrer-policy"), "no-referrer");
    assert.equal(r.headers.get("cache-control"), "no-store");
  }
  for (const mal of ["https://evil.example/", "https://www.booking.com.evil.example/x", "http://www.booking.com/x", "javascript:alert(1)", "https://user@www.booking.com/x", "https://www.booking.com:8443/x", "no es url"]) {
    assert.equal((await pedir(mal)).status, 400, mal);
  }
  assert.equal((await w.fetch(new Request("https://x.test/ir"), {})).status, 400);
  assert.equal((await w.fetch(new Request("https://x.test/ir?u=https%3A%2F%2Fwww.booking.com%2F", { method: "POST" }), {})).status, 405);
});

test("/movil: tipos, rutas y archivos válidos para publicar", async () => {
  const { tipoArchivo, archivoMovilValido, claveMovil } = await import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));
  assert.equal(tipoArchivo("movil/expo/static/js/web/index-ab12.js"), "text/javascript; charset=utf-8");
  assert.equal(tipoArchivo("movil/favicon.ico"), "image/x-icon");
  assert.equal(tipoArchivo("movil/algo.exe"), null);
  assert.equal(archivoMovilValido("movil/index.html"), true);
  assert.equal(archivoMovilValido("movil/_expo/static/js/web/index-ab12.js"), true);
  for (const malo of ["index.html", "movil/../index.html", "movil/a b.js", "movil/x.exe", "otro/x.js", "", null])
    assert.equal(archivoMovilValido(malo), false, String(malo));
  assert.equal(claveMovil("/movil"), "movil/index.html");
  assert.equal(claveMovil("/movil/"), "movil/index.html");
  assert.equal(claveMovil("/movil/planear"), "movil/index.html");
  assert.equal(claveMovil("/movil/_expo/static/js/web/i.js"), "movil/_expo/static/js/web/i.js");
});

test("/movil sirve los archivos de KV con su tipo y no toca la web", async () => {
  const w = (await import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")))).default;
  const kv = new Map([["index.html", "<!DOCTYPE html><title>Ruta 2027</title>"], ["movil/index.html", "<!DOCTYPE html><title>movil</title>"],
    ["movil/_expo/static/js/web/i.js", "console.log(1)"]]);
  const env = { SITIO: { get: async (k, t) => { const v = kv.get(k); return v == null ? null : t === "arrayBuffer" ? new TextEncoder().encode(v).buffer : v; } } };
  let r = await w.fetch(new Request("https://x.dev/movil/"), env);
  assert.equal(r.status, 200); assert.match(r.headers.get("content-type"), /text\/html/); assert.match(await r.text(), /movil/);
  r = await w.fetch(new Request("https://x.dev/movil/_expo/static/js/web/i.js"), env);
  assert.match(r.headers.get("content-type"), /javascript/); assert.match(r.headers.get("cache-control"), /immutable/);
  r = await w.fetch(new Request("https://x.dev/movil/nada.js"), env);
  assert.equal(r.status, 404);
  r = await w.fetch(new Request("https://x.dev/"), env);
  assert.match(await r.text(), /Ruta 2027/);
});

test("/_publicar?archivo= guarda un archivo de /movil con token valido y rechaza rutas raras", async () => {
  const w = (await import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")))).default;
  const t = await firmar({ ...BUENO, exp: 4e9, nbf: 1 });
  const kv = new Map();
  const env = { SITIO: { put: async (k, v) => kv.set(k, v) } };
  const orig = globalThis.fetch; globalThis.fetch = async () => new Response(JSON.stringify(t.jwks));
  try {
    const pub = (a, cuerpo = "x") => w.fetch(new Request("https://x.dev/_publicar?archivo=" + encodeURIComponent(a),
      { method: "POST", headers: { authorization: "Bearer " + t.jwt }, body: cuerpo }), env);
    let r = await pub("movil/_expo/static/js/web/i.js", "console.log(1)");
    assert.equal(r.status, 200); assert.equal(kv.has("movil/_expo/static/js/web/i.js"), true);
    for (const malo of ["index.html", "movil/../index.html", "movil/x.exe"]) {
      r = await pub(malo); assert.equal(r.status, 400, malo);
    }
    assert.equal(kv.has("index.html"), false);
  } finally { globalThis.fetch = orig; }
});
