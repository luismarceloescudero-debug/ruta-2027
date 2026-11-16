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
    typeof cl.exp === "number" && cl.exp > ahora && (cl.nbf || 0) <= ahora + 60;
}

const MODELO = "claude-sonnet-5-5";
const MODELO_DEEPSEEK = "deepseek-chat"; // se cambia sin tocar codigo con el secreto/variable IA_MODELO
const TOPE_DIA = 30; // pedidos de IA por codigo y por dia (se cambia con IA_TOPE_DIA)
const MAX_DOC = 200 * 1024, MAX_DOCS = 5000;

export const claveValida = (c) => /^[A-Z2-7]{26}$/.test(String(c || ""));
async function usuario(req) {
  const c = (req.headers.get("authorization") || "").replace(/^Clave\s+/i, "");
  if (!claveValida(c)) return null;
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ruta2027:" + c));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// IA_USUARIOS: lista de ids (hash de cada codigo, los muestra /api/estado) separados por coma. Sin lista, nadie usa la IA.
export const permitidos = (env) => new Set(String(env.IA_USUARIOS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
const hayIA = (env) => !!(env.DEEPSEEK_API_KEY || env.ANTHROPIC_API_KEY);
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
  for (let j = s.length; j > i; j--) {
    if (s[j - 1] !== "}" && s[j - 1] !== "]") continue;
    try { return JSON.parse(s.slice(i, j)); } catch {}
  }
  return null;
}

async function api(req, env, url) {
  const u = await usuario(req);
  if (url.pathname === "/api/estado") return resp(u ? { ia: hayIA(env) && permitidos(env).has(u), id: u } : { ia: false });
  if (!u) return resp({ code: "sin_clave" }, 401);
  const m = url.pathname.match(/^\/api\/datos(?:\/([^/]{1,80}))?$/);
  if (m && req.method === "GET" && !m[1]) {
    const r = await env.DB.prepare("SELECT data FROM docs WHERE u = ?").bind(u).all();
    return resp({ docs: r.results.map((x) => JSON.parse(x.data)) });
  }
  if (m && m[1] && req.method === "PUT") {
    const id = decodeURIComponent(m[1]), txt = await req.text();
    if (txt.length > MAX_DOC) return resp({ code: "quota_exceeded" }, 413);
    let d; try { d = JSON.parse(txt); } catch { return resp({ code: "invalido" }, 400); }
    if (!d || typeof d !== "object" || d.id !== id) return resp({ code: "invalido" }, 400);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM docs WHERE u = ?").bind(u).first();
    if (n.n >= MAX_DOCS) return resp({ code: "quota_exceeded" }, 413);
    await env.DB.prepare("INSERT INTO docs (u, id, data) VALUES (?, ?, ?) ON CONFLICT(u, id) DO UPDATE SET data = excluded.data").bind(u, id, txt).run();
    return resp({ ok: true });
  }
  if (m && m[1] && req.method === "DELETE") {
    await env.DB.prepare("DELETE FROM docs WHERE u = ? AND id = ?").bind(u, decodeURIComponent(m[1])).run();
    return resp({ ok: true });
  }
  if (url.pathname === "/api/ia" && req.method === "POST") {
    if (!hayIA(env)) return resp({ code: "sin_ia" }, 503);
    if (!permitidos(env).has(u)) return resp({ code: "ia_no_autorizada" }, 403);
    let b; try { b = await req.json(); } catch { return resp({ code: "invalido" }, 400); }
    const imgs = (Array.isArray(b.images) ? b.images : []).slice(0, 5).filter((x) => x && /^image\/(png|jpeg|webp|gif)$/.test(x.type) && typeof x.data === "string");
    const texto = String(b.prompt || "").slice(0, 60000) + "\n\nRespondé solo con JSON válido, sin texto antes ni después.";
    const usaClaude = !!env.ANTHROPIC_API_KEY && (imgs.length > 0 || !env.DEEPSEEK_API_KEY);
    if (imgs.length && !usaClaude) return resp({ code: "sin_imagenes" }, 422);
    if ((await usoHoy(env, u)) > (Number(env.IA_TOPE_DIA) || TOPE_DIA)) return resp({ code: "tope_diario" }, 429);
    let r, leer;
    if (usaClaude) {
      const content = [...imgs.map((x) => ({ type: "image", source: { type: "base64", media_type: x.type, data: x.data } })), { type: "text", text: texto }];
      r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST",
        headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: MODELO, max_tokens: 8000, messages: [{ role: "user", content }] }) });
      leer = (j) => (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
    } else {
      r = await fetch("https://api.deepseek.com/chat/completions", { method: "POST",
        headers: { authorization: "Bearer " + env.DEEPSEEK_API_KEY, "content-type": "application/json" },
        body: JSON.stringify({ model: env.IA_MODELO || MODELO_DEEPSEEK, max_tokens: Math.min(Number(env.IA_MAX_TOKENS) || 8000, 32000), stream: false, messages: [{ role: "user", content: texto }] }) });
      leer = (j) => (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
    }
    if (r.status === 429 || r.status === 529) return resp({ code: "rate_limited" }, 429);
    if (!r.ok) return resp({ code: "ia_error" }, 502);
    let j; try { j = await r.json(); } catch { return resp({ code: "ia_error" }, 502); }
    const crudo = leer(j), out = primerJSON(crudo);
    if (out !== null) return resp({ result: out });
    // Sin JSON: se informa por que (fin "length" = el modelo gasto los tokens antes de responder) sin devolver su texto.
    const fin = (j.choices && j.choices[0] && j.choices[0].finish_reason) || j.stop_reason || null;
    return resp({ code: "invalid_json", fin, largo: crudo.length }, 502);
  }
  return resp({ code: "no_encontrado" }, 404);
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
  if (d.hostname === "www.google.com" && !d.pathname.startsWith("/maps")) return mal();
  return new Response(null, { status: 302, headers: { location: d.href, "referrer-policy": "no-referrer", "cache-control": "no-store" } });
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
    if (url.pathname === "/ir") return ir(req, url);
    if (url.pathname.startsWith("/api/")) return api(req, env, url);
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("metodo no permitido", { status: 405 });
    const html = await env.SITIO.get("index.html");
    if (!html) return new Response("Ruta 2027 se está publicando. Probá en un minuto.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
    return new Response(req.method === "HEAD" ? null : html, { headers: CABECERAS });
  },
};
