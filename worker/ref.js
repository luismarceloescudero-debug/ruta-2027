// Datos de referencia (dolar, monedas, IPC): lectura desde el cron, guardado en KV y GET /api/ref.
import { resp } from "./comun.js";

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

export async function apiRef(req, env) {
  if (req.method !== "GET") return resp({ code: "metodo_no_permitido" }, 405);
  let ref = null;
  try { ref = JSON.parse((await env.SITIO.get(REF_KEY)) || "null"); } catch {}
  const { usd = null, clp = null, brl = null, uyu = null, fecha = null, ipc = [], ipcHasta = null, fuentes = {}, ts = null } = ref || {};
  return resp({ usd, clp, brl, uyu, fecha, ipc, ipcHasta, fuentes, ts });
}
