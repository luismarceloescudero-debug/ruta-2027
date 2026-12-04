// Utilidades y topes compartidos por todos los temas del Worker (respuesta JSON, contador diario, hash, IP, permisos de IA).

export const MS_DIA = 86400e3;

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
export const decodificar = (s) => { try { return decodeURIComponent(s); } catch { return null; } };

// IA_USUARIOS: lista de ids (hash de cada codigo, los muestra /api/estado) separados por coma. Sin lista, nadie usa la IA.
export const permitidos = (env) => new Set(String(env.IA_USUARIOS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
export const hayIA = (env) => !!(env.DEEPSEEK_API_KEY || env.ANTHROPIC_API_KEY || env.AI);

// Cuenta el pedido de hoy y devuelve cuantos van (el contador es atomico en D1).
export async function usoHoy(env, u) {
  const dia = new Date().toISOString().slice(0, 10);
  const r = await env.DB.prepare("INSERT INTO ia_uso (u, dia, n) VALUES (?, ?, 1) ON CONFLICT(u, dia) DO UPDATE SET n = n + 1 RETURNING n").bind(u, dia).first();
  return r ? r.n : 1;
}
// 429 de tope diario: dice CUAL tope es (ia, web, ruta...), cuantos hay por dia y cuando se renueva (el contador es por dia UTC: medianoche UTC = 21:00 en Argentina).
export const topeResp = (tipo, limite) => {
  const d = new Date();
  return resp({ code: "tope_diario", tope: tipo, limite, renueva: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)).toISOString() }, 429);
};
export const resp = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" } });

export const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
