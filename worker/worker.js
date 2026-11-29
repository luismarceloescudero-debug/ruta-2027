// Ruta 2027: sirve index.html desde KV y lo actualiza solo cuando lo pide la CI del repo.
// Fuera de Claude, /api guarda los datos en D1 por "codigo de sincronizacion" y hace de puente con un modelo de IA
// (DeepSeek por defecto; Claude solo si hay ANTHROPIC_API_KEY, necesario para leer imagenes).
// Sin secretos: la CI se identifica con el token OIDC de GitHub Actions (firmado por GitHub), y aca se verifica
// la firma, el repo, la rama y el destinatario.
const ISS = "https://token.actions.githubusercontent.com";
const AUD = "ruta-2027-worker";
const REPO = "luismarceloescudero-debug/ruta-2027";
const REF = "refs/heads/main";
const MAX = 5 * 1024 * 1024;

const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(b64u(s)));

export async function verificar(jwt, jwks, ahora = Date.now() / 1000) {
  const [h, p, f] = String(jwt || "").split(".");
  if (!h || !p || !f) return false;
  let head, cl;
  try { head = json(h); cl = json(p); } catch { return false; }
  if (head.alg !== "RS256") return false;
  const jwk = (jwks.keys || []).find((k) => k.kid === head.kid);
  if (!jwk) return false;
  const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(f), new TextEncoder().encode(h + "." + p));
  return ok && cl.iss === ISS && cl.aud === AUD && cl.repository === REPO && cl.ref === REF &&
    cl.job_workflow_ref === REPO + "/.github/workflows/publicar.yml@" + REF &&
    typeof cl.exp === "number" && cl.exp > ahora && (cl.nbf || 0) <= ahora + 60;
}

const MODELO = "claude-sonnet-5-5";
const MODELO_DEEPSEEK = "deepseek-chat"; // se cambia sin tocar codigo con el secreto/variable IA_MODELO
// Con imagenes DeepSeek usa su modelo de vision (https://api-docs.deepseek.com/guides/vision): deepseek-chat no las lee. Se cambia con IA_MODELO_VISION.
const MODELO_DEEPSEEK_VISION = "deepseek-flash";
const TOPE_DIA = 30; // pedidos de IA por codigo y por dia (se cambia con IA_TOPE_DIA)
const MAX_DOC = 200 * 1024, MAX_DOCS = 5000;
const TOPE_ESCRITURAS = 1000; // guardados por IP y por dia, sume los codigos que sume (ESCRITURAS_TOPE_DIA)
const ESPERA_IA = 150000; // ms maximos esperando al modelo
// IPv6: una conexion comun recibe una red /64 entera; se cuenta por esa red y no por cada direccion.
export function redIP(ip) {
  if (!ip.includes(":")) return ip;
  const [a, b = ""] = ip.toLowerCase().split("::"), ini = a ? a.split(":") : [], fin = b ? b.split(":") : [];
  const g = ip.includes("::") ? [...ini, ...Array(Math.max(0, 8 - ini.length - fin.length)).fill("0"), ...fin] : ini;
  return g.slice(0, 4).map((x) => (parseInt(x, 16) || 0).toString(16)).join(":") + "::/64";
}
// "0" apaga; vacío/espacio = por defecto; negativo o no numérico = por defecto (antes un negativo bloqueaba para siempre).
export const tope = (v, def) => {
  const s = String(v ?? "").trim();
  if (s === "") return def;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : def;
};
const decodificar = (s) => { try { return decodeURIComponent(s); } catch { return null; } };

export const claveValida = (c) => /^[A-Z2-7]{26}$/.test(String(c || ""));
const hashClave = async (c) => {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ruta2027:" + c));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

// ---------- Login con cookie de sesion (docs/specs/login-github-cookie.md, F1: sesiones sin GitHub) ----------
// El `u` de siempre (hash del codigo) sigue siendo la llave de los datos. La cookie solo es otra forma de llegar a el:
// en D1 hay una fila con SHA-256 del token (nunca el token), el id de GitHub y el `u` al que esta vinculada.
const COOKIE_S = "__Host-r27_s";
const COOKIE_MAX = 34560000; // 400 dias en segundos: el maximo que aceptan los navegadores
const MS_DIA = 86400e3;
const SES_INACTIVIDAD = 90 * MS_DIA, SES_ABSOLUTA = 400 * MS_DIA, SES_PENDIENTE = 30 * 60e3;
const ROTAR_CADA = 30 * MS_DIA, GRACIA = 2 * 60e3, SES_MAX = 10;
const ATRIBUTOS = "Path=/; Secure; HttpOnly; SameSite=Lax";
export const cookieSesion = (token) => `${COOKIE_S}=${token}; ${ATRIBUTOS}; Max-Age=${COOKIE_MAX}`;
export const cookieBorrar = () => `${COOKIE_S}=; ${ATRIBUTOS}; Max-Age=0`;
// GITHUB_PERMITIDOS: ids numericos de GitHub separados por coma. Sin lista, nadie. Un id con ceros a la izquierda o con letras se ignora.
export const permitidosGh = (env) => new Set(String(env.GITHUB_PERMITIDOS || "").split(",").map((x) => x.trim()).filter((x) => /^[1-9]\d{0,11}$/.test(x)));
const aleatorio = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
// Una sola cookie con ese nombre y la forma exacta de un token (43 caracteres, como los que emitimos); si no, se ignora sin tocar D1.
function leerCookie(req, nombre) {
  let v = null, n = 0;
  for (const par of (req.headers.get("cookie") || "").split(";")) {
    const i = par.indexOf("=");
    if (i > 0 && par.slice(0, i).trim() === nombre) { n++; v = par.slice(i + 1).trim(); }
  }
  return n === 1 && /^[A-Za-z0-9_-]{43}$/.test(v) ? v : null;
}
// Navegador y red /64 se guardan solo como huella corta (la gracia de la rotacion vale para el mismo navegador y la misma red).
const huella = async (t) => (await sha("r27huella:" + t)).slice(0, 16);
const huellas = async (req) => [await huella(req.headers.get("user-agent") || ""), await huella(redIP(req.headers.get("cf-connecting-ip") || "sin-ip"))];

// Crea una sesion y devuelve el token en claro (para la cookie). Sin `u` = pendiente (30 min, no cuenta para el tope de 10).
// Con `u` completa: si ya hay 10 de ese gh, se borra la mas vieja, en el mismo lote que el alta.
export async function crearSesion(env, { gh, u = null, ua = null, red = null }, ahora = Date.now(), antes = []) {
  const token = aleatorio(), th = await sha(token);
  const vence = u ? ahora + SES_INACTIVIDAD : ahora + SES_PENDIENTE;
  const lote = [...antes];
  if (u) lote.push(env.DB.prepare("DELETE FROM sesiones WHERE gh = ? AND u IS NOT NULL AND rota IS NULL AND th IN (SELECT th FROM sesiones WHERE gh = ? AND u IS NOT NULL AND rota IS NULL ORDER BY creada DESC LIMIT -1 OFFSET ?)").bind(gh, gh, SES_MAX - 1));
  lote.push(env.DB.prepare("INSERT INTO sesiones (th, gh, u, creada, ultimo, vence, emitida, rota, ua, red) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)")
    .bind(th, gh, u || null, ahora, ahora, vence, ahora, ua === null ? null : await huella(ua), red === null ? null : await huella(red)));
  await env.DB.batch(lote);
  return token;
}

// Busca la sesion de la cookie. Devuelve {u, gh} (completa), {u:null, gh, pendiente:true} o null. Una lectura de D1 por pedido;
// escribe solo para deslizar el vencimiento (a lo sumo una vez por dia) o rotar el token (cada 30 dias). Si hay cookie nueva, la deja en ctx.cookies.
async function sesionDe(req, env, ctx, efectos = true) {
  if (String(env.LOGIN_GITHUB || "").trim().toLowerCase() === "no") return null;
  const token = leerCookie(req, COOKIE_S);
  if (!token) return null;
  try {
    const ahora = Date.now(), th = await sha(token);
    const f = await env.DB.prepare("SELECT gh, u, creada, ultimo, vence, emitida, rota, ua, red FROM sesiones WHERE th = ?").bind(th).first();
    if (!f || !permitidosGh(env).has(String(f.gh))) return null;
    if (f.vence <= ahora || f.creada + SES_ABSOLUTA <= ahora) return null;
    const [ua, red] = await huellas(req);
    if (f.rota != null) {
      // Token ya rotado: sirve unos minutos para otra pestaña del mismo navegador. Fuera de eso se asume robo: caen todas las sesiones de ese gh.
      if (ahora - f.rota <= GRACIA && f.ua === ua && f.red === red) return { u: f.u, gh: f.gh };
      await env.DB.prepare("DELETE FROM sesiones WHERE gh = ?").bind(f.gh).run();
      return null;
    }
    if (!f.u) return { u: null, gh: f.gh, pendiente: true };
    const vence = Math.min(ahora + SES_INACTIVIDAD, f.creada + SES_ABSOLUTA);
    if (!efectos) return { u: f.u, gh: f.gh }; // escritura que no paso el CSRF: se rechaza mas arriba, sin rotar ni deslizar
    if (ahora - f.emitida > ROTAR_CADA) {
      const nuevo = aleatorio();
      // El alta del token nuevo depende de que el UPDATE haya cambiado una fila (changes() = 1): si otro pedido rotó primero, este no emite nada.
      const [marca] = await env.DB.batch([
        env.DB.prepare("UPDATE sesiones SET rota = ?, ua = ?, red = ? WHERE th = ? AND rota IS NULL").bind(ahora, ua, red, th),
        env.DB.prepare("INSERT INTO sesiones (th, gh, u, creada, ultimo, vence, emitida, rota, ua, red) SELECT ?, gh, u, creada, ?, ?, ?, NULL, ?, ? FROM sesiones WHERE th = ? AND rota = ? AND changes() = 1")
          .bind(await sha(nuevo), ahora, vence, ahora, ua, red, th, ahora),
      ]);
      if (marca.meta.changes === 1) ctx.cookies.push(cookieSesion(nuevo));
    } else if (ahora - f.ultimo > MS_DIA) {
      await env.DB.prepare("UPDATE sesiones SET ultimo = ?, vence = ? WHERE th = ?").bind(ahora, vence, th).run();
    }
    return { u: f.u, gh: f.gh };
  } catch { return null; }
}

// Quien pide: el codigo de siempre (header Clave valido, gana) o, si no, la cookie de sesion. Devuelve {u, via, ...} o null.
async function autenticar(req, env, ctx, efectos = true) {
  const c = (req.headers.get("authorization") || "").replace(/^Clave\s+/i, "");
  if (claveValida(c)) return { u: await hashClave(c), via: "clave" };
  const s = await sesionDe(req, env, ctx, efectos);
  return s ? { ...s, via: "cookie" } : null;
}
export async function usuario(req, env, ctx = { cookies: [] }) { const a = await autenticar(req, env, ctx); return a ? a.u : null; }

// Contra CSRF: una escritura con cookie tiene que traer x-r27 (un formulario ajeno no puede mandarla), y si trae Origin o
// Sec-Fetch-Site tienen que ser los propios. Con el header Clave no hace falta: el navegador no lo manda solo.
const csrfOk = (req, url) => {
  if (req.headers.get("x-r27") !== "1") return false;
  const o = req.headers.get("origin"), s = req.headers.get("sec-fetch-site");
  return (o === null || o === url.origin) && (s === null || s === "same-origin");
};
// IA_USUARIOS: lista de ids (hash de cada codigo, los muestra /api/estado) separados por coma. Sin lista, nadie usa la IA.
export const permitidos = (env) => new Set(String(env.IA_USUARIOS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
const hayIA = (env) => !!(env.DEEPSEEK_API_KEY || env.ANTHROPIC_API_KEY || env.AI);
// Modelo abierto (Apache 2.0) de Cloudflare Workers AI: lee imagenes y no pide aceptar licencias. Se cambia con IA_MODELO_AI.
const MODELO_AI = "@cf/mistralai/mistral-small-3.1-24b-instruct";
// Cuenta el pedido de hoy y devuelve cuantos van (el contador es atomico en D1).
async function usoHoy(env, u) {
  const dia = new Date().toISOString().slice(0, 10);
  const r = await env.DB.prepare("INSERT INTO ia_uso (u, dia, n) VALUES (?, ?, 1) ON CONFLICT(u, dia) DO UPDATE SET n = n + 1 RETURNING n").bind(u, dia).first();
  return r ? r.n : 1;
}
const resp = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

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
const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");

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
  if (url.pathname === "/api/estado") {
    // Con codigo queda exactamente como siempre; con cookie suma de donde viene.
    if (u) return resp({ ia: hayIA(env) && permitidos(env).has(u), id: u, ...(a.via === "cookie" ? { via: "cookie", sesion: true } : {}) });
    return resp(a && a.pendiente ? { ia: false, sesion: true, pendiente: true } : { ia: false });
  }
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

// ---------- Ingreso con GitHub (F2): login, callback y vinculacion unica. Inerte sin GITHUB_CLIENT_ID/SECRET o con LOGIN_GITHUB=no. ----------
const HOST_CANON = "ruta-2027.mescudero.workers.dev";
const REDIRECT_URI = "https://" + HOST_CANON + "/auth/github/callback";
const COOKIE_O = "__Host-r27_o", ESTADO_VIDA = 10 * 60e3, ESTADOS_MAX = 500;
const AUTH_TOPE = 30, VINCULAR_TOPE = 10, ESPERA_GH = 10000;
// Los secretos se recortan: un espacio o salto de linea pegado al cargarlos en Cloudflare haria que GitHub rechace el ingreso.
const cid = (env) => String(env.GITHUB_CLIENT_ID || "").trim(), csec = (env) => String(env.GITHUB_CLIENT_SECRET || "").trim();
const githubConfigurado = (env) => !!(cid(env) && csec(env)) && String(env.LOGIN_GITHUB || "").trim().toLowerCase() !== "no";
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const redDe = (req) => redIP(req.headers.get("cf-connecting-ip") || "sin-ip");
const cookieNonceBorrar = () => `${COOKIE_O}=; ${ATRIBUTOS}; Max-Age=0`;
// Una falla del callback es siempre una redireccion a un codigo fijo: nunca se refleja texto de GitHub ni del pedido.
const falla = (cab, codigo) => { const h = new Headers({ ...cab, location: "/?login=" + codigo }); h.append("set-cookie", cookieNonceBorrar()); return new Response(null, { status: 302, headers: h }); };

async function githubLogin(req, env, url, r) {
  if (!githubConfigurado(env)) return r({ code: "login_no_configurado" }, 503);
  const sf = req.headers.get("sec-fetch-site");
  if (sf !== null && sf !== "same-origin" && sf !== "none") return r({ code: "origen_no_permitido" }, 403);
  if (url.host !== HOST_CANON) return new Response(null, { status: 302, headers: { location: "https://" + HOST_CANON + "/auth/github/login", "cache-control": "no-store", "referrer-policy": "no-referrer" } });
  if ((await usoHoy(env, "auth:" + (await sha("ruta2027-auth:" + redDe(req))))) > tope(env.AUTH_TOPE_DIA, AUTH_TOPE)) return r({ code: "tope_diario" }, 429);
  const ahora = Date.now();
  await env.DB.prepare("DELETE FROM oauth_estados WHERE vence < ?").bind(ahora).run();
  const vivos = await env.DB.prepare("SELECT COUNT(*) AS n FROM oauth_estados").first();
  if (vivos && vivos.n >= ESTADOS_MAX) return r({ code: "tope_global" }, 429);
  const state = aleatorio(), verifier = aleatorio(), nonce = aleatorio();
  await env.DB.prepare("INSERT INTO oauth_estados (sh, verif, nh, vence) VALUES (?, ?, ?, ?)").bind(await sha(state), verifier, await sha(nonce), ahora + ESTADO_VIDA).run();
  const reto = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const q = new URLSearchParams({ client_id: cid(env), redirect_uri: REDIRECT_URI, state, code_challenge: reto, code_challenge_method: "S256", allow_signup: "false" });
  const h = new Headers({ location: "https://github.com/login/oauth/authorize?" + q, "cache-control": "no-store", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff" });
  h.append("set-cookie", `${COOKIE_O}=${nonce}; ${ATRIBUTOS}; Max-Age=600`);
  return new Response(null, { status: 302, headers: h });
}

async function githubCallback(req, env, url, cab) {
  if (!githubConfigurado(env)) return falla(cab, "config");
  const p = url.searchParams;
  if (p.has("error")) return falla(cab, "cancelado");
  const state = p.get("state") || "", code = p.get("code") || "";
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(state) || !/^[A-Za-z0-9_.-]{1,256}$/.test(code)) return falla(cab, "estado_invalido");
  // Consumo unico: despues de esta linea ese state no sirve nunca mas (ni siquiera si lo que sigue falla).
  const fila = await env.DB.prepare("DELETE FROM oauth_estados WHERE sh = ? AND vence > ? RETURNING verif, nh").bind(await sha(state), Date.now()).first();
  if (!fila) return falla(cab, "estado_invalido");
  const nonce = leerCookie(req, COOKIE_O);
  if (!nonce || (await sha(nonce)) !== fila.nh) return falla(cab, "estado_invalido");
  let token;
  try {
    const t = await fetch("https://github.com/login/oauth/access_token", { method: "POST", signal: AbortSignal.timeout(ESPERA_GH),
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ client_id: cid(env), client_secret: csec(env), code, redirect_uri: REDIRECT_URI, code_verifier: fila.verif }) });
    if (t.status >= 500) return falla(cab, "github_caido");
    const j = await t.json().catch(() => null);
    token = j && !j.error && typeof j.access_token === "string" && j.access_token ? j.access_token : null;
  } catch { return falla(cab, "github_caido"); }
  if (!token) return falla(cab, "estado_invalido");
  let id = null, caido = false;
  try {
    const u = await fetch("https://api.github.com/user", { signal: AbortSignal.timeout(ESPERA_GH), headers: { authorization: "Bearer " + token, accept: "application/vnd.github+json", "user-agent": "ruta-2027" } });
    if (u.status >= 500) caido = true;
    else { const j = u.ok ? await u.json().catch(() => null) : null; id = j && typeof j.id === "number" && Number.isSafeInteger(j.id) && j.id > 0 ? j.id : null; }
  } catch { caido = true; }
  // El token de GitHub no se guarda: se revoca ya (si no se puede, vence solo; no frena el ingreso).
  try { await fetch("https://api.github.com/applications/" + encodeURIComponent(cid(env)) + "/token", { method: "DELETE", signal: AbortSignal.timeout(ESPERA_GH),
    headers: { authorization: "Basic " + btoa(cid(env) + ":" + csec(env)), accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "ruta-2027" }, body: JSON.stringify({ access_token: token }) }); } catch {}
  token = null;
  if (caido) return falla(cab, "github_caido");
  if (id === null) return falla(cab, "estado_invalido");
  if (!permitidosGh(env).has(String(id))) return falla(cab, "no_permitido");
  const v = await env.DB.prepare("SELECT u FROM vinculos WHERE gh = ?").bind(id).first();
  const nuevo = await crearSesion(env, { gh: id, u: v ? v.u : null, ua: req.headers.get("user-agent") || "", red: redDe(req) });
  const h = new Headers({ ...cab, location: v ? "/" : "/?login=vincular" });
  h.append("set-cookie", cookieSesion(nuevo));
  h.append("set-cookie", cookieNonceBorrar());
  return new Response(null, { status: 302, headers: h });
}

// Vincular una sola vez: cuenta de GitHub -> codigo. No pasa por autenticar(): lee la cookie pendiente (para el gh) y el header
// Clave (para el codigo, nunca un `u` ya calculado). La base garantiza la unicidad (gh PRIMARY KEY, u UNIQUE) dentro de un solo lote.
async function vincular(req, env, url, ctx, r) {
  if (!githubConfigurado(env)) return r({ code: "login_no_configurado" }, 503);
  const o = req.headers.get("origin");
  if (req.headers.get("x-r27") !== "1" || req.headers.get("sec-fetch-site") !== "same-origin" || (o !== null && o !== url.origin)) return r({ code: "csrf" }, 403);
  if ((await usoHoy(env, "vinc:" + (await sha("ruta2027-vinc:" + redDe(req))))) > tope(env.VINCULAR_TOPE_DIA, VINCULAR_TOPE)) return r({ code: "tope_diario" }, 429);
  const s = await sesionDe(req, env, ctx, false);
  if (!s) return r({ code: "sin_sesion" }, 401);
  if (!s.pendiente) return r({ code: "ya_vinculada" }, 409);
  const c = (req.headers.get("authorization") || "").replace(/^Clave\s+/i, "");
  if (!claveValida(c)) return r({ code: "codigo_invalido" }, 400);
  const u = await hashClave(c), ahora = Date.now(), vieja = leerCookie(req, COOKIE_S);
  let nuevo;
  try {
    nuevo = await crearSesion(env, { gh: s.gh, u, ua: req.headers.get("user-agent") || "", red: redDe(req) }, ahora, [
      env.DB.prepare("INSERT INTO vinculos (gh, u, creado) VALUES (?, ?, ?)").bind(s.gh, u, ahora),
      env.DB.prepare("DELETE FROM sesiones WHERE th = ?").bind(await sha(vieja)),
    ]);
  } catch (e) {
    if (!/UNIQUE|constraint/i.test(String(e && e.message))) return r({ code: "error" }, 503); // un fallo de D1 no es "codigo ya vinculado"
    const g = await env.DB.prepare("SELECT 1 AS x FROM vinculos WHERE gh = ?").bind(s.gh).first();
    return r({ code: g ? "ya_vinculado" : "codigo_ya_vinculado" }, 409);
  }
  return r({ ok: true }, 200, { "set-cookie": cookieSesion(nuevo) });
}

// ---------- /auth/*: sesion por cookie. sesion, salir y salir-todas, y el ingreso con GitHub (F2). ----------
const RUTAS_AUTH = { "/auth/sesion": "GET", "/auth/salir": "POST", "/auth/salir-todas": "POST", "/auth/github/login": "GET", "/auth/github/callback": "GET", "/auth/vincular": "POST" };
async function auth(req, env, url, ctx) {
  const cab = { "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" };
  const r = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", ...cab, ...extra } });
  const metodo = RUTAS_AUTH[url.pathname];
  if (!metodo) return r({ code: "no_encontrado" }, 404);
  if (req.method !== metodo) return r({ code: "metodo_no_permitido" }, 405, { allow: metodo });
  if (url.pathname === "/auth/sesion") {
    const s = await sesionDe(req, env, ctx);
    return r({ sesion: !!s, vinculada: !!(s && s.u) });
  }
  if (url.pathname === "/auth/github/login") return githubLogin(req, env, url, r);
  if (url.pathname === "/auth/github/callback") return githubCallback(req, env, url, cab);
  if (url.pathname === "/auth/vincular") return vincular(req, env, url, ctx, r);
  // salir y salir-todas: son POST con cookie, asi que piden lo mismo que cualquier escritura.
  if (!csrfOk(req, url)) return r({ code: "csrf" }, 403);
  if (url.pathname === "/auth/salir") {
    const token = leerCookie(req, COOKIE_S);
    // Borra esa sesion y, si el token ya estaba rotado, tambien su sucesor: el que se emitio en el mismo instante en que este rotó (emitida = rota).
    if (token) { const th = await sha(token); await env.DB.prepare("DELETE FROM sesiones WHERE th = ? OR (gh = (SELECT gh FROM sesiones WHERE th = ?) AND creada = (SELECT creada FROM sesiones WHERE th = ?) AND emitida = (SELECT rota FROM sesiones WHERE th = ?))").bind(th, th, th, th).run(); }
    return r({ ok: true }, 200, { "set-cookie": cookieBorrar() });
  }
  const s = await sesionDe(req, env, ctx);
  if (!s) return r({ code: "sin_sesion" }, 401, { "set-cookie": cookieBorrar() });
  ctx.cookies.length = 0; // si justo se rotó, esa cookie nueva ya no sirve: se cierran todas
  await env.DB.prepare("DELETE FROM sesiones WHERE gh = ?").bind(s.gh).run();
  return r({ ok: true }, 200, { "set-cookie": cookieBorrar() });
}

// /ir?u=<enlace>: redirige a la búsqueda ya armada sin pasar el origen (Referrer-Policy: no-referrer).
// Solo https, sin usuario ni puerto, y solo estos sitios. No guarda nada ni usa la sesión.
const IR_HOSTS = new Set(["www.booking.com", "www.airbnb.com.ar", "www.airbnb.com", "www.google.com"]);
function ir(req, url) {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("metodo no permitido", { status: 405 });
  const mal = () => new Response("enlace no permitido", { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } });
  const u = url.searchParams.get("u") || "";
  if (u.length > 2000) return mal();
  let d;
  try { d = new URL(u); } catch { return mal(); }
  if (d.protocol !== "https:" || d.username || d.password || d.port || !IR_HOSTS.has(d.hostname)) return mal();
  if (d.hostname === "www.google.com" && !(d.pathname === "/maps" || d.pathname.startsWith("/maps/"))) return mal();
  return new Response(null, { status: 302, headers: { location: d.href, "referrer-policy": "no-referrer", "cache-control": "no-store" } });
}

const CABECERAS = {
  "content-type": "text/html; charset=utf-8",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cache-control": "no-cache",
};

// CSP completa. Los scripts inline de la pagina (son propios, no hay handlers en atributos) se permiten por hash,
// calculado sobre el HTML que se sirve: asi un script inyectado no corre, y no hay que tocar nada al editar la app.
// Estilos inline si (la app usa style=""). Ningun otro sitio puede meter la app en un iframe; si el mismo sitio
// (/movil/) y localhost (vista previa de Expo).
export async function cspPara(html) {
  const hashes = [];
  for (const m of String(html).matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (!m[1].trim()) continue;
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(m[1]));
    hashes.push("'sha256-" + btoa(String.fromCharCode(...new Uint8Array(d))) + "'");
  }
  return [
    "default-src 'self'",
    // 'wasm-unsafe-eval' solo permite compilar WebAssembly (el motor del OCR); el eval de JavaScript sigue prohibido.
    ["script-src 'self' 'wasm-unsafe-eval'", ...new Set(hashes)].join(" "),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://router.project-osrm.org https://nominatim.openstreetmap.org",
    "frame-src https://maps.google.com https://www.google.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'self' http://localhost:* http://127.0.0.1:*",
  ].join("; ");
}

// Rutas de estaticos que la CI puede publicar y que el fetch sirve por separado.
// Solo estos nombres (y los iconos/fuentes dentro de sus carpetas), para no abrir el KV a claves arbitrarias.
export function estaticoValido(ruta) {
  if (ruta === "sw.js" || ruta === "manifest.webmanifest") return true;
  return /^icons\/[\w-]+\.png$/.test(ruta) || /^fonts\/[\w-]+\.woff2$/.test(ruta) || OCR_ARCHIVOS.has(ruta);
}
// OCR del celular (Tesseract, codigo abierto): lista cerrada de archivos que la CI sube desde tools/preparar_ocr.js (hay un test que las compara).
const OCR_ARCHIVOS = new Set(["ocr/tesseract.min.js", "ocr/worker.min.js", "ocr/tesseract-core-lstm.wasm.js", "ocr/tesseract-core-simd-lstm.wasm.js",
  "ocr/tesseract-core-relaxedsimd-lstm.wasm.js", "ocr/lang/spa.traineddata.gz", "ocr/LICENCIAS.txt"]);

function estaticoCabeceras(ruta) {
  const tipo = ruta.endsWith(".js") ? "application/javascript; charset=utf-8"
    : ruta.endsWith(".webmanifest") ? "application/manifest+json"
    : ruta.endsWith(".png") ? "image/png"
    : ruta.endsWith(".woff2") ? "font/woff2"
    : ruta.endsWith(".txt") ? "text/plain; charset=utf-8"
    : "application/octet-stream"; // el idioma .gz va SIN content-encoding: la libreria lo descomprime sola
  // Los iconos y fuentes son inmutables (nombre con hash/version); el SW y el manifest se revalidan siempre.
  const cache = /\.(png|woff2)$/.test(ruta) ? "public, max-age=31536000, immutable" : ruta.startsWith("ocr/") ? "public, max-age=604800" : "no-cache";
  return { "content-type": tipo, "x-content-type-options": "nosniff", "cache-control": cache };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname.startsWith("/_publicar")) {
      const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      let ok = false;
      if (/^[\w-]+\.[\w-]+\.[\w-]+$/.test(jwt)) {
        try { ok = await verificar(jwt, await (await fetch(ISS + "/.well-known/jwks")).json()); } catch { ok = false; }
      }
      if (!ok) return new Response("no autorizado", { status: 401 });
      const ruta = url.pathname.slice("/_publicar".length).replace(/^\/+/, "");
      // Sin ruta: el index.html como hasta ahora, con su validacion.
      if (ruta === "") {
        const html = await req.text();
        if (html.length > MAX || !/^<!DOCTYPE html>/i.test(html) || /<script[^>]*\ssrc\s*=/i.test(html)) return new Response("contenido invalido", { status: 400 });
        await env.SITIO.put("index.html", html);
        return new Response("publicado " + html.length);
      }
      // Con ruta: un estatico, subido a su clave KV como bytes.
      if (!estaticoValido(ruta)) return new Response("ruta no permitida", { status: 400 });
      const datos = await req.arrayBuffer();
      if (datos.byteLength > MAX) return new Response("contenido invalido", { status: 400 });
      await env.SITIO.put(ruta, datos);
      return new Response("publicado " + datos.byteLength);
    }
    // Huella del codigo desplegado: la CI la compara con sha256 de worker/worker.js y falla si el Worker en vivo esta viejo.
    if (url.pathname === "/version") return resp({ sha: env.WORKER_SHA || null });
    if (url.pathname === "/ir") return ir(req, url);
    // Si el pedido rotó la cookie, la nueva viaja en la respuesta aunque algo después falle (la fila vieja ya quedó rotada).
    const conCookies = (r, ctx) => { for (const c of ctx.cookies) r.headers.append("set-cookie", c); return r; };
    if (url.pathname.startsWith("/api/")) { const ctx = { cookies: [] }; return conCookies(await api(req, env, url, ctx).catch(() => resp({ code: "error" }, 500)), ctx); }
    if (url.pathname.startsWith("/auth/")) { const ctx = { cookies: [] }; return conCookies(await auth(req, env, url, ctx).catch(() => resp({ code: "error" }, 500)), ctx); }
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("metodo no permitido", { status: 405 });
    // Estaticos servidos por su ruta; el resto cae en index.html (SPA).
    const estatico = url.pathname.slice(1);
    if (estaticoValido(estatico)) {
      const datos = await env.SITIO.get(estatico, "arrayBuffer");
      if (!datos) return new Response("no encontrado", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
      return new Response(req.method === "HEAD" ? null : datos, { headers: estaticoCabeceras(estatico) });
    }
    const html = await env.SITIO.get("index.html");
    if (!html) return new Response("Ruta 2027 se está publicando. Probá en un minuto.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
    return new Response(req.method === "HEAD" ? null : html, { headers: { ...CABECERAS, "content-security-policy": await cspPara(html) } });
  },
  async scheduled(_ev, env, ctx) { ctx.waitUntil(correrChequeos(env)); },
};
