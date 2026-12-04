const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const modulo = () => import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));
const CLAVE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const hashDe = async (c) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ruta2027:" + c)))].map((b) => b.toString(16).padStart(2, "0")).join("");

const dbWeb = () => {
  const uso = new Map(), aud = [], salud = [], docs = [];
  const mk = (sql, a) => ({
    first: async () => { if (/ia_uso/.test(sql)) { const k = a[0] + "|" + a[1]; uso.set(k, (uso.get(k) || 0) + 1); return { n: uso.get(k) }; } return { x: 1 }; },
    run: async () => {
      if (/INSERT INTO auditoria/.test(sql)) aud.push({ id: a[0], u: a[1], ts: a[2], tipo: a[3], q: a[4], prov: a[5], ms: a[6], n: a[7], estado: a[8], urls: a[9] });
      if (/INSERT INTO salud/.test(sql)) salud.push({ ts: a[0], chequeo: a[1], ok: a[2], ms: a[3], detalle: a[4] });
      return {};
    },
    all: async () => {
      if (/FROM auditoria WHERE u/.test(sql)) return { results: aud.filter((r) => r.u === a[0]).sort((x, y) => y.ts - x.ts) };
      if (/FROM auditoria/.test(sql)) return { results: aud };
      if (/FROM salud/.test(sql)) return { results: [...salud].sort((x, y) => y.ts - x.ts) };
      if (/FROM docs/.test(sql)) return { results: docs.map((d) => ({ data: d })) };
      return { results: [] };
    },
  });
  return { uso, aud, salud, docs, prepare: (sql) => ({ bind: (...a) => mk(sql, a), ...mk(sql, []) }) };
};
const kvFalso = () => { const m = new Map(); return { m, get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); } }; };
const pedir = (w, env, ruta, { clave = CLAVE, body, metodo = "POST" } = {}) =>
  w.fetch(new Request("https://x.test" + ruta, { method: metodo, headers: { authorization: "Clave " + clave, "content-type": "application/json" }, body: metodo === "GET" ? undefined : JSON.stringify(body || {}) }), env);
const conFetch = async (impl, fn) => { const f = globalThis.fetch; globalThis.fetch = impl; try { return await fn(); } finally { globalThis.fetch = f; } };

test("normalizarWeb: Tavily y Firecrawl devuelven lo mismo, solo https, sin repetidos ni dominios excluidos", async () => {
  const { normalizarWeb } = await modulo();
  const t = normalizarWeb("tavily", { results: [
    { title: "A", url: "https://a.com/x", content: "texto A" }, { title: "A2", url: "https://a.com/x", content: "repe" },
    { title: "I", url: "https://www.instagram.com/p/1", content: "ig" }, { title: "H", url: "http://inseguro.com", content: "h" },
    { title: "U", url: "https://user:pw@b.com/", content: "u" }, { title: "J", url: "javascript:alert(1)", content: "j" }, { title: "B", url: "https://b.com/y", content: "texto B" }] }, 5, ["instagram.com"]);
  assert.deepEqual(t.map((x) => x.url), ["https://a.com/x", "https://b.com/y"]);
  assert.deepEqual(t[0], { titulo: "A", url: "https://a.com/x", resumen: "texto A" });
  const f = normalizarWeb("firecrawl", { data: { web: [{ title: "C", url: "https://c.com", description: "d" }] } }, 5, []);
  assert.deepEqual(f, [{ titulo: "C", url: "https://c.com/", resumen: "d" }]);
  assert.deepEqual(normalizarWeb("tavily", null, 5, []), []);
  assert.equal(normalizarWeb("tavily", { results: Array.from({ length: 9 }, (_, i) => ({ title: "t" + i, url: "https://s" + i + ".com", content: "" })) }, 3, []).length, 3);
});

test("resumenAuditoria: tasas, tiempos, dominios y alertas", async () => {
  const { resumenAuditoria } = await modulo();
  const filas = [
    { estado: "ok", ms: 800, n: 4, q: "a", urls: JSON.stringify([{ u: "https://booking.com/x" }, { u: "https://booking.com/y" }]) },
    { estado: "vacio", ms: 400, n: 0, q: "b", urls: "[]" },
    { estado: "error", ms: 100, n: 0, q: "c", urls: "[]" },
    { estado: "cache", ms: 5, n: 3, q: "a", urls: JSON.stringify([{ u: "https://airbnb.com.ar/z" }]) }];
  const r = resumenAuditoria(filas);
  assert.equal(r.total, 4); assert.equal(r.ok, 2); assert.equal(r.vacias, 1); assert.equal(r.errores, 1);
  assert.equal(r.tasaOk, 0.5);
  assert.equal(r.msMedio, 326);
  assert.deepEqual(r.dominios[0], { dominio: "booking.com", n: 2 });
  assert.ok(r.alertas.some((a) => /vac/i.test(a)) && r.alertas.some((a) => /error/i.test(a)));
  assert.deepEqual(resumenAuditoria([]), { total: 0, ok: 0, vacias: 0, errores: 0, fueraZona: 0, tasaOk: 0, msMedio: 0, dominios: [], alertas: [] });
});

test("estadoSalud: verde solo si la corrida es reciente y no hay fallas", async () => {
  const { estadoSalud } = await modulo();
  const ahora = 10e9, h = 3600e3;
  const run = (ts, oks) => oks.map((ok, i) => ({ ts, chequeo: "c" + i, ok, ms: 1, detalle: "" }));
  assert.equal(estadoSalud(run(ahora - h, [1, 1, 1]), ahora).ok, true);
  const roto = estadoSalud(run(ahora - h, [1, 0, 1]), ahora);
  assert.equal(roto.ok, false); assert.deepEqual(roto.fallas, ["c1"]);
  const viejo = estadoSalud(run(ahora - 40 * h, [1, 1]), ahora);
  assert.equal(viejo.ok, false); assert.equal(viejo.viejo, true);
  assert.equal(estadoSalud([], ahora).ok, false);
  assert.equal(estadoSalud([...run(ahora - 30 * h, [0]), ...run(ahora - h, [1])], ahora).ok, true, "solo cuenta la última corrida");
});

test("/api/web: exige clave y permiso, busca con la clave del servidor, registra la auditoría y usa caché", async () => {
  const { default: w } = await modulo(), u = await hashDe(CLAVE);
  const db = dbWeb(), kv = kvFalso(); let llamadas = 0;
  const env = { TAVILY_API_KEY: "tv-secreta", IA_USUARIOS: u, DB: db, SITIO: kv };
  await conFetch(async (url, init) => { llamadas++; assert.equal(String(url), "https://api.tavily.com/search"); assert.equal(init.headers.authorization, "Bearer tv-secreta");
    return new Response(JSON.stringify({ results: [{ title: "Hotel", url: "https://booking.com/h", content: "Desde $90.000" }] })); }, async () => {
    assert.equal((await w.fetch(new Request("https://x.test/api/web", { method: "POST", body: "{}" }), env)).status, 401);
    assert.equal((await pedir(w, { ...env, IA_USUARIOS: "otro" }, "/api/web", { body: { q: "x" } })).status, 403);
    assert.equal((await pedir(w, { IA_USUARIOS: u, WEB_KEYLESS: "no", DB: db, SITIO: kv }, "/api/web", { body: { q: "x" } })).status, 503);
    assert.equal((await pedir(w, env, "/api/web", { body: { q: "a" } })).status, 400, "consulta muy corta");
    const r = await pedir(w, env, "/api/web", { body: { q: "hoteles Merlo San Luis", tipo: "reseñas" } });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.deepEqual(j.resultados, [{ titulo: "Hotel", url: "https://booking.com/h", resumen: "Desde $90.000" }]);
    assert.equal(j.cache, false);
    assert.equal(db.aud.length, 1);
    assert.equal(db.aud[0].estado, "ok"); assert.equal(db.aud[0].tipo, "reseñas"); assert.equal(db.aud[0].n, 1); assert.equal(db.aud[0].u, u);
    const otra = await (await pedir(w, env, "/api/web", { body: { q: "hoteles Merlo San Luis" } })).json();
    assert.equal(otra.cache, true); assert.equal(llamadas, 1);
    assert.equal(db.aud.length, 1, "el hit de cache no se audita");
    const fresco = await (await pedir(w, env, "/api/web", { body: { q: "hoteles Merlo San Luis", fresco: true } })).json();
    assert.equal(fresco.cache, false); assert.equal(llamadas, 2);
  });
});

test("/api/web: tope diario, errores del proveedor y resultados vacíos quedan auditados", async () => {
  const { default: w } = await modulo(), u = await hashDe(CLAVE);
  const db = dbWeb(); let modo = "vacio";
  const env = { TAVILY_API_KEY: "k", IA_USUARIOS: u, WEB_TOPE_DIA: "3", DB: db, SITIO: kvFalso() };
  await conFetch(async () => modo === "vacio" ? new Response(JSON.stringify({ results: [] })) : new Response("", { status: 500 }), async () => {
    const a = await pedir(w, env, "/api/web", { body: { q: "consulta uno" } });
    assert.equal(a.status, 200); assert.deepEqual((await a.json()).resultados, []);
    assert.equal(db.aud.at(-1).estado, "vacio");
    modo = "error";
    const b = await pedir(w, env, "/api/web", { body: { q: "consulta dos" } });
    assert.equal(b.status, 502); assert.equal((await b.json()).code, "web_error");
    assert.equal(db.aud.at(-1).estado, "error");
    await pedir(w, env, "/api/web", { body: { q: "consulta tres" } });
    const c = await pedir(w, env, "/api/web", { body: { q: "consulta cuatro" } });
    assert.equal(c.status, 429); const cW = await c.json(); assert.equal(cW.code, "tope_diario"); assert.equal(cW.tope, "web"); assert.ok(cW.limite >= 1 && Date.parse(cW.renueva) > Date.now());
  });
});

test("/api/auditoria: solo muestra las búsquedas del propio código, con resumen", async () => {
  const { default: w } = await modulo(), u = await hashDe(CLAVE);
  const db = dbWeb();
  db.aud.push({ id: "1", u, ts: 2, tipo: "web", q: "mía", prov: "tavily", ms: 500, n: 2, estado: "ok", urls: "[]" },
    { id: "2", u: "ajeno", ts: 3, tipo: "web", q: "ajena", prov: "tavily", ms: 500, n: 2, estado: "ok", urls: "[]" });
  const j = await (await pedir(w, { DB: db }, "/api/auditoria", { metodo: "GET" })).json();
  assert.deepEqual(j.filas.map((x) => x.q), ["mía"]);
  assert.equal(j.resumen.total, 1);
  assert.equal((await w.fetch(new Request("https://x.test/api/auditoria"), { DB: db })).status, 401);
});

test("correrChequeos: revisa los servicios, guarda cada resultado y limpia lo viejo; /api/salud lo muestra sin datos personales", async () => {
  const { correrChequeos, default: w } = await modulo();
  const db = dbWeb(), kv = kvFalso(); kv.m.set("index.html", "<!DOCTYPE html><html></html>");
  db.docs.push(JSON.stringify({ id: "a", link: "https://www.instagram.com/reel/1" }), JSON.stringify({ id: "b", link: "javascript:x" }), "{roto");
  db.aud.push({ id: "1", u: "x", ts: Date.now(), tipo: "web", q: "q", prov: "tavily", ms: 1, n: 1, estado: "ok", urls: JSON.stringify([{ u: "https://ok.example/a" }, { u: "https://roto.example/b" }]) });
  const env = { TAVILY_API_KEY: "k", DB: db, SITIO: kv, DEEPSEEK_API_KEY: "d" };
  const vistos = [];
  await conFetch(async (url) => { const s = String(url); vistos.push(s);
    if (s.includes("router.project-osrm")) return new Response(JSON.stringify({ routes: [{ distance: 650000 }] }));
    if (s.includes("tile.openstreetmap")) return new Response("png", { headers: { "content-type": "image/png" } });
    if (s.includes("api.tavily.com")) return new Response(JSON.stringify({ results: [{ title: "t", url: "https://a.com", content: "c" }] }));
    if (s.includes("roto.example")) return new Response("", { status: 404 });
    return new Response("ok"); }, async () => {
    const r = await correrChequeos(env, 5e9);
    const por = Object.fromEntries(r.map((x) => [x.chequeo, x]));
    for (const c of ["d1", "kv", "mapa_embebido", "redireccion", "busqueda", "enlaces", "datos"]) assert.ok(por[c], c);
    for (const c of ["d1", "kv", "mapa_embebido", "redireccion", "busqueda"]) assert.equal(por[c].ok, 1, c + ": " + por[c].detalle);
    assert.equal(por.enlaces.ok, 0, "1 de 2 enlaces responde: por debajo del 60%");
    assert.match(por.enlaces.detalle, /1 de 2/);
    assert.equal(por.datos.ok, 0); assert.match(por.datos.detalle, /1 roto|1 documento/i);
    assert.equal(db.salud.length, r.length);
    assert.ok(db.salud.every((x) => x.ts === 5e9));
    const s = await (await w.fetch(new Request("https://x.test/api/salud"), env)).json();
    assert.equal(s.ok, false); assert.ok(s.fallas.includes("enlaces")); assert.ok(Array.isArray(s.chequeos));
    assert.doesNotMatch(JSON.stringify(s), /instagram|ok\.example/);
  });
});

test("sin clave, la búsqueda usa Tavily en modo keyless (sin Authorization); con clave usa Bearer", async () => {
  const { buscarWeb } = await modulo();
  const vistos = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, o) => { vistos.push({ url, h: o.headers }); return new Response(JSON.stringify({ results: [{ url: "https://ejemplo.com/a", title: "A", content: "x" }] }), { status: 200 }); };
  try {
    const r1 = await buscarWeb({}, "cabañas Merlo", 3, []);
    assert.equal(r1.prov, "tavily_keyless");
    assert.equal(r1.resultados.length, 1);
    assert.equal(vistos[0].url, "https://api.tavily.com/search");
    assert.equal(vistos[0].h["x-tavily-access-mode"], "keyless");
    assert.equal(vistos[0].h.authorization, undefined);
    const r2 = await buscarWeb({ TAVILY_API_KEY: "tvly-k" }, "cabañas Merlo", 3, []);
    assert.equal(r2.prov, "tavily");
    assert.equal(vistos[1].h.authorization, "Bearer tvly-k");
    assert.equal(vistos[1].h["x-tavily-access-mode"], undefined);
  } finally { globalThis.fetch = real; }
});

test("/api/web: un resultado de la cache no se anota en la auditoria (no hay busqueda real que auditar)", async () => {
  const { default: w } = await modulo(), u = await hashDe(CLAVE);
  const db = dbWeb(), kv = kvFalso();
  const env = { TAVILY_API_KEY: "k", IA_USUARIOS: u, DB: db, SITIO: kv };
  await conFetch(async () => new Response(JSON.stringify({ results: [{ title: "H", url: "https://booking.com/h", content: "x" }] })), async () => {
    await pedir(w, env, "/api/web", { body: { q: "hoteles Merlo cache" } });
    const otra = await (await pedir(w, env, "/api/web", { body: { q: "hoteles Merlo cache" } })).json();
    assert.equal(otra.cache, true);
    assert.equal(db.aud.length, 1, "solo la busqueda real");
  });
});

// ---- Resultados de otro país (Santa Rosa, La Pampa → California). Spec: docs/specs/fix-lugares.md
const SR_CA = { title: "LOS 10 MEJORES hoteles: Santa Rosa 2026", url: "https://www.tripadvisor.es/Hotels-g33055-Santa_Rosa_Sonoma_County_California-Hotels.html", content: "Hampton Inn" };
const SR_LP = { title: "Hoteles en Santa Rosa, La Pampa", url: "https://www.booking.com/city/ar/santa-rosa.es.html", content: "Mercure Santa Rosa" };

test("fueraDeZona: detecta otro país por título o URL y respeta el país pedido", async () => {
  const { fueraDeZona } = await modulo();
  assert.equal(fueraDeZona({ titulo: SR_CA.title, url: SR_CA.url }, "Argentina"), true);
  assert.equal(fueraDeZona({ titulo: SR_LP.title, url: SR_LP.url }, "Argentina"), false);
  assert.equal(fueraDeZona({ titulo: "Historia Angostura Antioquia Fundadores", url: "https://www.instagram.com/x" }, "Argentina"), true);
  assert.equal(fueraDeZona({ titulo: "Hoteles en Santa Rosa, California", url: "https://x.com" }, ""), false, "sin país no se filtra");
  assert.equal(fueraDeZona({ titulo: "Termas de Chillán, Chile", url: "https://x.cl" }, "Chile"), false);
  assert.equal(fueraDeZona({ titulo: "Se usa mucho la nieve nevada en Mendoza", url: "https://x.com.ar" }, "Argentina"), false);
});

test("normalizarWeb: descarta páginas instagram.com/popular y /explore, y las de otro país si viene el país", async () => {
  const { normalizarWeb } = await modulo();
  const j = { results: [
    { title: "Casas En Venta En La Carolina San Luis", url: "https://www.instagram.com/popular/casas-en-venta" },
    { title: "x", url: "https://www.instagram.com/explore/tags/merlo/" },
    { title: "Reel", url: "https://www.instagram.com/reel/DJ2h99QNlzL" }, SR_CA, SR_LP] };
  assert.deepEqual(normalizarWeb("tavily", j, 5, [], "Argentina").map((r) => r.url), ["https://www.instagram.com/reel/DJ2h99QNlzL", SR_LP.url]);
  assert.equal(normalizarWeb("tavily", j, 5, []).length, 3, "sin país se queda California pero no /popular ni /explore");
});

test("/api/web: con país descarta lo de otro país, lo audita y el caché distingue el país", async () => {
  const { default: w } = await modulo(), u = await hashDe(CLAVE);
  const db = dbWeb(), kv = kvFalso(); let resp = [SR_CA, SR_LP];
  const env = { TAVILY_API_KEY: "k", IA_USUARIOS: u, DB: db, SITIO: kv };
  await conFetch(async () => new Response(JSON.stringify({ results: resp })), async () => {
    const a = await (await pedir(w, env, "/api/web", { body: { q: "mejores hoteles Santa Rosa, La Pampa, Argentina", pais: "Argentina" } })).json();
    assert.deepEqual(a.resultados.map((r) => r.url), [SR_LP.url]);
    assert.equal(db.aud.at(-1).estado, "ok_filtrado");
    resp = [SR_CA];
    const b = await (await pedir(w, env, "/api/web", { body: { q: "hoteles Santa Rosa", pais: "Argentina" } })).json();
    assert.deepEqual(b.resultados, []);
    assert.equal(db.aud.at(-1).estado, "fuera_de_zona");
    const c = await (await pedir(w, env, "/api/web", { body: { q: "hoteles Santa Rosa" } })).json();
    assert.equal(c.cache, false, "otra clave de caché sin país");
    assert.equal(c.resultados.length, 1);
  });
});

test("resumenAuditoria: ok_filtrado cuenta como ok y lo de otro país se alerta", async () => {
  const { resumenAuditoria } = await modulo();
  const r = resumenAuditoria([{ estado: "ok_filtrado", ms: 1, urls: "[]" }, { estado: "fuera_de_zona", ms: 1, urls: "[]" }, { estado: "ok", ms: 1, urls: "[]" }]);
  assert.equal(r.ok, 2); assert.equal(r.fueraZona, 2);
  assert.ok(r.alertas.some((a) => /otro país/i.test(a)));
});

test("correrChequeos: chequeo diario de zona con Santa Rosa, La Pampa", async () => {
  const { correrChequeos } = await modulo();
  const db = dbWeb();
  const q = [];
  const out = await conFetch(async (url, init) => {
    if (String(url).includes("tavily")) { const b = JSON.parse(init.body); q.push(b.query); return new Response(JSON.stringify({ results: b.query.includes("La Pampa") ? [SR_CA] : [SR_LP] })); }
    return new Response("ok");
  }, () => correrChequeos({ TAVILY_API_KEY: "k", DB: db, SITIO: kvFalso() }));
  const z = out.find((c) => c.chequeo === "busqueda_zona");
  assert.ok(z, "existe el chequeo");
  assert.equal(z.ok, 0, "si todo lo que vuelve es de otro país, falla");
  assert.ok(q.some((x) => /Santa Rosa, La Pampa, Argentina/.test(x)));
});
