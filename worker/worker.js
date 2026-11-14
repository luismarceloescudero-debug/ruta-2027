// Ruta 2027: sirve index.html desde KV y lo actualiza solo cuando lo pide la CI del repo.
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
    typeof cl.exp === "number" && cl.exp > ahora && (cl.nbf || 0) <= ahora + 60;
}

const CABECERAS = {
  "content-type": "text/html; charset=utf-8",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cache-control": "no-cache",
};

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/_publicar") {
      const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const jwks = await (await fetch(ISS + "/.well-known/jwks")).json();
      if (!(await verificar(jwt, jwks))) return new Response("no autorizado", { status: 401 });
      const html = await req.text();
      if (html.length > MAX || !/^<!DOCTYPE html>/i.test(html)) return new Response("contenido invalido", { status: 400 });
      await env.SITIO.put("index.html", html);
      return new Response("publicado " + html.length);
    }
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("metodo no permitido", { status: 405 });
    const html = await env.SITIO.get("index.html");
    if (!html) return new Response("Ruta 2027 se está publicando. Probá en un minuto.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
    return new Response(req.method === "HEAD" ? null : html, { headers: CABECERAS });
  },
};
