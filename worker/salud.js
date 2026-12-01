// Salud y auditoria: resumen de busquedas, estado de los chequeos, chequeos diarios del cron, GET /api/salud y /api/auditoria.
import { resp, MS_DIA } from "./comun.js";
import { proveedorWeb, buscarWeb } from "./web.js";
import { actualizarRef } from "./ref.js";
import { ir } from "./sitio.js";
import { SES_ABSOLUTA } from "./sesion.js";

const hostDe = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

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

export async function apiSalud(env, u) {
  const r = await env.DB.prepare("SELECT ts, chequeo, ok, ms, detalle FROM salud ORDER BY ts DESC LIMIT 60").all();
  const s = estadoSalud(r.results || []);
  // Sin clave solo el semaforo: el detalle (conteos y errores internos) es para quien usa la app.
  return resp(u ? s : { ...s, chequeos: s.chequeos.map((c) => ({ chequeo: c.chequeo, ok: c.ok })) });
}

export async function apiAuditoria(env, u) {
  const r = await env.DB.prepare("SELECT ts, tipo, q, prov, ms, n, estado, urls FROM auditoria WHERE u = ? ORDER BY ts DESC LIMIT 200").bind(u).all();
  const filas = (r.results || []).map((x) => { let us = []; try { us = JSON.parse(x.urls || "[]"); } catch {} return { ...x, urls: us }; });
  return resp({ resumen: resumenAuditoria(r.results || []), filas });
}
