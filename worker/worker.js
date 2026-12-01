import { MS_DIA, redIP, tope, decodificar, permitidos, hayIA, usoHoy, resp, sha } from "./comun.js";
import { verificar, ir, cspPara, estaticoValido, publicar, servir } from "./sitio.js";
import { claveValida, cookieSesion, cookieBorrar, permitidosGh, crearSesion, autenticar, usuario, csrfOk, auth, apiEstado, SES_ABSOLUTA } from "./sesion.js";
export { redIP, tope, permitidos } from "./comun.js";
export { verificar, cspPara, estaticoValido } from "./sitio.js";
export { claveValida, cookieSesion, cookieBorrar, permitidosGh, crearSesion, usuario } from "./sesion.js";

// Ruta 2027: sirve index.html desde KV y lo actualiza solo cuando lo pide la CI del repo.
// Fuera de Claude, /api guarda los datos en D1 por "codigo de sincronizacion" y hace de puente con un modelo de IA
// (DeepSeek por defecto; Claude solo si hay ANTHROPIC_API_KEY, necesario para leer imagenes).
// Sin secretos: la CI se identifica con el token OIDC de GitHub Actions (firmado por GitHub), y aca se verifica
// la firma, el repo, la rama y el destinatario.

const MODELO = "claude-sonnet-5-5";
const MODELO_DEEPSEEK = "deepseek-chat"; // se cambia sin tocar codigo con el secreto/variable IA_MODELO
// Con imagenes DeepSeek usa su modelo de vision (https://api-docs.deepseek.com/guides/vision): deepseek-chat no las lee. Se cambia con IA_MODELO_VISION.
const MODELO_DEEPSEEK_VISION = "deepseek-flash";
const TOPE_DIA = 30; // pedidos de IA por codigo y por dia (se cambia con IA_TOPE_DIA)
const MAX_DOC = 200 * 1024, MAX_DOCS = 5000;
const TOPE_ESCRITURAS = 1000; // guardados por IP y por dia, sume los codigos que sume (ESCRITURAS_TOPE_DIA)
const ESPERA_IA = 150000; // ms maximos esperando al modelo


// Modelo abierto (Apache 2.0) de Cloudflare Workers AI: lee imagenes y no pide aceptar licencias. Se cambia con IA_MODELO_AI.
const MODELO_AI = "@cf/mistralai/mistral-small-3.1-24b-instruct";

// Toma el primer JSON (objeto o arreglo) de una respuesta de texto del modelo.
export function primerJSON(t) {
  const s = String(t || "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try { return JSON.parse(s); } catch {}
  const i = s.search(/[[{]/);
  if (i < 0) return null;
  // Acotado: solo los ultimos 30 cierres posibles (antes probaba todos: O(n^2) con texto largo).
  let intentos = 0;
  for (let j = s.length; j > i && intentos < 30; j--) {
    if (s[j - 1] !== "}" && s[j - 1] !== "]") continue;
    intentos++;
    try { return JSON.parse(s.slice(i, j)); } catch {}
  }
  return null;
}

// ---------- Búsqueda web en tiempo real + auditoría + chequeos diarios ----------
// Proveedor: TAVILY_API_KEY (plan gratis recurrente) o FIRECRAWL_API_KEY; sin ninguna, Tavily en modo keyless
// (gratis, sin cuenta, con límite compartido: header X-Tavily-Access-Mode). La clave vive solo como secreto del Worker.
const TOPE_RUTA = 100; // rutas por usuario y por dia (RUTA_TOPE_DIA); ORS gratis da 2.000/dia en total
const TOPE_WEB = 60; // búsquedas por código y por día (WEB_TOPE_DIA)
const hostDe = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const proveedorWeb = (env) => (env.TAVILY_API_KEY ? "tavily" : env.FIRECRAWL_API_KEY ? "firecrawl" : env.WEB_KEYLESS === "no" ? null : "tavily_keyless");

// Resultados de otro país: el buscador confunde ciudades homónimas (Santa Rosa, La Pampa → Santa Rosa, California).
// Se mira solo título y URL (el resumen trae demasiado texto suelto). Solo se filtra si el destino es de Sudamérica.
const PAISES_SUD = ["argentina", "chile", "uruguay", "paraguay", "bolivia", "brasil", "peru"];
const AJENOS = ["california", "sonoma", "estados unidos", "united states", "texas", "florida", "espana", "spain", "mexico",
  "colombia", "antioquia", "venezuela", "ecuador", "guatemala", "honduras", "el salvador", "costa rica", "panama", "cuba",
  "puerto rico", "filipinas", "philippines", "italia", "italy", "francia", "france", "portugal"];
const sinTilde = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function fueraDeZona(r, pais) {
  const p = sinTilde(pais).trim();
  if (!PAISES_SUD.includes(p)) return false;
  let u = ""; try { u = decodeURIComponent(new URL(String(r && r.url)).pathname); } catch {}
  const t = " " + sinTilde((r && r.titulo) + " " + u).replace(/[^a-z0-9]+/g, " ") + " ";
  return AJENOS.some((a) => a !== p && t.includes(" " + a + " "));
}
// Páginas de Instagram que no son reels ni cuentas: agregadores de etiquetas sin relación con el destino.
const esRelleno = (d) => /(^|\.)instagram\.com$/.test(d.hostname) && /^\/(popular|explore)\//.test(d.pathname);

export function normalizarWeb(prov, j, limite = 5, excluir = [], pais = "", cuenta = null) {
  const crudo = prov === "firecrawl" ? (j && j.data && (j.data.web || (Array.isArray(j.data) ? j.data : []))) : j && j.results;
  const vistos = new Set(), out = [];
  for (const r of Array.isArray(crudo) ? crudo : []) {
    let d; try { d = new URL(String(r && r.url)); } catch { continue; }
    if (d.protocol !== "https:" || d.username || d.password) continue;
    const h = d.hostname.replace(/^www\./, "");
    if (excluir.some((e) => h === e || h.endsWith("." + e))) continue;
    if (esRelleno(d)) continue;
    if (vistos.has(d.href)) continue;
    vistos.add(d.href);
    const x = { titulo: String(r.title || h).slice(0, 160), url: d.href, resumen: String(r.content || r.description || "").slice(0, 400) };
    if (fueraDeZona(x, pais)) { if (cuenta) cuenta.fuera++; continue; }
    out.push(x);
    if (out.length >= limite) break;
  }
  return out;
}

export async function buscarWeb(env, q, limite = 5, excluir = [], pais = "") {
  const prov = proveedorWeb(env);
  if (!prov) throw new Error("sin_proveedor");
  const auth = prov === "tavily" ? { authorization: "Bearer " + env.TAVILY_API_KEY } : { "x-tavily-access-mode": "keyless" };
  const r = prov !== "firecrawl"
    ? await fetch("https://api.tavily.com/search", { method: "POST", signal: AbortSignal.timeout(15000), headers: { ...auth, "content-type": "application/json" },
        body: JSON.stringify({ query: q, max_results: Math.min(limite + excluir.length * 2 + (pais ? 4 : 0), 10), search_depth: "basic", exclude_domains: excluir }) })
    : await fetch("https://api.firecrawl.dev/v2/search", { method: "POST", signal: AbortSignal.timeout(20000), headers: { authorization: "Bearer " + env.FIRECRAWL_API_KEY, "content-type": "application/json" },
        body: JSON.stringify({ query: q, limit: Math.min(limite + excluir.length * 2 + (pais ? 4 : 0), 10), sources: ["web"] }) });
  if (!r.ok) throw new Error("http_" + r.status);
  const cuenta = { fuera: 0 };
  return { prov, resultados: normalizarWeb(prov, await r.json(), limite, excluir, pais, cuenta), fuera: cuenta.fuera };
}

export function resumenAuditoria(filas) {
  const total = filas.length;
  if (!total) return { total: 0, ok: 0, vacias: 0, errores: 0, fueraZona: 0, tasaOk: 0, msMedio: 0, dominios: [], alertas: [] };
  const ok = filas.filter((f) => f.estado === "ok" || f.estado === "cache" || f.estado === "ok_filtrado").length;
  const fueraZona = filas.filter((f) => f.estado === "ok_filtrado" || f.estado === "fuera_de_zona").length;
  const vacias = filas.filter((f) => f.estado === "vacio").length, errores = filas.filter((f) => f.estado === "error").length;
  const dom = new Map();
  for (const f of filas) { let us = []; try { us = JSON.parse(f.urls || "[]"); } catch {} for (const x of us) { const h = hostDe(x.u); if (h) dom.set(h, (dom.get(h) || 0) + 1); } }
  const dominios = [...dom].map(([dominio, n]) => ({ dominio, n })).sort((a, b) => b.n - a.n || a.dominio.localeCompare(b.dominio)).slice(0, 10);
  const alertas = [];
  if (vacias / total >= 0.2) alertas.push(`Muchas búsquedas vacías: ${vacias} de ${total}. Revisá cómo se arman las consultas.`);
  if (errores > 0) alertas.push(`Hubo ${errores} error${errores === 1 ? "" : "es"} del buscador.`);
  if (fueraZona > 0) alertas.push(`${fueraZona} búsqueda${fueraZona === 1 ? "" : "s"} trajo resultados de otro país (se descartaron).`);
  return { total, ok, vacias, errores, fueraZona, tasaOk: ok / total, msMedio: Math.round(filas.reduce((s, f) => s + (+f.ms || 0), 0) / total), dominios, alertas };
}

export function estadoSalud(filas, ahora = Date.now()) {
  if (!filas.length) return { ok: false, fallas: [], viejo: true, ts: 0, chequeos: [] };
  const ts = Math.max(...filas.map((f) => f.ts)), run = filas.filter((f) => f.ts === ts);
  const fallas = run.filter((f) => !f.ok).map((f) => f.chequeo), viejo = ahora - ts > 36 * 3600e3;
  return { ok: !viejo && !fallas.length, fallas, viejo, ts, chequeos: run.map((f) => ({ chequeo: f.chequeo, ok: !!f.ok, ms: f.ms, detalle: f.detalle })) };
}

async function registrar(env, u, o) {
  try {
    await env.DB.prepare("INSERT INTO auditoria (id, u, ts, tipo, q, prov, ms, n, estado, urls) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), u, Date.now(), o.tipo, o.q, o.prov, o.ms, o.n, o.estado, JSON.stringify((o.resultados || []).map((r) => ({ t: r.titulo, u: r.url })))).run();
  } catch {}
}

// ---------- Datos de referencia (F3 de cuentas reales): dolar y monedas del BCRA, IPC nacional del INDEC ----------
// Fuentes oficiales y gratuitas, sin clave. Se leen desde el cron (nunca desde el cliente: la CSP no cambia) y se guardan en KV con su fecha.
// Si una fuente cae queda el ultimo valor con la fecha en que se leyo. El dolar es el mayorista (Com. A 3500): que dolar usar en los precios es decision del dueño.
const REF_KEY = "ref", IPC_ID = "148.3_INIVELNAL_DICI_M_26";
const URL_BCRA = "https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones";
const URL_IPC = `https://apis.datos.gob.ar/series/api/series/?ids=${IPC_ID}&limit=36&sort=desc&format=json`;
const positivo = (x) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : null);
export function leerBcra(j) {
  const r = j && j.results;
  if (!r || typeof r.fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.fecha) || !Array.isArray(r.detalle)) return null;
  const de = (c) => { const x = r.detalle.find((d) => d && d.codigoMoneda === c); return x ? positivo(x.tipoCotizacion) : null; };
  const usd = de("USD");
  return usd === null ? null : { fecha: r.fecha, usd, clp: de("CLP"), brl: de("BRL"), uyu: de("UYU") };
}
export function leerIpc(j) {
  const filas = j && Array.isArray(j.data) ? j.data : [];
  return filas.filter((f) => Array.isArray(f) && /^\d{4}-\d{2}-\d{2}$/.test(f[0]) && positivo(f[1]) !== null)
    .map((f) => ({ mes: f[0].slice(0, 7), indice: f[1] })).sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : 0));
}
async function traer(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { accept: "application/json" } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
export async function actualizarRef(env, ahora = Date.now()) {
  let previo = {};
  try { previo = JSON.parse((await env.SITIO.get(REF_KEY)) || "{}") || {}; } catch {}
  const ref = { usd: null, clp: null, brl: null, uyu: null, fecha: null, ipc: [], ipcHasta: null, ...previo, fuentes: { ...(previo.fuentes || {}) } };
  try {
    const x = leerBcra(await traer(URL_BCRA));
    if (!x) throw new Error("sin datos");
    Object.assign(ref, { usd: x.usd, clp: x.clp ?? ref.clp, brl: x.brl ?? ref.brl, uyu: x.uyu ?? ref.uyu, fecha: x.fecha });
    ref.fuentes.bcra = { ok: true, url: URL_BCRA, fecha: x.fecha, ts: ahora };
  } catch { ref.fuentes.bcra = { ...(ref.fuentes.bcra || { url: URL_BCRA }), ok: false, ts: ahora }; }
  try {
    const m = leerIpc(await traer(URL_IPC));
    if (!m.length) throw new Error("sin datos");
    ref.ipc = m; ref.ipcHasta = m[m.length - 1].mes;
    ref.fuentes.ipc = { ok: true, url: URL_IPC, fecha: ref.ipcHasta, ts: ahora };
  } catch { ref.fuentes.ipc = { ...(ref.fuentes.ipc || { url: URL_IPC }), ok: false, ts: ahora }; }
  ref.ts = ahora;
  try { await env.SITIO.put(REF_KEY, JSON.stringify(ref)); } catch {}
  return ref;
}

// Revisión diaria (cron del Worker): servicios de los que depende la app, enlaces ya devueltos, y estado de los datos.
export async function correrChequeos(env, ahora = Date.now()) {
  const out = [];
  const medir = async (chequeo, fn) => {
    const t = Date.now();
    try { const [ok, detalle] = await fn(); out.push({ chequeo, ok: ok ? 1 : 0, ms: Date.now() - t, detalle: String(detalle).slice(0, 300) }); }
    catch (e) { out.push({ chequeo, ok: 0, ms: Date.now() - t, detalle: "falló: " + String(e && e.message || e).slice(0, 120) }); }
  };
  await medir("d1", async () => { await env.DB.prepare("SELECT 1 AS x").first(); return [true, "responde"]; });
  await medir("kv", async () => { const h = await env.SITIO.get("index.html"); return [/^<!DOCTYPE html>/i.test(h || ""), h ? `página publicada (${h.length} bytes)` : "no hay página publicada"]; });
  await medir("mapa_embebido", async () => { const r = await fetch("https://maps.google.com/maps?saddr=-32.88950%2C-68.84580&daddr=-36.62000%2C-64.29000&hl=es&output=embed", { signal: AbortSignal.timeout(12000) }); return [r.ok, "HTTP " + r.status]; });
  await medir("redireccion", async () => {
    const f = (u) => ir(new Request("https://x.test/ir?u=" + encodeURIComponent(u)), new URL("https://x.test/ir?u=" + encodeURIComponent(u))).status;
    const a = f("https://www.booking.com/searchresults.es.html?ss=Merlo"), b = f("https://evil.example/");
    return [a === 302 && b === 400, `permitido ${a}, ajeno ${b}`];
  });
  await medir("busqueda", async () => {
    if (!proveedorWeb(env)) return [false, "no hay clave de buscador cargada"];
    const r = await buscarWeb(env, "alojamientos Merlo San Luis", 3, []);
    return [r.resultados.length > 0, `${r.prov}: ${r.resultados.length} resultados`];
  });
  // Ciudad homónima: tiene que volver algo de La Pampa y no solo de otro país
  await medir("busqueda_zona", async () => {
    if (!proveedorWeb(env)) return [false, "no hay clave de buscador cargada"];
    const r = await buscarWeb(env, "hoteles Santa Rosa, La Pampa, Argentina", 3, [], "Argentina");
    return [r.resultados.length > 0, `${r.resultados.length} de la zona, ${r.fuera} de otro país descartados`];
  });
  await medir("enlaces", async () => {
    const rs = (await env.DB.prepare("SELECT urls FROM auditoria WHERE ts > ? ORDER BY ts DESC LIMIT 40").bind(ahora - 3 * 86400e3).all()).results || [];
    const us = [...new Set(rs.flatMap((r) => { try { return JSON.parse(r.urls || "[]").map((x) => x.u); } catch { return []; } }))].slice(0, 15);
    if (!us.length) return [true, "sin enlaces nuevos para revisar"];
    const vivos = (await Promise.all(us.map(async (u) => { try { const r = await fetch(u, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(8000) }); return r.status < 400 || [401, 403, 405, 429].includes(r.status); } catch { return false; } }))).filter(Boolean).length;
    return [vivos / us.length >= 0.6, `${vivos} de ${us.length} responden`];
  });
  await medir("datos", async () => {
    const rs = (await env.DB.prepare("SELECT data FROM docs LIMIT 6000").all()).results || []; let roto = 0, ins = 0;
    for (const r of rs) { try { const d = JSON.parse(r.data); if (d && typeof d.link === "string" && d.link && !/^https:\/\//i.test(d.link)) ins++; } catch { roto++; } }
    return [roto === 0, `${rs.length} documentos; ${roto} roto${roto === 1 ? "" : "s"}; ${ins} con enlace inseguro`];
  });
  await medir("ref", async () => {
    const r = await actualizarRef(env, ahora), b = r.fuentes.bcra, i = r.fuentes.ipc;
    return [b.ok && i.ok, `BCRA ${b.ok ? "ok" : "cayó"} (dólar ${r.usd ?? "sin dato"} al ${r.fecha ?? "—"}); IPC ${i.ok ? "ok" : "cayó"} (hasta ${r.ipcHasta ?? "—"})`];
  });
  if (env.ORS_API_KEY) await medir("ors", async () => {
    const r = await fetch("https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson", { method: "POST", headers: { authorization: env.ORS_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ coordinates: [[-68.8458, -32.8895], [-68.8, -32.9]] }), signal: AbortSignal.timeout(15000) });
    return [r.ok, "HTTP " + r.status];
  });
  for (const o of out) await env.DB.prepare("INSERT INTO salud (ts, chequeo, ok, ms, detalle) VALUES (?, ?, ?, ?, ?)").bind(ahora, o.chequeo, o.ok, o.ms, o.detalle).run();
  try {
    await env.DB.prepare("DELETE FROM auditoria WHERE ts < ?").bind(ahora - 90 * 86400e3).run();
    await env.DB.prepare("DELETE FROM salud WHERE ts < ?").bind(ahora - 60 * 86400e3).run();
    await env.DB.prepare("DELETE FROM ia_uso WHERE dia < ?").bind(new Date(ahora - 30 * 86400e3).toISOString().slice(0, 10)).run();
  } catch {}
  // Login: sesiones vencidas, pasadas de 400 dias o rotadas hace mas de 30 dias, y logins a medio hacer. Aparte, por si las tablas aun no existen.
  try {
    await env.DB.prepare("DELETE FROM sesiones WHERE vence < ? OR creada < ? OR (rota IS NOT NULL AND rota < ?)").bind(ahora, ahora - SES_ABSOLUTA, ahora - 30 * MS_DIA).run();
    await env.DB.prepare("DELETE FROM oauth_estados WHERE vence < ?").bind(ahora).run();
  } catch {}
  return out;
}

async function api(req, env, url, ctx) {
  // Referencia publica (dolar, monedas, IPC): son datos oficiales sin nada personal; no pide codigo ni cookie.
  if (url.pathname === "/api/ref") {
    if (req.method !== "GET") return resp({ code: "metodo_no_permitido" }, 405);
    let ref = null;
    try { ref = JSON.parse((await env.SITIO.get(REF_KEY)) || "null"); } catch {}
    const { usd = null, clp = null, brl = null, uyu = null, fecha = null, ipc = [], ipcHasta = null, fuentes = {}, ts = null } = ref || {};
    return resp({ usd, clp, brl, uyu, fecha, ipc, ipcHasta, fuentes, ts });
  }
  const escribe = ["POST", "PUT", "DELETE"].includes(req.method), csrf = !escribe || csrfOk(req, url);
  const a = await autenticar(req, env, ctx, csrf), u = a && a.u;
  if (a && a.via === "cookie" && !csrf) return resp({ code: "csrf" }, 403);
  if (url.pathname === "/api/estado") return apiEstado(env, a, u);
  if (url.pathname === "/api/salud") {
    const r = await env.DB.prepare("SELECT ts, chequeo, ok, ms, detalle FROM salud ORDER BY ts DESC LIMIT 60").all();
    const s = estadoSalud(r.results || []);
    // Sin clave solo el semaforo: el detalle (conteos y errores internos) es para quien usa la app.
    return resp(u ? s : { ...s, chequeos: s.chequeos.map((c) => ({ chequeo: c.chequeo, ok: c.ok })) });
  }
  if (!u) return resp({ code: a && a.pendiente ? "sin_vinculo" : "sin_clave" }, 401);
  if (url.pathname === "/api/auditoria" && req.method === "GET") {
    const r = await env.DB.prepare("SELECT ts, tipo, q, prov, ms, n, estado, urls FROM auditoria WHERE u = ? ORDER BY ts DESC LIMIT 200").bind(u).all();
    const filas = (r.results || []).map((x) => { let us = []; try { us = JSON.parse(x.urls || "[]"); } catch {} return { ...x, urls: us }; });
    return resp({ resumen: resumenAuditoria(r.results || []), filas });
  }
  // F8: ruta por caminos con OpenRouteService (respaldo de OSRM). Devuelve la misma forma que OSRM para que el cliente la lea igual.
  if (url.pathname === "/api/ruta" && req.method === "POST") {
    if (!env.ORS_API_KEY) return resp({ code: "sin_ruteo" }, 503);
    let b; try { b = await req.json(); } catch { return resp({ code: "invalido" }, 400); }
    const cs = b && b.coords;
    if (!Array.isArray(cs) || cs.length < 2 || cs.length > 8 || !cs.every((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 90 && Math.abs(c[1]) <= 180)) return resp({ code: "invalido" }, 400);
    const pts = cs.map((c) => [+(+c[1]).toFixed(4), +(+c[0]).toFixed(4)]), clave = "ruta:" + (await sha(JSON.stringify(pts)));
    try { const c = await env.SITIO.get(clave); if (c) return resp(JSON.parse(c)); } catch {}
    if ((await usoHoy(env, u + ":ruta")) > tope(env.RUTA_TOPE_DIA, TOPE_RUTA)) return resp({ code: "tope_diario" }, 429);
    try {
      const r = await fetch("https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson", { method: "POST", headers: { authorization: env.ORS_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ coordinates: pts, geometry_simplify: true }), signal: AbortSignal.timeout(15000) });
      if (!r.ok) return resp({ code: "ruteo_error" }, 502);
      const f = (await r.json()).features[0], sm = f.properties.summary, sg = f.properties.segments, co = f.geometry.coordinates;
      if (![sm.distance, sm.duration].every(Number.isFinite) || !Array.isArray(sg) || !sg.length || !sg.every((x) => Number.isFinite(x.distance) && Number.isFinite(x.duration)) || !Array.isArray(co)) return resp({ code: "ruteo_error" }, 502);
      const out = { prov: "ors", atrib: "© openrouteservice.org by HeiGIT | Map data © OpenStreetMap contributors", routes: [{ distance: sm.distance, duration: sm.duration, legs: sg.map((x) => ({ distance: x.distance, duration: x.duration })), geometry: { coordinates: co.slice(0, 3000) } }] };
      try { await env.SITIO.put(clave, JSON.stringify(out), { expirationTtl: 7 * 86400 }); } catch {}
      return resp(out);
    } catch { return resp({ code: "ruteo_error" }, 502); }
  }
  if (url.pathname === "/api/web" && req.method === "POST") {
    if (!permitidos(env).has(u)) return resp({ code: "ia_no_autorizada" }, 403);
    if (!proveedorWeb(env)) return resp({ code: "sin_buscador" }, 503);
    let b; try { b = await req.json(); } catch { return resp({ code: "invalido" }, 400); }
    const q = String(b.q || "").trim().slice(0, 300);
    if (q.length < 3) return resp({ code: "invalido" }, 400);
    const limite = Math.max(1, Math.min(+b.limite || 4, 8)), ex = (Array.isArray(b.ex) ? b.ex : []).map((x) => String(x).toLowerCase()).filter((x) => /^[a-z0-9.-]{3,60}$/.test(x)).slice(0, 8);
    const pais = /^[A-Za-zÁÉÍÓÚáéíóúñÑ ]{3,30}$/.test(String(b.pais || "")) ? String(b.pais).trim() : "";
    const tipo = String(b.tipo || "web").slice(0, 30), clave = "web:" + (await sha([q.toLowerCase(), ex.join(","), limite, pais.toLowerCase()].join("|")));
    if (!b.fresco) {
      const c = await env.SITIO.get(clave);
      if (c) { let d = null; try { d = JSON.parse(c); } catch {} if (d) { return resp({ resultados: d.resultados, cache: true, prov: d.prov }); } }
    }
    if ((await usoHoy(env, u + ":web")) > tope(env.WEB_TOPE_DIA, TOPE_WEB)) return resp({ code: "tope_diario" }, 429);
    const t0 = Date.now();
    try {
      const d = await buscarWeb(env, q, limite, ex, pais);
      const estado = d.resultados.length ? (d.fuera ? "ok_filtrado" : "ok") : d.fuera ? "fuera_de_zona" : "vacio";
      await registrar(env, u, { tipo, q, prov: d.prov, ms: Date.now() - t0, n: d.resultados.length, estado, resultados: d.resultados });
      // El cache es best-effort: si KV falla al guardar, no se pierde la respuesta buena.
      if (d.resultados.length) { try { await env.SITIO.put(clave, JSON.stringify({ prov: d.prov, resultados: d.resultados }), { expirationTtl: 3600 }); } catch {} }
      return resp({ resultados: d.resultados, cache: false, prov: d.prov });
    } catch (e) {
      await registrar(env, u, { tipo, q, prov: proveedorWeb(env), ms: Date.now() - t0, n: 0, estado: "error", resultados: [] });
      return resp({ code: "web_error" }, 502);
    }
  }
  const m = url.pathname.match(/^\/api\/datos(?:\/([^/]{1,80}))?$/);
  if (m && req.method === "GET" && !m[1]) {
    const r = await env.DB.prepare("SELECT data FROM docs WHERE u = ?").bind(u).all();
    const docs = [];
    for (const x of r.results || []) { try { docs.push(JSON.parse(x.data)); } catch {} }
    return resp({ docs });
  }
  if (m && m[1] && req.method === "PUT") {
    const id = decodificar(m[1]);
    if (id === null || !/^[A-Za-z0-9_-]{1,80}$/.test(id)) return resp({ code: "invalido" }, 400);
    const txt = await req.text();
    if (new TextEncoder().encode(txt).length > MAX_DOC) return resp({ code: "quota_exceeded" }, 413);
    let d; try { d = JSON.parse(txt); } catch { return resp({ code: "invalido" }, 400); }
    if (!d || typeof d !== "object" || d.id !== id) return resp({ code: "invalido" }, 400);
    // La IP se guarda solo como hash: alcanza para contar sin saber de quien es.
    const ip = "ip:" + (await sha("ruta2027-ip:" + redIP(req.headers.get("cf-connecting-ip") || "sin-ip")));
    if ((await usoHoy(env, ip)) > tope(env.ESCRITURAS_TOPE_DIA, TOPE_ESCRITURAS)) return resp({ code: "tope_escrituras" }, 429);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM docs WHERE u = ?").bind(u).first();
    if (n.n >= MAX_DOCS) return resp({ code: "quota_exceeded" }, 413);
    await env.DB.prepare("INSERT INTO docs (u, id, data) VALUES (?, ?, ?) ON CONFLICT(u, id) DO UPDATE SET data = excluded.data").bind(u, id, txt).run();
    return resp({ ok: true });
  }
  if (m && m[1] && req.method === "DELETE") {
    const id = decodificar(m[1]);
    if (id === null || !/^[A-Za-z0-9_-]{1,80}$/.test(id)) return resp({ code: "invalido" }, 400);
    await env.DB.prepare("DELETE FROM docs WHERE u = ? AND id = ?").bind(u, id).run();
    return resp({ ok: true });
  }
  if (url.pathname === "/api/ia" && req.method === "POST") {
    if (!hayIA(env)) return resp({ code: "sin_ia" }, 503);
    if (!permitidos(env).has(u)) return resp({ code: "ia_no_autorizada" }, 403);
    let b; try { b = await req.json(); } catch { return resp({ code: "invalido" }, 400); }
    // Primero se descartan las invalidas y despues se recorta a 5 (una entrada rota al principio no se come un lugar); se miran como mucho 50.
    const imgs = (Array.isArray(b.images) ? b.images : []).slice(0, 50).filter((x) => x && /^image\/(png|jpeg|webp|gif)$/.test(x.type) && typeof x.data === "string").slice(0, 5);
    const texto = String(b.prompt || "").slice(0, 60000) + "\n\nRespondé solo con JSON válido, sin texto antes ni después.";
    const usaClaude = !!env.ANTHROPIC_API_KEY && (imgs.length > 0 || !env.DEEPSEEK_API_KEY);
    // Orden: Claude (si hay clave) > modelo abierto en Workers AI > DeepSeek.
    const usaAI = !!env.AI && !usaClaude && (imgs.length > 0 || !env.DEEPSEEK_API_KEY);
    const visionDS = imgs.length > 0 && !usaClaude && !usaAI && !!env.DEEPSEEK_API_KEY;
    if (imgs.length && !usaClaude && !usaAI && !visionDS) return resp({ code: "sin_imagenes" }, 422);
    if ((await usoHoy(env, u)) > tope(env.IA_TOPE_DIA, TOPE_DIA)) return resp({ code: "tope_diario" }, 429);
    let r, leer;
    const signal = AbortSignal.timeout(ESPERA_IA);
    try {
    if (usaClaude) {
      const content = [...imgs.map((x) => ({ type: "image", source: { type: "base64", media_type: x.type, data: x.data } })), { type: "text", text: texto }];
      r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal,
        headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: MODELO, max_tokens: 8000, messages: [{ role: "user", content }] }) });
      leer = (j) => (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
    } else if (usaAI) {
      const content = imgs.length ? [{ type: "text", text: texto }, ...imgs.map((x) => ({ type: "image_url", image_url: { url: `data:${x.type};base64,${x.data}` } }))] : texto;
      const out = await env.AI.run(env.IA_MODELO_AI || MODELO_AI, { messages: [{ role: "user", content }], max_tokens: Math.min(Number(env.IA_MAX_TOKENS) || 4000, 8000) });
      r = { ok: true, status: 200, json: async () => out };
      leer = (j) => (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || (typeof j.response === "string" ? j.response : "");
    } else {
      r = await fetch("https://api.deepseek.com/chat/completions", { method: "POST", signal,
        headers: { authorization: "Bearer " + env.DEEPSEEK_API_KEY, "content-type": "application/json" },
        body: JSON.stringify({ model: visionDS ? (env.IA_MODELO_VISION || MODELO_DEEPSEEK_VISION) : (env.IA_MODELO || MODELO_DEEPSEEK), max_tokens: Math.min(Number(env.IA_MAX_TOKENS) || 8000, 32000), stream: false,
          messages: [{ role: "user", content: visionDS ? [{ type: "text", text: texto }, ...imgs.map((x) => ({ type: "image_url", image_url: { url: `data:${x.type};base64,${x.data}` } }))] : texto }] }) });
      leer = (j) => (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
    }
    } catch (e) {
      if (e && (e.name === "TimeoutError" || e.name === "AbortError")) return resp({ code: "ia_timeout" }, 504);
      // Workers AI avisa asi cuando se agota el cupo gratis del dia (10.000 neuronas).
      if (usaAI && /allocation|neurons|quota|rate/i.test(String(e && e.message))) return resp({ code: "rate_limited" }, 429);
      return resp({ code: "ia_error" }, 502);
    }
    // DeepSeek sin saldo (402): si hay modelo abierto en Workers AI, la consulta sigue ahi en vez de cortarse.
    if (r.status === 402 && !usaClaude && !usaAI && env.AI) {
      try {
        const content = imgs.length ? [{ type: "text", text: texto }, ...imgs.map((x) => ({ type: "image_url", image_url: { url: `data:${x.type};base64,${x.data}` } }))] : texto;
        const out = await env.AI.run(env.IA_MODELO_AI || MODELO_AI, { messages: [{ role: "user", content }], max_tokens: Math.min(Number(env.IA_MAX_TOKENS) || 4000, 8000) });
        r = { ok: true, status: 200, json: async () => out };
        leer = (j) => (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || (typeof j.response === "string" ? j.response : "");
      } catch (e) { return resp({ code: /allocation|neurons|quota|rate/i.test(String(e && e.message)) ? "rate_limited" : "ia_error" }, /allocation|neurons|quota|rate/i.test(String(e && e.message)) ? 429 : 502); }
    }
    if (r.status === 429 || r.status === 529) return resp({ code: "rate_limited" }, 429);
    // 402 = la cuenta del modelo no tiene saldo: no es un error pasajero (reintentar no sirve) y el dueño tiene que cargar credito.
    if (r.status === 402) return resp({ code: "ia_sin_saldo" }, 402);
    // Si el modelo de vision no esta disponible para esta cuenta, la app lo dice claro en vez de un error generico.
    if (!r.ok && visionDS && [400, 404, 422].includes(r.status)) return resp({ code: "sin_imagenes" }, 422);
    if (!r.ok) return resp({ code: "ia_error" }, 502);
    let j; try { j = await r.json(); } catch (e) { return resp({ code: e && e.name === "TimeoutError" ? "ia_timeout" : "ia_error" }, e && e.name === "TimeoutError" ? 504 : 502); }
    const crudo = leer(j), out = primerJSON(crudo);
    if (out !== null) return resp({ result: out });
    // Sin JSON: se informa por que (fin "length" = el modelo gasto los tokens antes de responder) sin devolver su texto.
    const fin = (j.choices && j.choices[0] && j.choices[0].finish_reason) || j.stop_reason || null;
    return resp({ code: "invalid_json", fin, largo: crudo.length }, 502);
  }
  return resp({ code: "no_encontrado" }, 404);
}



export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname.startsWith("/_publicar")) return publicar(req, env, url);
    // Huella del codigo desplegado: la CI la compara con sha256 de worker/worker.js y falla si el Worker en vivo esta viejo.
    if (url.pathname === "/version") return resp({ sha: env.WORKER_SHA || null });
    if (url.pathname === "/ir") return ir(req, url);
    // Si el pedido rotó la cookie, la nueva viaja en la respuesta aunque algo después falle (la fila vieja ya quedó rotada).
    const conCookies = (r, ctx) => { for (const c of ctx.cookies) r.headers.append("set-cookie", c); return r; };
    if (url.pathname.startsWith("/api/")) { const ctx = { cookies: [] }; return conCookies(await api(req, env, url, ctx).catch(() => resp({ code: "error" }, 500)), ctx); }
    if (url.pathname.startsWith("/auth/")) { const ctx = { cookies: [] }; return conCookies(await auth(req, env, url, ctx).catch(() => resp({ code: "error" }, 500)), ctx); }
    return servir(req, env, url);
  },
  async scheduled(_ev, env, ctx) { ctx.waitUntil(correrChequeos(env)); },
};
