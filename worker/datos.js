// Datos del usuario en D1: GET /api/datos, PUT y DELETE /api/datos/:id.
import { resp, decodificar, redIP, sha, usoHoy, tope } from "./comun.js";

const MAX_DOC = 200 * 1024, MAX_DOCS = 5000;
const TOPE_ESCRITURAS = 1000; // guardados por IP y por dia, sume los codigos que sume (ESCRITURAS_TOPE_DIA)

export async function datosListar(env, u) {
  const r = await env.DB.prepare("SELECT data FROM docs WHERE u = ?").bind(u).all();
  const docs = [];
  for (const x of r.results || []) { try { docs.push(JSON.parse(x.data)); } catch {} }
  return resp({ docs });
}

export async function datosGuardar(req, env, u, m) {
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

export async function datosBorrar(env, u, m) {
  const id = decodificar(m[1]);
  if (id === null || !/^[A-Za-z0-9_-]{1,80}$/.test(id)) return resp({ code: "invalido" }, 400);
  await env.DB.prepare("DELETE FROM docs WHERE u = ? AND id = ?").bind(u, id).run();
  return resp({ ok: true });
}
