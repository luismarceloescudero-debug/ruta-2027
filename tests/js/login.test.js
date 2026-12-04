// Login con GitHub + cookie de sesion: tests del Worker (docs/specs/login-github-cookie.md, seccion 11, T1-T21 + T27-T29).
// Se escribieron ANTES del codigo (F0). Mientras la fase que los hace pasar no este mergeada, cada test va marcado
// `todo` (corre, se ve en el informe, pero no tira abajo la CI). `LOGIN_ESTRICTO=1 node --test tests/js/login.test.js`
// quita las marcas y muestra que fallan de verdad. F1 = sesiones sin GitHub; F2 = OAuth y vinculacion.
// La D1 es SQLite real (d1sqlite.js, con el schema real) y el `fetch` de GitHub es falso: nada toca la red ni un secreto real.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { pathToFileURL } = require("node:url");
const { d1 } = require("./d1sqlite.js");

const RAIZ = path.join(__dirname, "..", "..");
const cargarModulo = () => import(pathToFileURL(path.join(RAIZ, "worker", "worker.js")));
const cargarWorker = () => cargarModulo().then((m) => m.default);

// Marca de fase pendiente (ver arriba). F1 = sesiones sin GitHub (se saca la marca al hacerse).
const pend = (fase) => (process.env.LOGIN_ESTRICTO ? {} : { todo: "pendiente " + fase });
const F1 = {};
const F2 = {};

const DIA = 86400e3;
const CLAVE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", OTRA = "BCDEFGHIJKLMNOPQRSTUVWXYZA";
const GH = 4242, GH2 = 777; // ids de prueba, inventados
const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const hashDe = (c) => sha("ruta2027:" + c);
const SITIO = { get: async () => null, put: async () => {} };
// Codigos habilitados (candado 2/12: solo IA_USUARIOS o cookie escriben). sha256("ruta2027:"+CLAVE) y de OTRA.
const HABILITADOS = "4c8f0d12b766ad2a09be533c0dd5e85cd82358f3f2e53b45daa8b74b1652a779,f322224a1874804298342f4291a5f3c544fbc867d26df0a8a932bb53bc14f53a";
const nuevoEnv = (extra = {}) => ({ DB: d1(), SITIO, GITHUB_PERMITIDOS: String(GH), IA_USUARIOS: HABILITADOS, ...extra });

// Crea una sesion directo en D1 (el contrato de la tabla es el del spec, seccion 7). Devuelve el token en claro.
async function sembrar(env, o = {}) {
  const t = Date.now(), token = o.token || randomBytes(32).toString("base64url");
  const f = { gh: GH, u: await hashDe(CLAVE), creada: t - DIA, ultimo: t, vence: t + 90 * DIA, emitida: t - DIA, rota: null, ua: null, red: null, ...o };
  await env.DB.prepare("INSERT INTO sesiones (th, gh, u, creada, ultimo, vence, emitida, rota, ua, red) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(await sha(token), f.gh, f.u, f.creada, f.ultimo, f.vence, f.emitida, f.rota, f.ua, f.red).run();
  return token;
}
const sesionesDe = async (env, gh) => (await env.DB.prepare("SELECT * FROM sesiones WHERE gh = ?").bind(gh).all()).results;
const CSRF_OK = { "x-r27": "1", origin: "https://x.test", "sec-fetch-site": "same-origin" };
const pedir = (w, env, ruta, { metodo = "GET", token, clave, body, h = {}, csrf = false, host = "https://x.test" } = {}) => {
  const headers = { ...(token ? { cookie: "__Host-r27_s=" + token } : {}), ...(clave ? { authorization: "Clave " + clave } : {}),
    ...(csrf ? CSRF_OK : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...h };
  return w.fetch(new Request(host + ruta, { method: metodo, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env);
};
const tokenDe = (r) => (/__Host-r27_s=([^;]*)/.exec(r.headers.get("set-cookie") || "") || [])[1];

// ================= F1: sesiones sin GitHub =================

test("T1: cookie de sesion sin fila en D1 -> 401 en /api/datos", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  const r = await pedir(w, env, "/api/datos", { token: randomBytes(32).toString("base64url") });
  assert.equal(r.status, 401);
  assert.equal((await r.json()).code, "sin_clave");
});

test("T2/C4: cookie valida de un gh permitido -> mismos docs que con el codigo", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  for (const id of ["a", "b"]) {
    const r = await pedir(w, env, "/api/datos/" + id, { metodo: "PUT", clave: CLAVE, body: { id, kind: "place", nombre: "Lugar " + id } });
    assert.equal(r.status, 200);
  }
  const token = await sembrar(env);
  const conCodigo = await (await pedir(w, env, "/api/datos", { clave: CLAVE })).json();
  const rc = await pedir(w, env, "/api/datos", { token });
  assert.equal(rc.status, 200);
  assert.deepEqual(await rc.json(), conCodigo);
  assert.equal(conCodigo.docs.length, 2);
  // Escribir con la cookie tambien llega a la misma cuenta.
  assert.equal((await pedir(w, env, "/api/datos/c", { metodo: "PUT", token, csrf: true, body: { id: "c", kind: "place", nombre: "C" } })).status, 200);
  assert.equal((await (await pedir(w, env, "/api/datos", { clave: CLAVE })).json()).docs.length, 3);
});

test("T8: el codigo viejo (header Clave) sigue andando con y sin cookie; el header gana sobre una cookie ajena", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  assert.equal((await pedir(w, env, "/api/datos/a", { metodo: "PUT", clave: CLAVE, body: { id: "a", kind: "place" } })).status, 200);
  assert.equal((await pedir(w, env, "/api/datos", { clave: CLAVE })).status, 200);
  const ajena = await sembrar(env, { u: await hashDe(OTRA) });
  const r = await (await pedir(w, env, "/api/datos", { clave: CLAVE, token: ajena })).json();
  assert.equal(r.docs.length, 1, "con header y cookie de otra cuenta gana el header");
  const sinTablas = { DB: { prepare: () => { throw new Error("sin tablas"); } } };
  assert.equal((await pedir(w, { ...sinTablas, SITIO }, "/api/estado", { clave: CLAVE })).status, 200, "el header no necesita las tablas nuevas");
  // Invariantes: sin credenciales no hay usuario y /api/estado devuelve lo de siempre.
  const sin = await pedir(w, env, "/api/estado");
  assert.deepEqual(await sin.json(), { ia: false });
  assert.equal((await pedir(w, env, "/api/datos")).status, 401);
  const { usuario } = await cargarModulo();
  assert.equal(await usuario(new Request("https://x.test/api/datos"), env), null);
  assert.equal(await usuario(new Request("https://x.test/api/datos", { headers: { authorization: "Clave " + CLAVE } }), env), await hashDe(CLAVE));
});

test("T10: sesion pendiente (sin vinculo) no lee ni escribe datos: 401 sin_vinculo", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  const token = await sembrar(env, { u: null, vence: Date.now() + 30 * 60e3 });
  const r = await pedir(w, env, "/api/datos", { token });
  assert.equal(r.status, 401);
  assert.equal((await r.json()).code, "sin_vinculo");
  const p = await pedir(w, env, "/api/datos/x", { metodo: "PUT", token, csrf: true, body: { id: "x", kind: "place" } });
  assert.equal(p.status, 401);
  assert.equal((await p.json()).code, "sin_vinculo");
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM docs").first()).n, 0);
  const e = await (await pedir(w, env, "/api/estado", { token })).json();
  assert.equal(e.ia, false);
  assert.equal(e.id, undefined, "una sesion pendiente no tiene id de cuenta");
});

test("T11: POST /auth/salir revoca ese token; salir-todas revoca todas las del gh", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  const a = await sembrar(env), b = await sembrar(env), otro = await sembrar(env, { gh: GH2 });
  assert.equal((await pedir(w, env, "/api/datos", { token: a })).status, 200);
  const s = await pedir(w, env, "/auth/salir", { metodo: "POST", token: a, csrf: true });
  assert.equal(s.status, 200);
  assert.match(s.headers.get("set-cookie"), /__Host-r27_s=;/);
  assert.match(s.headers.get("set-cookie"), /Max-Age=0/);
  assert.equal((await pedir(w, env, "/api/datos", { token: a })).status, 401, "el mismo token despues = 401");
  assert.equal((await pedir(w, env, "/api/datos", { token: b })).status, 200, "salir cierra solo esta sesion");
  const c = await sembrar(env);
  const t = await pedir(w, env, "/auth/salir-todas", { metodo: "POST", token: c, csrf: true });
  assert.equal(t.status, 200);
  for (const x of [b, c]) assert.equal((await pedir(w, env, "/api/datos", { token: x })).status, 401);
  assert.equal((await sesionesDe(env, GH)).length, 0);
  assert.equal((await sesionesDe(env, GH2)).length, 1, "las sesiones de otro gh no se tocan");
  assert.ok(otro);
});

test("T12: sacar el id de GITHUB_PERMITIDOS mata la sesion existente en el siguiente pedido (y los ids mal escritos no cuentan)", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv({ GITHUB_PERMITIDOS: GH + "," + GH2 });
  const token = await sembrar(env);
  assert.equal((await pedir(w, env, "/api/datos", { token })).status, 200);
  env.GITHUB_PERMITIDOS = String(GH2);
  assert.equal((await pedir(w, env, "/api/datos", { token })).status, 401);
  assert.equal((await sesionesDe(env, GH)).length, 1, "la fila sigue en D1: la mata la lista, no el borrado");
  for (const lista of [undefined, "", " , ", "abc", "0" + GH, GH + "x", "-" + GH]) {
    env.GITHUB_PERMITIDOS = lista;
    assert.equal((await pedir(w, env, "/api/datos", { token })).status, 401, "cerrado por defecto con " + JSON.stringify(lista));
  }
  env.GITHUB_PERMITIDOS = " 1 , " + GH + " ";
  assert.equal((await pedir(w, env, "/api/datos", { token })).status, 200, "espacios alrededor se toleran");
});

test("T13/C6: la cookie sale __Host-, HttpOnly, Secure, Path=/, SameSite=Lax, sin Domain, Max-Age <= 400 dias", F1, async () => {
  const { cookieSesion, cookieBorrar } = await cargarModulo();
  for (const c of [cookieSesion("tok_de_prueba"), cookieBorrar()]) {
    assert.match(c, /^__Host-r27_s=/);
    for (const a of ["HttpOnly", "Secure", "Path=/", "SameSite=Lax"]) assert.ok(c.includes(a), a + " en " + c);
    assert.ok(!/domain/i.test(c));
  }
  assert.match(cookieBorrar(), /Max-Age=0/);
  const max = +/Max-Age=(\d+)/.exec(cookieSesion("x"))[1];
  assert.ok(max > 0 && max <= 34560000, "Max-Age " + max);
  // Y la que sale de verdad en la rotacion.
  const w = await cargarWorker(), env = nuevoEnv();
  const token = await sembrar(env, { creada: Date.now() - 40 * DIA, emitida: Date.now() - 40 * DIA });
  const sc = (await pedir(w, env, "/api/datos", { token })).headers.get("set-cookie");
  assert.match(sc, /^__Host-r27_s=[\w-]{40,}; /);
  for (const a of ["HttpOnly", "Secure", "Path=/", "SameSite=Lax"]) assert.ok(sc.includes(a), a);
  assert.ok(+/Max-Age=(\d+)/.exec(sc)[1] <= 34560000);
});

test("T14: CSRF: escribir con cookie exige x-r27, Origin propio y Sec-Fetch-Site same-origin; con Clave valida no se exige", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  const token = await sembrar(env);
  const poner = (h, extra = {}) => pedir(w, env, "/api/datos/x", { metodo: "PUT", token, body: { id: "x", kind: "place" }, h, ...extra });
  assert.equal((await poner({})).status, 403, "sin nada");
  assert.equal((await poner({ origin: "https://x.test", "sec-fetch-site": "same-origin" })).status, 403, "sin x-r27");
  const casos = [{ origin: "https://evil.example" }, { origin: "null" }, { "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site" }, { "sec-fetch-site": "none" }];
  for (const c of casos) {
    const r = await poner({ ...CSRF_OK, ...c });
    assert.equal(r.status, 403, JSON.stringify(c));
    assert.equal((await r.json()).code, "csrf");
  }
  assert.equal((await poner({ "x-r27": "1" })).status, 200, "sin Origin ni Sec-Fetch-Site alcanza con x-r27");
  assert.equal((await poner(CSRF_OK)).status, 200);
  assert.equal((await pedir(w, env, "/api/datos/x", { metodo: "DELETE", token, h: { origin: "https://evil.example", "x-r27": "1" } })).status, 403);
  assert.equal((await pedir(w, env, "/api/datos/x", { metodo: "DELETE", token, csrf: true })).status, 200);
  // Las lecturas con cookie no piden nada.
  assert.equal((await pedir(w, env, "/api/datos", { token, h: { "sec-fetch-site": "cross-site" } })).status, 200);
  // Con codigo valido no se exige (el navegador no lo manda solo); con codigo invalido cae a la cookie y ahi si se exige.
  assert.equal((await pedir(w, env, "/api/datos/y", { metodo: "PUT", clave: CLAVE, body: { id: "y", kind: "place" } })).status, 200);
  assert.equal((await pedir(w, env, "/api/datos/y", { metodo: "PUT", clave: CLAVE, token, body: { id: "y", kind: "place" } })).status, 200, "header valido + cookie: gana el header");
  assert.equal((await pedir(w, env, "/api/datos/y", { metodo: "PUT", clave: "INVALIDO", token, body: { id: "y", kind: "place" } })).status, 403);
});

test("T15: rotacion: tras 30 dias el token viejo sigue 2 min y luego 401; el nuevo sirve", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  const viejo = await sembrar(env, { emitida: Date.now() - 31 * DIA });
  const r = await pedir(w, env, "/api/datos", { token: viejo, h: { "user-agent": "NavA" } });
  assert.equal(r.status, 200);
  const nuevo = tokenDe(r);
  assert.ok(nuevo && nuevo !== viejo, "cookie nueva en la respuesta");
  const r2 = await pedir(w, env, "/api/datos", { token: nuevo, h: { "user-agent": "NavA" } });
  assert.equal(r2.status, 200);
  assert.equal(tokenDe(r2), undefined, "el token recien emitido no rota de nuevo");
  const gracia = await pedir(w, env, "/api/datos", { token: viejo, h: { "user-agent": "NavA" } });
  assert.equal(gracia.status, 200, "el viejo sirve en la gracia (otra pestaña que pidio a la vez)");
  await env.DB.prepare("UPDATE sesiones SET rota = ? WHERE th = ?").bind(Date.now() - 3 * 60e3, await sha(viejo)).run();
  assert.equal((await pedir(w, env, "/api/datos", { token: viejo, h: { "user-agent": "NavA" } })).status, 401, "fuera de la gracia = 401");
});

test("T16: sesion vencida (inactividad > 90 d o > 400 d absolutos) -> 401, y el cron la borra", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv(), t = Date.now();
  const inactiva = await sembrar(env, { ultimo: t - 91 * DIA, vence: t - DIA });
  const absoluta = await sembrar(env, { creada: t - 401 * DIA, emitida: t - 1 * DIA, vence: t + 60 * DIA });
  const viva = await sembrar(env);
  for (const x of [inactiva, absoluta]) assert.equal((await pedir(w, env, "/api/datos", { token: x })).status, 401);
  assert.equal((await pedir(w, env, "/api/datos", { token: viva })).status, 200);
  const vieja = await sembrar(env, { rota: t - 40 * DIA, creada: t - 50 * DIA, emitida: t - 50 * DIA });
  const f = globalThis.fetch; globalThis.fetch = async () => new Response("x", { status: 200 });
  try { await (await cargarModulo()).correrChequeos({ ...env, DB: env.DB }, t); } finally { globalThis.fetch = f; }
  const quedan = (await sesionesDe(env, GH)).map((x) => x.th);
  assert.deepEqual(quedan, [await sha(viva)], "solo queda la viva (las vencidas y la rotada hace > 30 d se purgaron)");
  assert.ok(vieja);
});

test("T17: en D1 solo se guarda SHA-256 del token, nunca el valor en claro", F1, async () => {
  const env = nuevoEnv(), { crearSesion } = await cargarModulo();
  const token = await crearSesion(env, { gh: GH, u: await hashDe(CLAVE), ua: "NavA", red: "1.2.3.4" });
  assert.match(token, /^[\w-]{43}$/);
  const filas = (await env.DB.prepare("SELECT * FROM sesiones").all()).results;
  assert.equal(filas.length, 1);
  assert.equal(filas[0].th, await sha(token));
  assert.ok(!JSON.stringify(filas).includes(token), "el token en claro no esta en ninguna columna");
  assert.ok(!JSON.stringify(filas).includes("NavA") && !JSON.stringify(filas).includes("1.2.3.4"), "ni el user-agent ni la IP en claro");
});

test("T18: sin config o con LOGIN_GITHUB=no el login responde login_no_configurado y las cookies se ignoran", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  const r = await pedir(w, env, "/auth/github/login", { h: { "sec-fetch-site": "none" } });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).code, "login_no_configurado");
  assert.equal(r.headers.get("location"), null);
  const c = await pedir(w, env, "/auth/github/callback?code=x&state=y");
  assert.equal(c.status, 302);
  assert.equal(c.headers.get("location"), "/?login=config");
  const token = await sembrar(env);
  assert.equal((await pedir(w, env, "/api/datos", { token })).status, 200);
  env.LOGIN_GITHUB = "no";
  assert.equal((await pedir(w, env, "/api/datos", { token })).status, 401, "con 'no' la cookie deja de valer");
  assert.equal((await pedir(w, env, "/api/datos", { clave: CLAVE })).status, 200, "el codigo sigue andando");
  const s = await (await pedir(w, env, "/auth/sesion", { token })).json();
  assert.equal(s.sesion, false);
  const conf = { ...env, LOGIN_GITHUB: "no", GITHUB_CLIENT_ID: "id-falso", GITHUB_CLIENT_SECRET: "secreto-falso" };
  assert.equal((await pedir(w, conf, "/auth/github/login", { h: { "sec-fetch-site": "none" } })).status, 503);
});

test("T20: /api/* y /auth/* jamas devuelven Access-Control-Allow-*; /auth/* lleva no-store, nosniff y no-referrer", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv(), token = await sembrar(env);
  const llamadas = [["/api/estado", {}], ["/api/datos", { token }], ["/api/salud", {}], ["/api/estado", { metodo: "OPTIONS", h: { origin: "https://evil.example" } }],
    ["/auth/sesion", { token }], ["/auth/sesion", { h: { origin: "https://evil.example" } }], ["/auth/salir", { metodo: "POST", token, csrf: true }],
    ["/auth/salir", { metodo: "OPTIONS" }], ["/auth/github/login", {}], ["/auth/nada", {}]];
  for (const [ruta, o] of llamadas) {
    const r = await pedir(w, env, ruta, o);
    for (const [k] of r.headers) assert.ok(!/^access-control-/i.test(k), `${ruta} devolvio ${k}`);
    if (ruta.startsWith("/auth/")) {
      assert.equal(r.headers.get("cache-control"), "no-store", ruta);
      assert.equal(r.headers.get("x-content-type-options"), "nosniff", ruta);
      assert.equal(r.headers.get("referrer-policy"), "no-referrer", ruta);
    }
  }
});

test("T21/C5: ningun secreto, id real ni token en index.html, worker.js, docs/ ni tests/ (con control que lo detecta)", F1, () => {
  const patrones = [
    /\bgh[pousr]_[A-Za-z0-9]{20,}/, /\bgithub_pat_[A-Za-z0-9_]{20,}/, // tokens de GitHub
    /\bOv23li[A-Za-z0-9]{14}\b/, /\bIv1\.[0-9a-f]{16}\b/, // Client ID de una OAuth App
    /client[_ -]?secret[^\n]{0,30}\b[0-9a-f]{40}\b/i, // Client secret (40 hex)
    /__Host-r27_s=[\w-]{40,}/, // una cookie de sesion pegada
  ];
  const hallar = (texto) => patrones.filter((p) => p.test(texto)).map(String);
  const control = ["token gho_" + "a".repeat(30), "GITHUB_CLIENT_SECRET = " + "0123456789abcdef".repeat(3).slice(0, 40), "Ov23li" + "A".repeat(14), "cookie: __Host-r27_s=" + "A".repeat(43)];
  for (const c of control) assert.ok(hallar(c).length, "el control no detecto: " + c);
  const archivos = [];
  const recorrer = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!["node_modules", ".git", "movil"].includes(e.name)) recorrer(p); } else if (/\.(js|html|md|json|sql|py|yml)$/.test(e.name)) archivos.push(p); } };
  for (const d of ["docs", "tests", "worker"]) recorrer(path.join(RAIZ, d));
  const modulosWorker = fs.readdirSync(path.join(RAIZ, "worker")).filter((n) => n.endsWith(".js")).map((n) => "worker/" + n); // el Worker esta partido por temas: se recorren todos
  assert.ok(modulosWorker.length >= 9 && modulosWorker.includes("worker/sesion.js"), "faltan modulos del Worker");
  archivos.push(path.join(RAIZ, "index.html"), ...modulosWorker.map((n) => path.join(RAIZ, n)));
  assert.ok(archivos.length > 20);
  for (const a of archivos) {
    const t = fs.readFileSync(a, "utf8");
    assert.deepEqual(hallar(t), [], "posible secreto en " + path.relative(RAIZ, a));
  }
  // Ids numericos reales: el Worker y la pagina no llevan ninguna lista de permitidos escrita.
  for (const a of ["index.html", ...modulosWorker]) assert.ok(!/GITHUB_PERMITIDOS\s*[:=]\s*["'`]\s*\d/.test(fs.readFileSync(path.join(RAIZ, a), "utf8")), a);
});

// ---- Extras de F1 que el spec pide (T27-T29) y costo (C7) ----

test("C7: autenticar por cookie cuesta 1 lectura de D1 por pedido (y no escribe si ya se uso hoy)", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv(), token = await sembrar(env);
  for (let i = 0; i < 3; i++) {
    env.DB.consultas.length = 0;
    assert.equal((await pedir(w, env, "/api/estado", { token })).status, 200);
    const s = env.DB.consultas.filter((q) => /sesiones/.test(q));
    assert.equal(s.length, 1, s.join(" | "));
    assert.match(s[0], /^\s*SELECT/i);
  }
  const t = await sembrar(env, { ultimo: Date.now() - 2 * DIA });
  const antes = (await env.DB.prepare("SELECT vence FROM sesiones WHERE th = ?").bind(await sha(t)).first()).vence;
  assert.equal((await pedir(w, env, "/api/estado", { token: t })).status, 200);
  const f = await env.DB.prepare("SELECT ultimo, vence, creada FROM sesiones WHERE th = ?").bind(await sha(t)).first();
  assert.ok(Date.now() - f.ultimo < 5000, "se desliza como mucho una vez por dia");
  assert.ok(f.vence >= antes - 1000 && f.vence <= f.creada + 400 * DIA, "vence se extiende sin pasar el tope de 400 dias");
});

test("/api/estado con cookie suma via y sesion; con codigo queda exactamente como hoy", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv({ DEEPSEEK_API_KEY: "k", IA_USUARIOS: await hashDe(CLAVE) }), token = await sembrar(env), u = await hashDe(CLAVE);
  assert.deepEqual(await (await pedir(w, env, "/api/estado", { clave: CLAVE })).json(), { ia: true, id: u });
  assert.deepEqual(await (await pedir(w, env, "/api/estado", { token })).json(), { ia: true, id: u, via: "cookie", sesion: true });
});

test("T27: reuso de un token rotado fuera de la gracia revoca todas las sesiones del gh; el tope de 10 borra la mas vieja", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv(), { crearSesion } = await cargarModulo();
  const viejo = await sembrar(env, { emitida: Date.now() - 31 * DIA }), otra = await sembrar(env), ajena = await sembrar(env, { gh: GH2 });
  const nuevo = tokenDe(await pedir(w, env, "/api/datos", { token: viejo, h: { "user-agent": "NavA" } }));
  assert.ok(nuevo);
  // Dentro de la gracia pero con otro navegador: tambien se toma como robo.
  assert.equal((await pedir(w, env, "/api/datos", { token: viejo, h: { "user-agent": "OtroNav" } })).status, 401);
  for (const x of [nuevo, otra]) assert.equal((await pedir(w, env, "/api/datos", { token: x, h: { "user-agent": "NavA" } })).status, 401, "se revocaron todas");
  assert.equal((await sesionesDe(env, GH)).length, 0);
  assert.equal((await sesionesDe(env, GH2)).length, 1, "otro gh no se toca");
  assert.ok(ajena);
  // Tope de 10 por gh: la 11 borra la mas vieja; la pendiente no cuenta.
  const e2 = nuevoEnv(), u = await hashDe(CLAVE), tokens = [];
  for (let i = 0; i < 10; i++) { const t = await sembrar(e2, { creada: Date.now() - (20 - i) * DIA }); tokens.push(t); }
  await crearSesion(e2, { gh: GH, u: null });
  assert.equal((await sesionesDe(e2, GH)).length, 11, "la pendiente no cuenta para el tope");
  const nueva = await crearSesion(e2, { gh: GH, u, ua: "x", red: "y" });
  const ths = (await sesionesDe(e2, GH)).map((x) => x.th);
  assert.ok(!ths.includes(await sha(tokens[0])), "se borro la mas vieja");
  assert.ok(ths.includes(await sha(tokens[1])) && ths.includes(await sha(nueva)));
  assert.equal((await sesionesDe(e2, GH)).filter((x) => x.u).length, 10);
});

test("T28: cookie malformada, duplicada o de mas de 512 caracteres se ignora; Authorization invalido con cookie valida cae a la cookie", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv(), token = await sembrar(env);
  const con = (cookie, extra = {}) => pedir(w, env, "/api/datos", { h: { cookie, ...extra } });
  for (const c of ["__Host-r27_s=" + "A".repeat(513), "__Host-r27_s=", "__Host-r27_s=a b<c>", `__Host-r27_s=${token}; __Host-r27_s=${token}`, "r27_s=" + token, `x=1; __Host-r27_s=${token}x%00`])
    assert.equal((await con(c)).status, 401, c.slice(0, 40));
  assert.equal((await con(`a=1; __Host-r27_s=${token}; b=2`)).status, 200, "con otras cookies al lado anda");
  assert.equal((await pedir(w, env, "/api/datos", { token, h: { authorization: "Clave INVALIDO" } })).status, 200, "header invalido + cookie valida = cookie");
  assert.equal((await pedir(w, env, "/api/datos", { token, h: { authorization: "Basic abc" } })).status, 200);
});

test("T29 (parte F1): /auth/* responde 405 a metodos no previstos (GET en salir incluido) y 404 a rutas que no existen", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv(), token = await sembrar(env);
  for (const [m, ruta] of [["GET", "/auth/salir"], ["GET", "/auth/salir-todas"], ["POST", "/auth/sesion"], ["PUT", "/auth/salir"], ["DELETE", "/auth/sesion"], ["OPTIONS", "/auth/salir"], ["POST", "/auth/github/login"], ["POST", "/auth/github/callback"], ["GET", "/auth/vincular"]]) {
    const r = await pedir(w, env, ruta, { metodo: m, token, csrf: true });
    assert.equal(r.status, 405, m + " " + ruta);
  }
  assert.equal((await pedir(w, env, "/auth/nada", { token })).status, 404);
  assert.equal((await sesionesDe(env, GH)).length, 1, "un GET en salir (logout-CSRF) no cierra nada");
  // /auth/sesion: sin datos personales.
  const s = await (await pedir(w, env, "/auth/sesion", { token })).json();
  assert.deepEqual(s, { sesion: true, vinculada: true });
  assert.deepEqual(await (await pedir(w, env, "/auth/sesion")).json(), { sesion: false, vinculada: false });
  const pendiente = await sembrar(env, { u: null });
  assert.deepEqual(await (await pedir(w, env, "/auth/sesion", { token: pendiente })).json(), { sesion: true, vinculada: false });
  // salir sin CSRF o sin sesion no rompe ni filtra.
  assert.equal((await pedir(w, env, "/auth/salir", { metodo: "POST", token })).status, 403);
  assert.equal((await pedir(w, env, "/auth/salir-todas", { metodo: "POST", csrf: true })).status, 401);
});

// ---- Hallazgos de la auditoria de seguridad de F1 (security-auditor) ----

test("auditoria 1: dos pedidos a la vez que cruzan los 30 dias emiten UNA sola cookie nueva, y esa cookie existe en D1", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  const viejo = await sembrar(env, { emitida: Date.now() - 31 * DIA });
  const rs = await Promise.all([1, 2, 3].map(() => pedir(w, env, "/api/datos", { token: viejo })));
  const nuevos = rs.map(tokenDe).filter(Boolean);
  assert.equal(nuevos.length, 1, "una sola cookie nueva");
  assert.ok(rs.every((r) => r.status === 200));
  assert.equal((await sesionesDe(env, GH)).filter((f) => f.rota === null).length, 1, "una sola sesion vigente (sin duplicados)");
  assert.equal((await pedir(w, env, "/api/datos", { token: nuevos[0] })).status, 200, "la cookie que se entrego sirve");
});

test("auditoria 3/5: salir con un token ya rotado cierra tambien al sucesor; salir-todas con sesion muerta manda borrar la cookie", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  const viejo = await sembrar(env, { emitida: Date.now() - 31 * DIA });
  const nuevo = tokenDe(await pedir(w, env, "/api/datos", { token: viejo }));
  assert.ok(nuevo);
  assert.equal((await pedir(w, env, "/auth/salir", { metodo: "POST", token: viejo, csrf: true })).status, 200);
  assert.equal((await pedir(w, env, "/api/datos", { token: nuevo })).status, 401, "el sucesor tambien quedo cerrado");
  const r = await pedir(w, env, "/auth/salir-todas", { metodo: "POST", token: randomBytes(32).toString("base64url"), csrf: true });
  assert.equal(r.status, 401);
  assert.match(r.headers.get("set-cookie") || "", /Max-Age=0/);
});

test("auditoria 6: una escritura con cookie que falla el CSRF no rota ni desliza la sesion", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  const viejo = await sembrar(env, { emitida: Date.now() - 31 * DIA, ultimo: Date.now() - 2 * DIA });
  const antes = JSON.stringify(await sesionesDe(env, GH));
  const r = await pedir(w, env, "/api/datos/x", { metodo: "PUT", token: viejo, body: { id: "x", kind: "place" } });
  assert.equal(r.status, 403);
  assert.equal(r.headers.get("set-cookie"), null);
  assert.equal(JSON.stringify(await sesionesDe(env, GH)), antes);
});

test("auditoria 2: solo se consulta D1 si la cookie tiene la forma exacta de un token (43 caracteres)", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv();
  for (const largo of [16, 42, 44, 100]) {
    env.DB.consultas.length = 0;
    assert.equal((await pedir(w, env, "/api/estado", { token: "A".repeat(largo) })).status, 200);
    assert.equal(env.DB.consultas.filter((q) => /sesiones/.test(q)).length, 0, "largo " + largo);
  }
});

test("T11 estable: salir cierra solo esa sesion aunque otra del mismo gh tenga la misma fecha de creacion (sin depender del reloj)", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv(), creada = Date.now() - DIA;
  const a = await sembrar(env, { creada }), b = await sembrar(env, { creada });
  assert.equal((await pedir(w, env, "/auth/salir", { metodo: "POST", token: a, csrf: true })).status, 200);
  assert.equal((await pedir(w, env, "/api/datos", { token: a })).status, 401);
  assert.equal((await pedir(w, env, "/api/datos", { token: b })).status, 200, "la otra sesion sigue viva");
});

// ================= F2: OAuth, vinculacion y topes (todavia sin codigo) =================

const CANON = "https://ruta-2027.mescudero.workers.dev";
const envGH = (extra = {}) => nuevoEnv({ GITHUB_CLIENT_ID: "id-falso", GITHUB_CLIENT_SECRET: "secreto-falso", ...extra });
function githubFalso({ id = GH, codeOk = true, caido = false, login = "alguien" } = {}) {
  const llamadas = [], orig = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url); llamadas.push({ url: u, init });
    if (caido) throw Object.assign(new Error("timeout"), { name: "TimeoutError" });
    if (u.startsWith("https://github.com/login/oauth/access_token")) return Response.json(codeOk ? { access_token: "tok_falso" } : { error: "bad_verification_code" });
    if (u === "https://api.github.com/user") return Response.json({ id, login });
    if (/^https:\/\/api\.github\.com\/applications\/[^/]+\/token$/.test(u)) return new Response(null, { status: 204 });
    return new Response("{}");
  };
  return { llamadas, restaurar: () => { globalThis.fetch = orig; } };
}
async function iniciar(w, env, headers = {}) {
  const r = await w.fetch(new Request(CANON + "/auth/github/login", { headers: { "sec-fetch-site": "none", ...headers } }), env);
  const loc = new URL(r.headers.get("location") || "https://invalido.test/");
  return { r, loc, state: loc.searchParams.get("state"), nonce: (/__Host-r27_o=([^;]+)/.exec(r.headers.get("set-cookie") || "") || [])[1] };
}
const volver = (w, env, { state, nonce, code = "codigo-falso" }) =>
  w.fetch(new Request(`${CANON}/auth/github/callback?code=${code}&state=${state}`, { headers: nonce ? { cookie: "__Host-r27_o=" + nonce } : {} }), env);
const destino = (r) => r.headers.get("location") || "";

test("T3: gh no permitido en el callback -> no_permitido y no crea sesion", F2, async () => {
  const w = await cargarWorker(), env = envGH(), gh = githubFalso({ id: 31337 });
  try {
    const i = await iniciar(w, env);
    const r = await volver(w, env, i);
    assert.equal(r.status, 302);
    assert.equal(destino(r), "/?login=no_permitido");
    assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM sesiones").first()).n, 0);
    assert.ok(!/__Host-r27_s=[^;]+/.test(r.headers.get("set-cookie") || ""), "no pone cookie de sesion");
  } finally { gh.restaurar(); }
});

test("T4/T30: state inventado, vencido o con otro nonce -> estado_invalido y sin llamar a GitHub", F2, async () => {
  const w = await cargarWorker(), env = envGH(), gh = githubFalso();
  try {
    const i = await iniciar(w, env);
    assert.equal(destino(await volver(w, env, { state: "inventado", nonce: i.nonce })), "/?login=estado_invalido");
    assert.equal(destino(await volver(w, env, { state: i.state, nonce: "otro-navegador" })), "/?login=estado_invalido", "state de otro navegador");
    const j = await iniciar(w, env);
    await env.DB.prepare("UPDATE oauth_estados SET vence = ?").bind(Date.now() - 1000).run();
    assert.equal(destino(await volver(w, env, j)), "/?login=estado_invalido", "vencido");
    assert.equal(destino(await volver(w, env, { state: "x".repeat(500), nonce: i.nonce })), "/?login=estado_invalido", "largo acotado");
    assert.deepEqual(gh.llamadas.filter((c) => /github\.com/.test(c.url)), [], "GitHub no se llamo nunca");
    assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM sesiones").first()).n, 0);
  } finally { gh.restaurar(); }
});

test("T5: replay: el mismo state dos veces -> la 2da falla y no crea segunda sesion", F2, async () => {
  const w = await cargarWorker(), env = envGH(), gh = githubFalso();
  try {
    const i = await iniciar(w, env);
    const primera = await volver(w, env, i);
    assert.match(destino(primera), /^\/(\?login=vincular)?$/);
    const segunda = await volver(w, env, i);
    assert.equal(destino(segunda), "/?login=estado_invalido");
    assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM sesiones").first()).n, 1);
  } finally { gh.restaurar(); }
});

test("T6: code rechazado por GitHub -> estado_invalido; GitHub caido o timeout -> github_caido", F2, async () => {
  const w = await cargarWorker(), env = envGH();
  let gh = githubFalso({ codeOk: false });
  try { assert.equal(destino(await volver(w, env, await iniciar(w, env))), "/?login=estado_invalido"); } finally { gh.restaurar(); }
  gh = githubFalso({ caido: true });
  try { assert.equal(destino(await volver(w, env, await iniciar(w, env))), "/?login=github_caido"); } finally { gh.restaurar(); }
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM sesiones").first()).n, 0);
});

test("T7: se lee solo el id numerico: un login raro no se guarda ni se refleja; un id que no es entero se rechaza", F2, async () => {
  const w = await cargarWorker(), env = envGH();
  let gh = githubFalso({ login: "<script>alert(1)</script>" });
  try {
    const r = await volver(w, env, await iniciar(w, env));
    assert.ok(!/script|alert/i.test(destino(r) + (r.headers.get("set-cookie") || "")), "el login no se refleja");
    assert.ok(!JSON.stringify((await env.DB.prepare("SELECT * FROM sesiones").all()).results).includes("script"));
  } finally { gh.restaurar(); }
  for (const id of ["4242", 4242.5, -4242, 0, "abc", null, 2 ** 60, [4242], { id: 4242 }]) {
    gh = githubFalso({ id });
    try {
      const r = await volver(w, env, await iniciar(w, env));
      assert.match(destino(r), /^\/\?login=(no_permitido|estado_invalido)$/, JSON.stringify(id));
    } finally { gh.restaurar(); }
  }
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM sesiones").first()).n, 1, "solo la del primer caso (id valido) creo sesion");
});

test("T9: vinculacion unica: 1ra vez ok; 2da del mismo gh -> ya_vinculado; mismo codigo con otro gh -> codigo_ya_vinculado", F2, async () => {
  const w = await cargarWorker(), env = envGH({ GITHUB_PERMITIDOS: GH + "," + GH2 }), u = await hashDe(CLAVE);
  const pend = await sembrar(env, { u: null, vence: Date.now() + 30 * 60e3 });
  const vincular = (token, clave = CLAVE) => pedir(w, env, "/auth/vincular", { metodo: "POST", token, clave, csrf: true, host: CANON, h: { ...CSRF_OK, origin: CANON } });
  const ok = await vincular(pend);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { ok: true });
  const nuevo = tokenDe(ok);
  assert.ok(nuevo && nuevo !== pend, "se emite un token nuevo");
  assert.equal((await env.DB.prepare("SELECT u FROM vinculos WHERE gh = ?").bind(GH).first()).u, u);
  assert.equal((await pedir(w, env, "/api/datos", { token: pend, host: CANON })).status, 401, "la pendiente se borro");
  assert.equal((await pedir(w, env, "/api/datos", { token: nuevo, host: CANON })).status, 200);
  const otra = await sembrar(env, { u: null, vence: Date.now() + 30 * 60e3 });
  const dup = await vincular(otra);
  assert.equal(dup.status, 409);
  assert.equal((await dup.json()).code, "ya_vinculado");
  const otroGh = await sembrar(env, { gh: GH2, u: null, vence: Date.now() + 30 * 60e3 });
  const cod = await vincular(otroGh);
  assert.equal(cod.status, 409);
  assert.equal((await cod.json()).code, "codigo_ya_vinculado");
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM vinculos").first()).n, 1);
});

test("T19: tope por red en /auth/github/login y en /auth/vincular -> 429", F2, async () => {
  const w = await cargarWorker(), env = envGH({ AUTH_TOPE_DIA: "2", VINCULAR_TOPE_DIA: "2" });
  const ip = { "cf-connecting-ip": "203.0.113.9" };
  assert.equal((await iniciar(w, env, ip)).r.status, 302);
  assert.equal((await iniciar(w, env, ip)).r.status, 302);
  assert.equal((await iniciar(w, env, ip)).r.status, 429);
  assert.equal((await iniciar(w, env, { "cf-connecting-ip": "203.0.113.77" })).r.status, 302, "otra red no esta topeada");
  const pend = await sembrar(env, { u: null, vence: Date.now() + 30 * 60e3 });
  const vincular = () => pedir(w, env, "/auth/vincular", { metodo: "POST", token: pend, clave: "AAAAAAAAAAAAAAAAAAAAAAAAAA", host: CANON, h: { ...CSRF_OK, origin: CANON, ...ip } });
  const estados = [];
  for (let i = 0; i < 3; i++) estados.push((await vincular()).status);
  assert.equal(estados[2], 429, estados.join(","));
});

test("F2 login: redirige a GitHub con client_id, redirect_uri fijo, state, PKCE S256, sin scope; guarda solo hashes", F2, async () => {
  const w = await cargarWorker(), env = envGH({ GITHUB_CLIENT_ID: "cid-de-prueba" });
  const i = await iniciar(w, env);
  assert.equal(i.r.status, 302);
  assert.equal(i.loc.origin + i.loc.pathname, "https://github.com/login/oauth/authorize");
  assert.equal(i.loc.searchParams.get("client_id"), "cid-de-prueba");
  assert.equal(i.loc.searchParams.get("redirect_uri"), CANON + "/auth/github/callback");
  assert.equal(i.loc.searchParams.get("code_challenge_method"), "S256");
  assert.ok(i.loc.searchParams.get("code_challenge") && !i.loc.searchParams.has("scope"));
  assert.equal(i.loc.searchParams.get("allow_signup"), "false");
  const sc = i.r.headers.get("set-cookie");
  assert.match(sc, /^__Host-r27_o=[A-Za-z0-9_-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/);
  const f = await env.DB.prepare("SELECT * FROM oauth_estados").first();
  assert.equal(f.sh, await sha(i.state));
  assert.equal(f.nh, await sha(i.nonce));
  assert.ok(!JSON.stringify(f).includes(i.state) && !JSON.stringify(f).includes(i.nonce));
  assert.equal(b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(f.verif))), i.loc.searchParams.get("code_challenge"), "challenge = S256(verifier)");
});
const b64 = (buf) => Buffer.from(buf).toString("base64url");

test("T30 (login): host no canonico redirige al canonico; cross-site se rechaza; con 500 estados vivos el login sigue y la tabla no pasa de 500 (M9)", F2, async () => {
  const w = await cargarWorker(), env = envGH();
  const r = await w.fetch(new Request("https://otro.test/auth/github/login", { headers: { "sec-fetch-site": "none" } }), env);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("location"), CANON + "/auth/github/login");
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM oauth_estados").first()).n, 0, "no gasta estado");
  const x = await w.fetch(new Request(CANON + "/auth/github/login", { headers: { "sec-fetch-site": "cross-site" } }), env);
  assert.equal(x.status, 403);
  assert.equal(x.headers.get("set-cookie"), null);
  for (let n = 0; n < 500; n++) await env.DB.prepare("INSERT INTO oauth_estados (sh, verif, nh, vence) VALUES (?, 'v', 'n', ?)").bind("s" + n, Date.now() + 60e3).run();
  assert.equal((await iniciar(w, env)).r.status, 302, "llenar la tabla ya no bloquea el ingreso");
  assert.ok((await env.DB.prepare("SELECT COUNT(*) AS n FROM oauth_estados").first()).n <= 500, "la tabla sigue acotada");
});

test("T29/T6 (callback): cancelado borra el nonce; GitHub 5xx = github_caido; la sesion nace pendiente sin vinculo y completa con vinculo", F2, async () => {
  const w = await cargarWorker(), env = envGH();
  const c = await w.fetch(new Request(CANON + "/auth/github/callback?error=access_denied&error_description=<script>"), env);
  assert.equal(destino(c), "/?login=cancelado");
  assert.match(c.headers.get("set-cookie"), /__Host-r27_o=; .*Max-Age=0/);
  const gh = githubFalso();
  try {
    const r = await volver(w, env, await iniciar(w, env));
    assert.equal(destino(r), "/?login=vincular");
    assert.equal((await env.DB.prepare("SELECT u FROM sesiones").first()).u, null);
    await env.DB.prepare("INSERT INTO vinculos (gh, u, creado) VALUES (?, ?, ?)").bind(GH, await hashDe(CLAVE), Date.now()).run();
    const r2 = await volver(w, env, await iniciar(w, env));
    assert.equal(destino(r2), "/");
    const tok = tokenDe(r2);
    assert.equal((await pedir(w, env, "/api/datos", { token: tok, host: CANON })).status, 200);
    assert.ok(gh.llamadas.some((l) => l.url === "https://api.github.com/user" && l.init.headers.authorization === "Bearer tok_falso"));
    assert.ok(gh.llamadas.some((l) => l.init.method === "DELETE" && /applications\/id-falso\/token$/.test(l.url)), "revoca el token de GitHub");
    const filas = JSON.stringify((await env.DB.prepare("SELECT * FROM sesiones").all()).results) + JSON.stringify((await env.DB.prepare("SELECT * FROM vinculos").all()).results);
    assert.ok(!filas.includes("tok_falso"), "el token de GitHub no se guarda");
  } finally { gh.restaurar(); }
});

test("T25/T26: dos vincular a la vez del mismo gh -> gana uno; rechazos: sin x-r27, sesion completa, pendiente vencida, un u en vez del codigo", F2, async () => {
  const w = await cargarWorker(), env = envGH({ GITHUB_PERMITIDOS: GH + "," + GH2 });
  const op = { metodo: "POST", clave: CLAVE, host: CANON, h: { ...CSRF_OK, origin: CANON, "x-r27": "1" } };
  const p1 = await sembrar(env, { u: null, vence: Date.now() + 30 * 60e3 }), p2 = await sembrar(env, { u: null, vence: Date.now() + 30 * 60e3 });
  const [a, b] = await Promise.all([pedir(w, env, "/auth/vincular", { ...op, token: p1 }), pedir(w, env, "/auth/vincular", { ...op, token: p2 })]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM vinculos").first()).n, 1);
  const q = await sembrar(env, { gh: GH2, u: null, vence: Date.now() + 30 * 60e3 });
  const sinCsrf = await pedir(w, env, "/auth/vincular", { metodo: "POST", clave: OTRA, token: q, host: CANON, h: { origin: CANON, "sec-fetch-site": "same-origin" } });
  assert.equal(sinCsrf.status, 403);
  const conU = await pedir(w, env, "/auth/vincular", { ...op, token: q, clave: await hashDe(OTRA) });
  assert.equal(conU.status, 400);
  const completa = await sembrar(env, { gh: GH2 });
  assert.equal((await pedir(w, env, "/auth/vincular", { ...op, token: completa, clave: OTRA })).status, 409);
  const vencida = await sembrar(env, { gh: GH2, u: null, vence: Date.now() - 1000 });
  assert.equal((await pedir(w, env, "/auth/vincular", { ...op, token: vencida, clave: OTRA })).status, 401);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM vinculos").first()).n, 1, "ningun rechazo vinculo nada");
});

test("F2: client_id y secret con espacios o saltos de linea sobrantes se recortan antes de hablar con GitHub", F2, async () => {
  const w = await cargarWorker(), env = envGH({ GITHUB_CLIENT_ID: "cid-de-prueba \n", GITHUB_CLIENT_SECRET: " sec-de-prueba\n" }), gh = githubFalso();
  try {
    const i = await iniciar(w, env);
    assert.equal(i.loc.searchParams.get("client_id"), "cid-de-prueba");
    await volver(w, env, i);
    const t = gh.llamadas.find((l) => l.url.startsWith("https://github.com/login/oauth/access_token"));
    const b = JSON.parse(t.init.body);
    assert.equal(b.client_id, "cid-de-prueba");
    assert.equal(b.client_secret, "sec-de-prueba");
  } finally { gh.restaurar(); }
});

test("Candado 2/12: con la sesion de GitHub se escribe aunque el codigo no este en IA_USUARIOS; con ese codigo solo, no", F1, async () => {
  const w = await cargarWorker(), env = nuevoEnv({ IA_USUARIOS: "" });
  const token = await sembrar(env);
  assert.equal((await pedir(w, env, "/api/datos/x", { metodo: "PUT", token, csrf: true, body: { id: "x", kind: "place" } })).status, 200);
  const r = await pedir(w, env, "/api/datos/y", { metodo: "PUT", clave: CLAVE, body: { id: "y", kind: "place" } });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, "no_habilitado");
});
