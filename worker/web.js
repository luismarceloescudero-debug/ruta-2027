// Busqueda web en tiempo real (Tavily o Firecrawl): normalizacion, filtro por pais, auditoria de cada busqueda y POST /api/web.
import { sha, usoHoy, tope, permitidos, resp, topeResp } from "./comun.js";

// ---------- Búsqueda web en tiempo real + auditoría + chequeos diarios ----------
// Proveedor: TAVILY_API_KEY (plan gratis recurrente) o FIRECRAWL_API_KEY; sin ninguna, Tavily en modo keyless
// (gratis, sin cuenta, con límite compartido: header X-Tavily-Access-Mode). La clave vive solo como secreto del Worker.

const TOPE_WEB = 60; // búsquedas por código y por día (WEB_TOPE_DIA)

export const proveedorWeb = (env) => (env.TAVILY_API_KEY ? "tavily" : env.FIRECRAWL_API_KEY ? "firecrawl" : env.WEB_KEYLESS === "no" ? null : "tavily_keyless");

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

async function registrar(env, u, o) {
  try {
    await env.DB.prepare("INSERT INTO auditoria (id, u, ts, tipo, q, prov, ms, n, estado, urls) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), u, Date.now(), o.tipo, o.q, o.prov, o.ms, o.n, o.estado, JSON.stringify((o.resultados || []).map((r) => ({ t: r.titulo, u: r.url })))).run();
  } catch {}
}

export async function apiWeb(req, env, u) {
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
  if ((await usoHoy(env, u + ":web")) > tope(env.WEB_TOPE_DIA, TOPE_WEB)) return topeResp("web", tope(env.WEB_TOPE_DIA, TOPE_WEB));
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
