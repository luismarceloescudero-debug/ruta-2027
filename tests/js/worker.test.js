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
  repository: "luismarceloescudero-debug/ruta-2027", ref: "refs/heads/main", exp: 2e9, nbf: 1e9,
  job_workflow_ref: "luismarceloescudero-debug/ruta-2027/.github/workflows/publicar.yml@refs/heads/main" };

test("verificar acepta solo el token de la CI de main de este repo", async () => {
  const { verificar } = await import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));
  const ok = await firmar(BUENO);
  assert.equal(await verificar(ok.jwt, ok.jwks, 1.5e9), true);
  for (const cambio of [{ repository: "otro/ruta-2027" }, { ref: "refs/heads/rama" }, { aud: "otro" },
    { iss: "https://evil.example" }, { exp: 1.4e9 },
    { job_workflow_ref: "luismarceloescudero-debug/ruta-2027/.github/workflows/apk.yml@refs/heads/main" },
    { job_workflow_ref: undefined }]) {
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

test("primerJSON con texto enorme y roto no se cuelga (acotado)", async () => {
  const { primerJSON } = await import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));
  const t0 = Date.now();
  assert.equal(primerJSON("{" + "}".repeat(60000)), null);
  assert.ok(Date.now() - t0 < 1500, "tardo " + (Date.now() - t0) + " ms");
  assert.deepEqual(primerJSON('basura {"a":1} cola'), { a: 1 });
});

test("correrChequeos purga ia_uso de hace mas de 30 dias", async () => {
  const { correrChequeos } = await import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));
  const borrados = [];
  const DB = { prepare: (sql) => ({ bind: (...a) => ({
    run: async () => { borrados.push([sql, a]); return {}; },
    first: async () => null, all: async () => ({ results: [] }) }),
    all: async () => ({ results: [] }), first: async () => null, run: async () => ({}) }) };
  try { await correrChequeos({ DB, SITIO: { get: async () => null, put: async () => {} } }, Date.now()); } catch {}
  const d = borrados.find(([sql]) => /DELETE FROM ia_uso/.test(sql));
  assert.ok(d, "no purga ia_uso");
  assert.match(String(d[1][0]), /^\d{4}-\d{2}-\d{2}$/);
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
    const cT = await tope.json();
    assert.equal(cT.code, "tope_diario");
    // el cliente tiene que poder decir CUAL tope es y cuando se renueva (reporte del dueño 3/12, punto 5)
    assert.equal(cT.tope, "ia"); assert.equal(cT.limite, 2);
    const renueva = Date.parse(cT.renueva), ahora = Date.now();
    assert.ok(renueva > ahora && renueva - ahora <= 86400e3 + 1000, "renueva = proxima medianoche UTC: " + cT.renueva);
    assert.equal(new Date(renueva).toISOString().slice(11), "00:00:00.000Z");
    for (const [m, st, code] of [["429", 429, "rate_limited"], ["500", 502, "ia_error"], ["texto", 502, "invalid_json"]]) {
      modo = m; const r = await pedir(w, { ...env, IA_TOPE_DIA: "99", DB: dbFalsa() }, "/api/ia", { body: { prompt: "z" } });
      assert.equal(r.status, st, m); const cuerpo = await r.json(); assert.equal(cuerpo.code, code, m);
      if (m === "texto") assert.deepEqual([cuerpo.fin, cuerpo.largo], ["stop", 14]);
    }
  } finally { globalThis.fetch = f; }
});

test("/api/ia: con imagenes usa Claude si hay clave (Claude gana sobre DeepSeek)", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE);
  const img = { type: "image/png", data: "AAAA" };
  const f = globalThis.fetch; const urls = [];
  globalThis.fetch = async (url) => { urls.push(String(url)); return new Response(JSON.stringify({ content: [{ type: "text", text: '{"ok":1}' }] })); };
  try {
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

// ---- Auditoría 17/11: errores que daban 500 sin control y tope en "0" ----
test("/api/datos con %mal formado responde 400 (no 500)", async () => {
  const w = await cargarWorker();
  for (const metodo of ["PUT", "DELETE"]) {
    const r = await pedir(w, { DB: dbFalsa(), IA_USUARIOS: await hashDe(CLAVE) }, "/api/datos/%E0%A4%A", { metodo, body: { id: "x" } });
    assert.equal(r.status, 400, metodo);
  }
});
test("/api/*: una excepción inesperada devuelve JSON 500, no la página de error de Cloudflare", async () => {
  const w = await cargarWorker();
  const db = { prepare: () => { throw new Error("D1 caída"); } };
  const r = await pedir(w, { DB: db }, "/api/datos", { metodo: "GET" });
  assert.equal(r.status, 500);
  assert.equal((await r.json()).code, "error");
});
test("/api/ia: IA_TOPE_DIA='0' apaga la IA (no vuelve al tope por defecto)", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE); const f = globalThis.fetch; let n = 0;
  globalThis.fetch = async () => { n++; return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] })); };
  try {
    const r = await pedir(w, { DEEPSEEK_API_KEY: "k", IA_USUARIOS: u, IA_TOPE_DIA: "0", DB: dbFalsa() }, "/api/ia", { body: { prompt: "a" } });
    assert.equal(r.status, 429); assert.equal(n, 0);
  } finally { globalThis.fetch = f; }
});
test("/_publicar con token roto responde 401 sin pedir las claves a GitHub", async () => {
  const w = await cargarWorker(); const f = globalThis.fetch; let n = 0;
  globalThis.fetch = async () => { n++; throw new Error("sin red"); };
  try {
    for (const t of ["", "basura", "a.b.!!!"]) {
      const r = await w.fetch(new Request("https://x.test/_publicar", { method: "POST", headers: { authorization: "Bearer " + t }, body: "<!DOCTYPE html>" }), {});
      assert.equal(r.status, 401, t);
    }
    assert.equal(n, 0);
  } finally { globalThis.fetch = f; }
});

// ---- Limites agregados el 18/11: escrituras por IP, iframes ajenos y espera maxima de la IA ----
// D1 de mentira para /api/datos: cuenta el uso diario y responde 0 docs al COUNT.
const dbDatos = () => {
  const uso = new Map();
  return { uso, prepare: (sql) => ({ bind: (...a) => ({
    first: async () => { if (/COUNT/.test(sql)) return { n: 0 }; if (!/ia_uso/.test(sql)) return null; const k = a[0] + "|" + a[1]; uso.set(k, (uso.get(k) || 0) + 1); return { n: uso.get(k) }; },
    run: async () => ({}), all: async () => ({ results: [] }) }) }) };
};
const guardar = (w, env, ip, clave, id = "a") => w.fetch(new Request("https://x.test/api/datos/" + id, { method: "PUT",
  headers: { authorization: "Clave " + clave, "content-type": "application/json", "cf-connecting-ip": ip }, body: JSON.stringify({ id }) }), env);

test("/api/datos PUT: tope diario de escrituras por IP, aunque se inventen codigos nuevos", async () => {
  const w = await cargarWorker(), env = { DB: dbDatos(), ESCRITURAS_TOPE_DIA: "2", IA_USUARIOS: (await Promise.all(["A", "B", "C"].map((x) => hashDe(x.repeat(26))))).join(",") };
  assert.equal((await guardar(w, env, "1.2.3.4", "AAAAAAAAAAAAAAAAAAAAAAAAAA")).status, 200);
  assert.equal((await guardar(w, env, "1.2.3.4", "BBBBBBBBBBBBBBBBBBBBBBBBBB")).status, 200);
  const r = await guardar(w, env, "1.2.3.4", "CCCCCCCCCCCCCCCCCCCCCCCCCC");
  assert.equal(r.status, 429);
  assert.equal((await r.json()).code, "tope_escrituras");
  assert.equal((await guardar(w, env, "5.6.7.8", "CCCCCCCCCCCCCCCCCCCCCCCCCC")).status, 200, "otra IP no se ve afectada");
  assert.ok(![...env.DB.uso.keys()].some((k) => k.includes("1.2.3.4")), "la IP no se guarda en claro");
});

test("la pagina solo se deja meter en un iframe del mismo sitio (M9: ya no de localhost)", async () => {
  const w = await cargarWorker();
  const env = { SITIO: { get: async () => "<html></html>" } };
  const r = await w.fetch(new Request("https://x.test/"), env);
  const csp = r.headers.get("content-security-policy") || "";
  assert.match(csp, /frame-ancestors 'self'(;|$)/);
  assert.doesNotMatch(csp, /localhost|127\.0\.0\.1/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'none'/);
});

test("/api/ia: si el modelo no contesta a tiempo devuelve ia_timeout (504) y le pasa un limite a fetch", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE); const f = globalThis.fetch; let senal = null;
  globalThis.fetch = async (url, init) => { senal = init.signal; throw new DOMException("tarde", "TimeoutError"); };
  try {
    const r = await pedir(w, { DEEPSEEK_API_KEY: "k", IA_USUARIOS: u, DB: dbFalsa() }, "/api/ia", { body: { prompt: "x" } });
    assert.equal(r.status, 504);
    assert.equal((await r.json()).code, "ia_timeout");
    assert.ok(senal, "fetch recibe un AbortSignal");
  } finally { globalThis.fetch = f; }
});
test("/api/datos PUT: con IPv6 el tope cuenta por la red /64, no por la direccion exacta", async () => {
  const w = await cargarWorker(), env = { DB: dbDatos(), ESCRITURAS_TOPE_DIA: "2", IA_USUARIOS: (await Promise.all(["A", "B", "C"].map((x) => hashDe(x.repeat(26))))).join(",") };
  assert.equal((await guardar(w, env, "2001:db8:1:2::1", "AAAAAAAAAAAAAAAAAAAAAAAAAA")).status, 200);
  assert.equal((await guardar(w, env, "2001:0db8:0001:0002:ffff::9", "BBBBBBBBBBBBBBBBBBBBBBBBBB")).status, 200);
  assert.equal((await guardar(w, env, "2001:db8:1:2:aaaa:bbbb:cccc:dddd", "CCCCCCCCCCCCCCCCCCCCCCCCCC")).status, 429, "misma /64");
  assert.equal((await guardar(w, env, "2001:db8:1:3::1", "CCCCCCCCCCCCCCCCCCCCCCCCCC")).status, 200, "otra /64");
});

test("/api/salud sin clave no muestra el detalle interno de los chequeos; con clave si", async () => {
  const w = await cargarWorker();
  const fila = { ts: Date.now(), chequeo: "datos", ok: 0, ms: 5, detalle: "1 documento roto de 4321" };
  const env = { DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: [fila] }) }), all: async () => ({ results: [fila] }) }) } };
  const sin = await (await w.fetch(new Request("https://x.test/api/salud"), env)).json();
  assert.equal(sin.ok, false); assert.deepEqual(sin.fallas, ["datos"]);
  assert.doesNotMatch(JSON.stringify(sin), /4321/);
  const con = await (await pedir(w, { ...env, IA_USUARIOS: await hashDe(CLAVE) }, "/api/salud", { metodo: "GET" })).json();
  assert.match(JSON.stringify(con), /4321/);
});

test("/ir a Google solo deja /maps/ o /maps?, no /mapsalgo", async () => {
  const w = await cargarWorker();
  const ir = (u) => w.fetch(new Request("https://x.test/ir?u=" + encodeURIComponent(u)), {});
  assert.equal((await ir("https://www.google.com/maps/search/?api=1&query=x")).status, 302);
  assert.equal((await ir("https://www.google.com/maps?q=x")).status, 302);
  assert.equal((await ir("https://www.google.com/mapsevil")).status, 400);
  assert.equal((await ir("https://www.google.com/maps%2F..%2Furl?q=https://evil.example")).status, 400);
});

// ---- Fase 4: estaticos (sw.js, manifest, iconos, fuentes) servidos por ruta ----
const sitioEstatico = () => {
  const m = new Map();
  return { m, get: async (k) => m.get(k), put: async (k, v) => { m.set(k, v); } };
};

test("los estaticos se sirven por ruta con su content-type y el resto cae en index.html", async () => {
  const w = await cargarWorker();
  const sitio = sitioEstatico();
  sitio.m.set("index.html", "<!DOCTYPE html><html>Ruta 2027</html>");
  sitio.m.set("sw.js", new TextEncoder().encode("/* sw */").buffer);
  sitio.m.set("manifest.webmanifest", new TextEncoder().encode('{"name":"Ruta 2027"}').buffer);
  sitio.m.set("icons/icon-192.png", new TextEncoder().encode("png").buffer);
  sitio.m.set("fonts/archivo.woff2", new TextEncoder().encode("woff").buffer);
  const env = { SITIO: sitio };

  const sw = await w.fetch(new Request("https://x.test/sw.js"), env);
  assert.equal(sw.status, 200);
  assert.equal(sw.headers.get("content-type"), "application/javascript; charset=utf-8");
  assert.equal(sw.headers.get("cache-control"), "no-cache");
  assert.equal(await sw.text(), "/* sw */");

  const man = await w.fetch(new Request("https://x.test/manifest.webmanifest"), env);
  assert.equal(man.headers.get("content-type"), "application/manifest+json");
  assert.equal(man.headers.get("cache-control"), "no-cache");

  const icono = await w.fetch(new Request("https://x.test/icons/icon-192.png"), env);
  assert.equal(icono.headers.get("content-type"), "image/png");
  assert.equal(icono.headers.get("cache-control"), "public, max-age=31536000, immutable");

  const fuente = await w.fetch(new Request("https://x.test/fonts/archivo.woff2"), env);
  assert.equal(fuente.headers.get("content-type"), "font/woff2");

  const ruta = await w.fetch(new Request("https://x.test/alguna/ruta"), env);
  assert.equal(ruta.status, 200);
  assert.equal(await ruta.text(), "<!DOCTYPE html><html>Ruta 2027</html>");

  const faltante = await w.fetch(new Request("https://x.test/icons/no-existe.png"), env);
  assert.equal(faltante.status, 404);

  const mal = await w.fetch(new Request("https://x.test/icons/../secreto"), env);
  assert.equal(mal.status, 200, "una ruta no estatica cae en index.html, no escapa del KV");
});

test("/_publicar/<ruta> sube estaticos a su clave y rechaza rutas fuera de la lista", async () => {
  const w = await cargarWorker();
  const { jwt, jwks } = await firmar(BUENO);
  const sitio = sitioEstatico();
  const env = { SITIO: sitio };
  const f = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify(jwks));
  try {
    const r = await w.fetch(new Request("https://x.test/_publicar/sw.js", { method: "POST",
      headers: { authorization: "Bearer " + jwt }, body: "console.log(1)" }), env);
    assert.equal(r.status, 200);
    assert.equal(sitio.m.get("sw.js").byteLength, 14);
    const idx = await w.fetch(new Request("https://x.test/_publicar", { method: "POST",
      headers: { authorization: "Bearer " + jwt }, body: "<!DOCTYPE html><html>Ruta 2027</html>" }), env);
    assert.equal(idx.status, 200);
    assert.equal(sitio.m.get("index.html"), "<!DOCTYPE html><html>Ruta 2027</html>");
    assert.equal((await w.fetch(new Request("https://x.test/_publicar/otro.js", { method: "POST",
      headers: { authorization: "Bearer " + jwt }, body: "x" }), env)).status, 400);
    // URL normaliza los .. antes de llegar al worker; la ruta no se reconoce como publicacion y no escribe nada.
    const esc = await w.fetch(new Request("https://x.test/_publicar/icons/../../.dev.vars", { method: "POST",
      headers: { authorization: "Bearer " + jwt }, body: "secreto" }), env);
    assert.notEqual(esc.status, 200);
    assert.equal(sitio.m.has(".dev.vars"), false);
  } finally { globalThis.fetch = f; }
});

test("CSP completa: scripts solo por hash de los inline propios, sin unsafe-inline en script-src", async () => {
  const w = await cargarWorker();
  const js1 = "alert(1)", js2 = "console.log(2)";
  const html = `<!DOCTYPE html><html><body><script>${js1}</script><script src="/x.js"></script><script>${js2}</script></body></html>`;
  const hash = (s) => "'sha256-" + require("node:crypto").createHash("sha256").update(s).digest("base64") + "'";
  const r = await w.fetch(new Request("https://x.test/"), { SITIO: { get: async () => html } });
  const csp = r.headers.get("content-security-policy") || "";
  const dir = (n) => (csp.split(";").map((x) => x.trim()).find((x) => x.startsWith(n + " ")) || "");
  const sc = dir("script-src");
  assert.ok(sc.includes(hash(js1)) && sc.includes(hash(js2)), sc);
  // 'wasm-unsafe-eval' (solo compilar WebAssembly, para el OCR del celular) es lo unico permitido; el eval de JavaScript sigue prohibido.
  assert.match(sc, /'wasm-unsafe-eval'/, "el OCR necesita compilar WebAssembly");
  assert.ok(!/unsafe-inline|unsafe-eval|https:/.test(sc.replace("'wasm-unsafe-eval'", "")), "script-src sin comodines: " + sc);
  assert.match(sc, /'self'/);
  assert.match(dir("connect-src"), /'self'.*router\.project-osrm\.org.*nominatim\.openstreetmap\.org/);
  assert.doesNotMatch(dir("connect-src"), /\*/);
  assert.match(dir("frame-src"), /https:\/\/maps\.google\.com/);
  assert.match(dir("default-src"), /'self'/);
  assert.match(dir("form-action"), /'self'/);
  assert.match(csp, /frame-ancestors 'self'/);
});

test("/version devuelve la huella del codigo desplegado (WORKER_SHA) para que la CI detecte un Worker viejo", async () => {
  const w = await cargarWorker();
  const r = await w.fetch(new Request("https://x.test/version"), { WORKER_SHA: "abc123def456" });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { sha: "abc123def456" });
  const sin = await w.fetch(new Request("https://x.test/version"), {});
  assert.deepEqual(await sin.json(), { sha: null });
});

// ---- Auditoría 24/11: tope con valores inválidos, docs corruptos, id sin validar, cache y script src ----
test("tope: negativo, espacio o no numerico vuelven al valor por defecto; 0 apaga", async () => {
  const { tope } = await import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));
  assert.equal(tope("2", 30), 2);
  assert.equal(tope("0", 30), 0);
  for (const v of ["-5", " ", "  ", "abc", "", null, undefined, "Infinity", "NaN"]) {
    assert.equal(tope(v, 30), 30, String(v));
  }
});

test("/api/datos GET: un documento corrupto no tira 500, se devuelven los sanos", async () => {
  const w = await cargarWorker();
  const env = { DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: [
    { data: '{"kind":"place","id":"p1"}' }, { data: "no es json" }, { data: '{"kind":"trip","id":"t1"}' },
  ] }) }) }) } };
  const r = await pedir(w, env, "/api/datos", { metodo: "GET" });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { docs: [{ kind: "place", id: "p1" }, { kind: "trip", id: "t1" }] });
});

test("/api/datos PUT: id con /, .. o caracteres fuera de [A-Za-z0-9_-] responde 400", async () => {
  const w = await cargarWorker();
  const guardados = [];
  const env = { DB: { prepare: (sql) => ({ bind: (...a) => ({
    first: async () => ({ n: 0 }), run: async () => { guardados.push([sql, a]); return {}; }, all: async () => ({ results: [] }) }) }) }, IA_USUARIOS: await hashDe(CLAVE) };
  for (const id of ["../x", "a/b", "a b", "café"]) {
    const r = await w.fetch(new Request("https://x.test/api/datos/" + encodeURIComponent(id), { method: "PUT",
      headers: { authorization: "Clave " + CLAVE, "content-type": "application/json", "cf-connecting-ip": "1.2.3.4" },
      body: JSON.stringify({ id }) }), env);
    assert.equal(r.status, 400, id);
  }
  assert.equal(guardados.length, 0);
});

test("/api/web: si el cache KV falla, igual devuelve los resultados (no 502)", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE);
  const f = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ results: [{ title: "X", url: "https://example.com/a", content: "c" }] }));
  try {
    const env = { TAVILY_API_KEY: "k", IA_USUARIOS: u, WEB_TOPE_DIA: "99", DB: dbFalsa(),
      SITIO: { get: async () => null, put: async () => { throw new Error("KV caído"); } } };
    const r = await pedir(w, env, "/api/web", { body: { q: "alojamiento merlo" } });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).resultados.length, 1);
  } finally { globalThis.fetch = f; }
});

test("/api/ruta (F8): sin sesion 401; sin clave ORS 503; con clave devuelve forma OSRM y usa el cache", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE);
  const f = globalThis.fetch; let llamadas = 0, visto = null;
  globalThis.fetch = async (url, o) => { llamadas++; visto = { url: String(url), o }; return new Response(JSON.stringify({ features: [{ properties: { summary: { distance: 12345, duration: 600 }, segments: [{ distance: 12345, duration: 600 }] }, geometry: { coordinates: [[-68.8, -32.9], [-68.7, -32.8]] } }] })); };
  try {
    const kv = new Map();
    const env = { ORS_API_KEY: "kORS", IA_USUARIOS: u, DB: dbFalsa(), SITIO: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } } };
    const coords = [[-32.9, -68.8], [-32.8, -68.7]];
    assert.equal((await w.fetch(new Request("https://x.test/api/ruta", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ coords }) }), env)).status, 401);
    const sinKey = await pedir(w, { ...env, ORS_API_KEY: "" }, "/api/ruta", { body: { coords } });
    assert.equal(sinKey.status, 503);
    const r = await pedir(w, env, "/api/ruta", { body: { coords } });
    assert.equal(r.status, 200);
    const j = await r.json(), t = j.routes[0];
    assert.equal(t.distance, 12345); assert.equal(t.duration, 600);
    assert.equal(t.legs.length, 1); assert.equal(t.legs[0].distance, 12345);
    assert.deepEqual(t.geometry.coordinates[0], [-68.8, -32.9]);
    assert.match(visto.url, /api\.heigit\.org\/openrouteservice\/v2\/directions\/driving-car\/geojson/);
    assert.equal(visto.o.headers.authorization || visto.o.headers.Authorization, "kORS");
    assert.deepEqual(JSON.parse(visto.o.body).coordinates[0], [-68.8, -32.9]);
    await pedir(w, env, "/api/ruta", { body: { coords } });
    assert.equal(llamadas, 1, "la segunda va al cache");
  } finally { globalThis.fetch = f; }
});

test("/api/ruta (F8): valida coordenadas y cantidad de puntos; ORS caido da 502", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE);
  const f = globalThis.fetch; let llamadas = 0;
  globalThis.fetch = async () => { llamadas++; return new Response("{}", { status: 500 }); };
  try {
    const env = { ORS_API_KEY: "k", IA_USUARIOS: u, DB: dbFalsa(), SITIO: { get: async () => null, put: async () => {} } };
    for (const coords of [[[0, 0]], "x", [[91, 0], [0, 0]], [[0, 181], [0, 0]], [["a", 1], [2, 3]], Array(12).fill([1, 1])]) {
      assert.equal((await pedir(w, env, "/api/ruta", { body: { coords } })).status, 400, JSON.stringify(coords).slice(0, 40));
    }
    assert.equal(llamadas, 0);
    assert.equal((await pedir(w, env, "/api/ruta", { body: { coords: [[-32.9, -68.8], [-32.8, -68.7]] } })).status, 502);
  } finally { globalThis.fetch = f; }
});

test("/_publicar rechaza un index.html con <script src> externo", async () => {
  const w = await cargarWorker();
  const { jwt, jwks } = await firmar(BUENO);
  const sitio = sitioEstatico();
  const f = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify(jwks));
  try {
    const r = await w.fetch(new Request("https://x.test/_publicar", { method: "POST",
      headers: { authorization: "Bearer " + jwt }, body: '<!DOCTYPE html><script src="https://evil/x.js"></script>' }), { SITIO: sitio });
    assert.equal(r.status, 400);
    assert.equal(sitio.m.has("index.html"), false);
  } finally { globalThis.fetch = f; }
});

// ---- B: modelo abierto en Cloudflare Workers AI (binding AI) ----
const conAI = async (aiRun, { env = {}, body } = {}) => {
  const w = await cargarWorker(), u = await hashDe(CLAVE), vistos = [];
  const e = { IA_USUARIOS: u, DB: dbFalsa(), AI: { run: async (modelo, args) => { vistos.push({ modelo, args }); return aiRun(modelo, args); } }, ...env };
  const r = await pedir(w, e, "/api/ia", { body: body || { prompt: "leé", images: [{ type: "image/png", data: "AAAA" }] } });
  return { r, vistos };
};
test("B: con imagenes y sin claves de pago usa Workers AI (Mistral Small 3.1) con image_url en base64", async () => {
  const { r, vistos } = await conAI(() => ({ choices: [{ message: { content: '{"total":10660}' } }] }));
  assert.equal(r.status, 200); assert.deepEqual((await r.json()).result, { total: 10660 });
  assert.equal(vistos[0].modelo, "@cf/mistralai/mistral-small-3.1-24b-instruct");
  const c = vistos[0].args.messages[0].content;
  assert.equal(c[1].type, "image_url"); assert.equal(c[1].image_url.url, "data:image/png;base64,AAAA");
});
test("B: el modelo se cambia con IA_MODELO_AI; si Workers AI falla da ia_error; si se agota el cupo, rate_limited", async () => {
  const a = await conAI(() => ({ response: "{}" }), { env: { IA_MODELO_AI: "@cf/otro/modelo" } });
  assert.equal(a.vistos[0].modelo, "@cf/otro/modelo"); assert.equal(a.r.status, 200);
  const b = await conAI(() => { throw new Error("boom"); });
  assert.equal(b.r.status, 502); assert.equal((await b.r.json()).code, "ia_error");
  const c = await conAI(() => { throw new Error("you have used up your daily free allocation of 10,000 neurons"); });
  assert.equal(c.r.status, 429); assert.equal((await c.r.json()).code, "rate_limited");
});
test("B: Workers AI es la IA de imagenes antes que DeepSeek; Claude, si hay clave, va primero", async () => {
  const f = globalThis.fetch; let pegoA = "";
  globalThis.fetch = async (u) => { pegoA = String(u); return new Response(JSON.stringify({ content: [{ type: "text", text: "{}" }] })); };
  try {
    const x = await conAI(() => ({ choices: [{ message: { content: "{}" } }] }), { env: { DEEPSEEK_API_KEY: "d" } });
    assert.equal(x.vistos.length, 1); assert.equal(pegoA, "");
    const y = await conAI(() => ({ choices: [] }), { env: { ANTHROPIC_API_KEY: "c" } });
    assert.equal(y.vistos.length, 0); assert.match(pegoA, /anthropic/);
  } finally { globalThis.fetch = f; }
});
test("B: si DeepSeek responde 402 (sin saldo) y hay Workers AI, la consulta sigue en el modelo abierto", async () => {
  const f = globalThis.fetch;
  globalThis.fetch = async () => new Response("{}", { status: 402 });
  try {
    for (const body of [{ prompt: "planea" }, { prompt: "leé", images: [{ type: "image/png", data: "AAAA" }] }]) {
      const x = await conAI(() => ({ choices: [{ message: { content: '{"ok":1}' } }] }), { env: { DEEPSEEK_API_KEY: "d" }, body });
      assert.equal(x.r.status, 200, JSON.stringify(body).slice(0, 20));
      assert.deepEqual((await x.r.json()).result, { ok: 1 });
    }
    const sinAI = await cargarWorker(), u = await hashDe(CLAVE);
    const r = await pedir(sinAI, { DEEPSEEK_API_KEY: "d", IA_USUARIOS: u, DB: dbFalsa() }, "/api/ia", { body: { prompt: "x" } });
    assert.equal(r.status, 402); assert.equal((await r.json()).code, "ia_sin_saldo");
  } finally { globalThis.fetch = f; }
});
test("B: sin imagenes y solo Workers AI tambien responde (texto); sin ninguna IA sigue siendo sin_ia", async () => {
  const x = await conAI(() => ({ response: '{"ok":1}' }), { body: { prompt: "hola" } });
  assert.equal(x.r.status, 200); assert.equal(typeof x.vistos[0].args.messages[0].content, "string");
  const w = await cargarWorker(), u = await hashDe(CLAVE);
  assert.equal((await pedir(w, { IA_USUARIOS: u, DB: dbFalsa() }, "/api/ia", { body: { prompt: "x" } })).status, 503);
});

// ---- Lectura de imagenes con DeepSeek (modelo de vision: https://api-docs.deepseek.com/guides/vision) ----
const IMG = { type: "image/jpeg", data: "QUJD" };
async function conDeepSeek(respuesta, { env = {}, images = [IMG], prompt = "leé el ticket" } = {}) {
  const w = await cargarWorker(), u = await hashDe(CLAVE), vistos = [], f = globalThis.fetch;
  globalThis.fetch = async (url, init) => { vistos.push({ url: String(url), init }); return typeof respuesta === "function" ? respuesta() : new Response(JSON.stringify(respuesta)); };
  try {
    const db = dbFalsa();
    const r = await pedir(w, { DEEPSEEK_API_KEY: "sk-ds", IA_USUARIOS: u, DB: db, ...env }, "/api/ia", { body: { prompt, images } });
    return { r, vistos, db };
  } finally { globalThis.fetch = f; }
}
test("con imagenes y solo clave de DeepSeek: usa el modelo de vision con bloques image_url en base64", async () => {
  const { r, vistos } = await conDeepSeek({ choices: [{ message: { content: '{"monto":52000}' } }] });
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { result: { monto: 52000 } });
  assert.equal(vistos.length, 1);
  assert.equal(vistos[0].url, "https://api.deepseek.com/chat/completions");
  assert.equal(vistos[0].init.headers.authorization, "Bearer sk-ds");
  const c = JSON.parse(vistos[0].init.body);
  assert.equal(c.model, "deepseek-flash", "el modelo de texto (deepseek-chat) no lee imagenes");
  const bloques = c.messages[0].content;
  assert.ok(Array.isArray(bloques));
  assert.equal(bloques[0].type, "text"); assert.match(bloques[0].text, /leé el ticket/); assert.match(bloques[0].text, /JSON válido/);
  assert.deepEqual(bloques[1], { type: "image_url", image_url: { url: "data:image/jpeg;base64,QUJD" } });
});
test("sin imagenes sigue usando el modelo de texto y un contenido de texto simple (nada cambia para el resto)", async () => {
  const { vistos } = await conDeepSeek({ choices: [{ message: { content: "{}" } }] }, { images: [] });
  const c = JSON.parse(vistos[0].init.body);
  assert.equal(c.model, "deepseek-chat"); assert.equal(typeof c.messages[0].content, "string");
});
test("el modelo de vision se cambia con IA_MODELO_VISION sin tocar codigo, y IA_MODELO no lo pisa", async () => {
  const { vistos } = await conDeepSeek({ choices: [{ message: { content: "{}" } }] }, { env: { IA_MODELO_VISION: "otro-vision", IA_MODELO: "texto-x" } });
  assert.equal(JSON.parse(vistos[0].init.body).model, "otro-vision");
});
test("solo se mandan imagenes validas (tipo permitido, datos de texto) y como maximo 5", async () => {
  const mal = [{ type: "application/pdf", data: "AAAA" }, { type: "image/png", data: 5 }, null, { type: "image/svg+xml", data: "AAAA" }];
  const { vistos } = await conDeepSeek({ choices: [{ message: { content: "{}" } }] }, { images: [...mal, ...Array(7).fill(IMG)] });
  const bloques = JSON.parse(vistos[0].init.body).messages[0].content;
  assert.equal(bloques.filter((b) => b.type === "image_url").length, 5);
});
test("si DeepSeek rechaza el pedido con imagenes (400 u otro: el modelo no las lee) responde sin_imagenes, no un error generico", async () => {
  for (const st of [400, 404, 422]) {
    const { r } = await conDeepSeek(() => new Response("{}", { status: st }));
    assert.equal(r.status, 422, "estado " + st); assert.equal((await r.json()).code, "sin_imagenes");
  }
  const { r } = await conDeepSeek(() => new Response("{}", { status: 500 }));
  assert.equal((await r.json()).code, "ia_error", "un 500 sigue siendo un error del servicio");
});
test("la lectura de imagenes cuenta contra el tope diario y no se manda nada sin clave de ningun modelo", async () => {
  const { db } = await conDeepSeek({ choices: [{ message: { content: "{}" } }] });
  assert.ok(db.uso.size > 0, "gasta el tope diario como cualquier pedido de IA");
  const w = await cargarWorker(), u = await hashDe(CLAVE), f = globalThis.fetch; let llamadas = 0;
  globalThis.fetch = async () => { llamadas++; return new Response("{}"); };
  try {
    const r = await pedir(w, { IA_USUARIOS: u, DB: dbFalsa() }, "/api/ia", { body: { prompt: "x", images: [IMG] } });
    assert.equal(r.status, 503); assert.equal(llamadas, 0);
  } finally { globalThis.fetch = f; }
});

test("sin saldo en la cuenta del modelo (402): codigo propio ia_sin_saldo, para texto y para imagenes, y sin reintento ciego", async () => {
  for (const imagenes of [[], [IMG]]) {
    const { r } = await conDeepSeek(() => new Response(JSON.stringify({ error: { message: "Insufficient Balance" } }), { status: 402 }), { images: imagenes });
    assert.equal(r.status, 402, imagenes.length ? "con imagenes" : "con texto");
    assert.equal((await r.json()).code, "ia_sin_saldo");
  }
});

// ---- OCR del celular (A): archivos de Tesseract servidos desde el propio sitio ----
const cargarModulo = () => import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));
const OCR_ARCHIVOS = ["ocr/tesseract.min.js", "ocr/worker.min.js", "ocr/tesseract-core-lstm.wasm.js", "ocr/tesseract-core-simd-lstm.wasm.js", "ocr/tesseract-core-relaxedsimd-lstm.wasm.js", "ocr/lang/spa.traineddata.gz", "ocr/LICENCIAS.txt"];
test("estaticoValido acepta exactamente los archivos del OCR y nada parecido", async () => {
  const { estaticoValido } = await cargarModulo();
  for (const f of OCR_ARCHIVOS) assert.equal(estaticoValido(f), true, f);
  for (const f of ["ocr/", "ocr/otro.js", "ocr/../index.html", "ocr/..%2findex.html", "ocr/lang/eng.traineddata.gz", "ocr/lang/../spa.traineddata.gz", "ocr/lang/spa.traineddata", "ocr//tesseract.min.js", "OCR/tesseract.min.js", "ocr/tesseract.min.js/x", "xocr/tesseract.min.js", "ocr/tesseract-core-evil.wasm.js", "ocr/lang/spa.traineddata.gz.js"]) assert.equal(estaticoValido(f), false, f);
});
test("los archivos del OCR se sirven con su tipo; el idioma NO lleva content-encoding (la libreria lo descomprime sola) y se cachea una semana", async () => {
  const w = await cargarWorker(); const datos = new Uint8Array([31, 139, 8, 0, 1, 2, 3]);
  const SITIO = { get: async (k, t) => (OCR_ARCHIVOS.includes(k) ? (t === "arrayBuffer" ? datos.buffer.slice(0) : "x") : null) };
  const js = await w.fetch(new Request("https://x.test/ocr/tesseract.min.js"), { SITIO });
  assert.equal(js.status, 200); assert.match(js.headers.get("content-type"), /javascript/); assert.equal(js.headers.get("x-content-type-options"), "nosniff");
  assert.match(js.headers.get("cache-control"), /max-age=604800/); assert.doesNotMatch(js.headers.get("cache-control"), /immutable/);
  const gz = await w.fetch(new Request("https://x.test/ocr/lang/spa.traineddata.gz"), { SITIO });
  assert.equal(gz.status, 200); assert.equal(gz.headers.get("content-encoding"), null); assert.match(gz.headers.get("content-type"), /octet-stream/);
  assert.equal((await gz.arrayBuffer()).byteLength, 7);
  const lic = await w.fetch(new Request("https://x.test/ocr/LICENCIAS.txt"), { SITIO });
  assert.match(lic.headers.get("content-type"), /text\/plain/);
  const falta = await w.fetch(new Request("https://x.test/ocr/worker.min.js"), { SITIO: { get: async () => null } });
  assert.equal(falta.status, 404);
});
test("un archivo del OCR no se publica sin el token de la CI ni por fuera de la lista", async () => {
  const w = await cargarWorker();
  const sin = await w.fetch(new Request("https://x.test/_publicar/ocr/tesseract.min.js", { method: "POST", body: "x" }), { SITIO: { put: async () => { throw new Error("no debia escribir"); } } });
  assert.ok([400, 401, 403].includes(sin.status), "estado " + sin.status);
});

// ---- Candado de recursos (auditoria 2/12, docs/specs/candado-recursos.md) ----
test("/api/datos PUT: un codigo inventado (fuera de IA_USUARIOS) no escribe; uno habilitado si", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE);
  const fuera = await guardar(w, { DB: dbDatos() }, "1.2.3.4", "ZZZZZZZZZZZZZZZZZZZZZZZZZZ");
  assert.equal(fuera.status, 403);
  assert.equal((await fuera.json()).code, "no_habilitado");
  assert.equal((await guardar(w, { DB: dbDatos(), IA_USUARIOS: u }, "1.2.3.4", CLAVE)).status, 200);
  const leer = await w.fetch(new Request("https://x.test/api/datos", { headers: { authorization: "Clave ZZZZZZZZZZZZZZZZZZZZZZZZZZ" } }), { DB: dbDatos() });
  assert.equal(leer.status, 200, "leer sigue abierto");
});

test("/api/ruta: un codigo fuera de la lista recibe 403 y no gasta el cupo de ORS", async () => {
  const w = await cargarWorker(); const f = globalThis.fetch; let llamadas = 0;
  globalThis.fetch = async () => { llamadas++; return new Response("{}"); };
  try {
    const env = { ORS_API_KEY: "k", IA_USUARIOS: "otro", DB: dbFalsa(), SITIO: { get: async () => null, put: async () => {} } };
    const r = await pedir(w, env, "/api/ruta", { body: { coords: [[-32.9, -68.8], [-32.8, -68.7]] } });
    assert.equal(r.status, 403);
    assert.equal((await r.json()).code, "no_habilitado");
    assert.equal(llamadas, 0);
  } finally { globalThis.fetch = f; }
});

test("/api/salud: un codigo fuera de la lista ve solo el semaforo", async () => {
  const w = await cargarWorker(), u = await hashDe(CLAVE);
  const fila = { ts: Date.now(), chequeo: "datos", ok: 0, ms: 5, detalle: "1 documento roto de 4321" };
  const db = { prepare: () => ({ bind: () => ({ all: async () => ({ results: [fila] }) }), all: async () => ({ results: [fila] }) }) };
  assert.doesNotMatch(JSON.stringify(await (await pedir(w, { DB: db, IA_USUARIOS: "otro" }, "/api/salud", { metodo: "GET" })).json()), /4321/);
  assert.match(JSON.stringify(await (await pedir(w, { DB: db, IA_USUARIOS: u }, "/api/salud", { metodo: "GET" })).json()), /4321/);
});
