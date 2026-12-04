// Sitio: publicacion con token OIDC de GitHub Actions, /ir, CSP y servido de index.html y estaticos desde KV.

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

// /ir?u=<enlace>: redirige a la búsqueda ya armada sin pasar el origen (Referrer-Policy: no-referrer).
// Solo https, sin usuario ni puerto, y solo estos sitios. No guarda nada ni usa la sesión.
const IR_HOSTS = new Set(["www.booking.com", "www.airbnb.com.ar", "www.airbnb.com", "www.google.com"]);
export function ir(req, url) {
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
// Estilos inline si (la app usa style=""). Ningun otro sitio puede meter la app en un iframe, ni localhost (M9: cualquier
// pagina local podia enmarcarla); solo el mismo sitio. La vista web de Expo (movil/) se prueba contra una copia local.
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
    "frame-ancestors 'self'",
  ].join("; ");
}

// Rutas de estaticos que la CI puede publicar y que el fetch sirve por separado.
// Solo estos nombres (y los iconos/fuentes dentro de sus carpetas), para no abrir el KV a claves arbitrarias.
export function estaticoValido(ruta) {
  if (ruta === "sw.js" || ruta === "manifest.webmanifest") return true;
  return /^icons\/[\w-]+\.png$/.test(ruta) || /^fonts\/[\w-]+\.woff2$/.test(ruta) || OCR_ARCHIVOS.has(ruta) || MAPA_ARCHIVOS.has(ruta);
}
// Mapa (M4a): Leaflet 1.9.4 (BSD-2-Clause) copiado fijo en vendor/leaflet/ y el extracto de estaciones de OpenStreetMap (ODbL) en datos/.
// Lista cerrada (hay un test que la compara con las carpetas del repo). Las teselas del mapa llegan de tile.openstreetmap.org por img-src (https:).
const MAPA_ARCHIVOS = new Set(["vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css", "vendor/leaflet/LICENSE.txt",
  "vendor/leaflet/images/layers.png", "vendor/leaflet/images/layers-2x.png", "vendor/leaflet/images/marker-icon.png",
  "vendor/leaflet/images/marker-icon-2x.png", "vendor/leaflet/images/marker-shadow.png", "datos/estaciones-patagonia.json"]);
// OCR del celular (Tesseract, codigo abierto): lista cerrada de archivos que la CI sube desde tools/preparar_ocr.js (hay un test que las compara).
const OCR_ARCHIVOS = new Set(["ocr/tesseract.min.js", "ocr/worker.min.js", "ocr/tesseract-core-lstm.wasm.js", "ocr/tesseract-core-simd-lstm.wasm.js",
  "ocr/tesseract-core-relaxedsimd-lstm.wasm.js", "ocr/lang/spa.traineddata.gz", "ocr/LICENCIAS.txt"]);

function estaticoCabeceras(ruta) {
  const tipo = ruta.endsWith(".js") ? "application/javascript; charset=utf-8"
    : ruta.endsWith(".webmanifest") ? "application/manifest+json"
    : ruta.endsWith(".png") ? "image/png"
    : ruta.endsWith(".woff2") ? "font/woff2"
    : ruta.endsWith(".txt") ? "text/plain; charset=utf-8"
    : ruta.endsWith(".css") ? "text/css; charset=utf-8"
    : ruta.endsWith(".json") ? "application/json; charset=utf-8"
    : "application/octet-stream"; // el idioma .gz va SIN content-encoding: la libreria lo descomprime sola
  // Los iconos y fuentes son inmutables (nombre con hash/version); el SW y el manifest se revalidan siempre.
  const cache = /\.(png|woff2)$/.test(ruta) ? "public, max-age=31536000, immutable" : ruta.startsWith("ocr/") || ruta.startsWith("vendor/") ? "public, max-age=604800" : ruta.startsWith("datos/") ? "public, max-age=86400" : "no-cache";
  return { "content-type": tipo, "x-content-type-options": "nosniff", "cache-control": cache };
}

export async function publicar(req, env, url) {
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

export async function servir(req, env, url) {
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
}
