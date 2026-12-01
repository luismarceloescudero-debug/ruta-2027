import { MS_DIA, redIP, tope, decodificar, permitidos, hayIA, usoHoy, resp, sha } from "./comun.js";
import { verificar, ir, cspPara, estaticoValido, publicar, servir } from "./sitio.js";
import { claveValida, cookieSesion, cookieBorrar, permitidosGh, crearSesion, autenticar, usuario, csrfOk, auth, apiEstado, SES_ABSOLUTA } from "./sesion.js";
import { proveedorWeb, fueraDeZona, normalizarWeb, buscarWeb, apiWeb } from "./web.js";
import { leerBcra, leerIpc, actualizarRef, apiRef } from "./ref.js";
import { apiRuta } from "./ruteo.js";
import { datosListar, datosGuardar, datosBorrar } from "./datos.js";
import { primerJSON, apiIA } from "./ia.js";
import { resumenAuditoria, estadoSalud, correrChequeos, apiSalud, apiAuditoria } from "./salud.js";
export { redIP, tope, permitidos } from "./comun.js";
export { verificar, cspPara, estaticoValido } from "./sitio.js";
export { claveValida, cookieSesion, cookieBorrar, permitidosGh, crearSesion, usuario } from "./sesion.js";
export { fueraDeZona, normalizarWeb, buscarWeb } from "./web.js";
export { leerBcra, leerIpc, actualizarRef } from "./ref.js";
export { primerJSON } from "./ia.js";
export { resumenAuditoria, estadoSalud, correrChequeos } from "./salud.js";

// Ruta 2027: sirve index.html desde KV y lo actualiza solo cuando lo pide la CI del repo.
// Fuera de Claude, /api guarda los datos en D1 por "codigo de sincronizacion" y hace de puente con un modelo de IA
// (DeepSeek por defecto; Claude solo si hay ANTHROPIC_API_KEY, necesario para leer imagenes).
// Sin secretos: la CI se identifica con el token OIDC de GitHub Actions (firmado por GitHub), y aca se verifica
// la firma, el repo, la rama y el destinatario.











async function api(req, env, url, ctx) {
  // Referencia publica (dolar, monedas, IPC): son datos oficiales sin nada personal; no pide codigo ni cookie.
  if (url.pathname === "/api/ref") return apiRef(req, env);
  const escribe = ["POST", "PUT", "DELETE"].includes(req.method), csrf = !escribe || csrfOk(req, url);
  const a = await autenticar(req, env, ctx, csrf), u = a && a.u;
  if (a && a.via === "cookie" && !csrf) return resp({ code: "csrf" }, 403);
  if (url.pathname === "/api/estado") return apiEstado(env, a, u);
  if (url.pathname === "/api/salud") return apiSalud(env, u);
  if (!u) return resp({ code: a && a.pendiente ? "sin_vinculo" : "sin_clave" }, 401);
  if (url.pathname === "/api/auditoria" && req.method === "GET") return apiAuditoria(env, u);
  // F8: ruta por caminos con OpenRouteService (respaldo de OSRM). Devuelve la misma forma que OSRM para que el cliente la lea igual.
  if (url.pathname === "/api/ruta" && req.method === "POST") return apiRuta(req, env, u);
  if (url.pathname === "/api/web" && req.method === "POST") return apiWeb(req, env, u);
  const m = url.pathname.match(/^\/api\/datos(?:\/([^/]{1,80}))?$/);
  if (m && req.method === "GET" && !m[1]) return datosListar(env, u);
  if (m && m[1] && req.method === "PUT") return datosGuardar(req, env, u, m);
  if (m && m[1] && req.method === "DELETE") return datosBorrar(env, u, m);
  if (url.pathname === "/api/ia" && req.method === "POST") return apiIA(req, env, u);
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
