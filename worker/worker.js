// Ruta 2027: sirve index.html desde KV y lo actualiza solo cuando lo pide la CI del repo.
// Fuera de Claude, /api guarda los datos en D1 por "codigo de sincronizacion" y hace de puente con un modelo de IA
// (DeepSeek por defecto; Claude solo si hay ANTHROPIC_API_KEY, necesario para leer imagenes).
// Sin secretos: la CI se identifica con el token OIDC de GitHub Actions (firmado por GitHub), y aca se verifica
// la firma, el repo, la rama y el destinatario.
// Este archivo solo enruta: cada tema vive en su modulo (comun, sitio, sesion, web, ref, ruteo, datos, ia, salud).
// Re-exporta los nombres de siempre para que los tests y otros usos no cambien.
import { resp, permitidos } from "./comun.js";
import { ir, publicar, servir } from "./sitio.js";
import { autenticar, csrfOk, auth, apiEstado } from "./sesion.js";
import { apiWeb } from "./web.js";
import { apiRef } from "./ref.js";
import { apiRuta } from "./ruteo.js";
import { datosListar, datosGuardar, datosBorrar } from "./datos.js";
import { apiIA } from "./ia.js";
import { correrChequeos, apiSalud, apiAuditoria } from "./salud.js";
export { redIP, tope, permitidos } from "./comun.js";
export { verificar, cspPara, estaticoValido } from "./sitio.js";
export { claveValida, cookieSesion, cookieBorrar, permitidosGh, crearSesion, usuario } from "./sesion.js";
export { fueraDeZona, normalizarWeb, buscarWeb } from "./web.js";
export { leerBcra, leerIpc, actualizarRef } from "./ref.js";
export { primerJSON } from "./ia.js";
export { resumenAuditoria, estadoSalud, correrChequeos } from "./salud.js";

async function api(req, env, url, ctx) {
  // Referencia publica (dolar, monedas, IPC): son datos oficiales sin nada personal; no pide codigo ni cookie.
  if (url.pathname === "/api/ref") return apiRef(req, env);
  const escribe = ["POST", "PUT", "DELETE"].includes(req.method), csrf = !escribe || csrfOk(req, url);
  const a = await autenticar(req, env, ctx, csrf), u = a && a.u;
  if (a && a.via === "cookie" && !csrf) return resp({ code: "csrf" }, 403);
  // Candado (auditoria 2/12): gastar recursos (escribir en D1, rutas de ORS, ver el detalle de salud) solo con un codigo de
  // IA_USUARIOS o con la sesion de GitHub (ya filtrada por GITHUB_PERMITIDOS). Inventar un codigo valido es gratis.
  const habilitado = !!u && (a.via === "cookie" || permitidos(env).has(u));
  if (url.pathname === "/api/estado") return apiEstado(env, a, u);
  if (url.pathname === "/api/salud") return apiSalud(env, habilitado ? u : null);
  if (!u) return resp({ code: a && a.pendiente ? "sin_vinculo" : "sin_clave" }, 401);
  if (url.pathname === "/api/auditoria" && req.method === "GET") return apiAuditoria(env, u);
  // F8: ruta por caminos con OpenRouteService (respaldo de OSRM). Devuelve la misma forma que OSRM para que el cliente la lea igual.
  if (url.pathname === "/api/ruta" && req.method === "POST") return habilitado ? apiRuta(req, env, u) : resp({ code: "no_habilitado" }, 403);
  if (url.pathname === "/api/web" && req.method === "POST") return apiWeb(req, env, u);
  const m = url.pathname.match(/^\/api\/datos(?:\/([^/]{1,80}))?$/);
  if (m && req.method === "GET" && !m[1]) return datosListar(env, u);
  if (m && m[1] && req.method === "PUT") return habilitado ? datosGuardar(req, env, u, m) : resp({ code: "no_habilitado" }, 403);
  if (m && m[1] && req.method === "DELETE") return datosBorrar(env, u, m);
  if (url.pathname === "/api/ia" && req.method === "POST") return apiIA(req, env, u);
  return resp({ code: "no_encontrado" }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname.startsWith("/_publicar")) return publicar(req, env, url);
    // Huella del codigo desplegado: la CI la compara con el sha256 de worker/*.js (tools/huella_worker.py) y falla si el Worker en vivo esta viejo.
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
