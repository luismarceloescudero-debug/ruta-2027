// IA: puente con Claude, Workers AI o DeepSeek (POST /api/ia) y lectura del primer JSON de la respuesta.
import { resp, hayIA, permitidos, usoHoy, tope, topeResp } from "./comun.js";

const MODELO = "claude-sonnet-5-5";
const MODELO_DEEPSEEK = "deepseek-chat"; // se cambia sin tocar codigo con el secreto/variable IA_MODELO
// Con imagenes DeepSeek usa su modelo de vision (https://api-docs.deepseek.com/guides/vision): deepseek-chat no las lee. Se cambia con IA_MODELO_VISION.
const MODELO_DEEPSEEK_VISION = "deepseek-flash";
const TOPE_DIA = 30; // pedidos de IA por codigo y por dia (se cambia con IA_TOPE_DIA)

const ESPERA_IA = 150000; // ms maximos esperando al modelo

// Modelo abierto (Apache 2.0) de Cloudflare Workers AI: lee imagenes y no pide aceptar licencias. Se cambia con IA_MODELO_AI.
const MODELO_AI = "@cf/mistralai/mistral-small-3.1-24b-instruct";

// Toma el primer JSON (objeto o arreglo) de una respuesta de texto del modelo.
export function primerJSON(t) {
  const s = String(t || "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try { return JSON.parse(s); } catch {}
  const i = s.search(/[[{]/);
  if (i < 0) return null;
  // Acotado: solo los ultimos 30 cierres posibles (antes probaba todos: O(n^2) con texto largo).
  let intentos = 0;
  for (let j = s.length; j > i && intentos < 30; j--) {
    if (s[j - 1] !== "}" && s[j - 1] !== "]") continue;
    intentos++;
    try { return JSON.parse(s.slice(i, j)); } catch {}
  }
  return null;
}

// Cupo diario: gasta el que el modelo PROCESO. Se devuelve el pedido rechazado por el tope y el que el proveedor rechazo sin generar
// (429, sin saldo, error 5xx) o una excepcion nuestra. NO se devuelve el timeout ni el JSON roto: ahi el modelo ya gasto tokens que se pagan.
// Sin esto los reintentos de la app gastaban el cupo y el contador llegaba a 44 de 30 (reporte del dueño, punto 4).
const NO_COBRA = ["ia_error", "rate_limited", "ia_sin_saldo", "sin_imagenes"];
const devolverUso = (env, u, dia) => env.DB.prepare("UPDATE ia_uso SET n = MAX(n - 1, 0) WHERE u = ? AND dia = ?").bind(u, dia).run().catch(() => {});

export async function apiIA(req, env, u) {
  const est = { cobrado: false, dia: new Date().toISOString().slice(0, 10) }; // el dia del cobro: si cruza medianoche UTC se devuelve al mismo dia
  let r;
  try { r = await apiIA0(req, env, u, est); }
  catch (e) { if (est.cobrado) await devolverUso(env, u, est.dia); throw e; }
  if (est.cobrado && r.status !== 200) {
    const j = await r.clone().json().catch(() => ({}));
    if (NO_COBRA.includes(j && j.code)) await devolverUso(env, u, est.dia);
  }
  return r;
}

async function apiIA0(req, env, u, est) {
  if (!hayIA(env)) return resp({ code: "sin_ia" }, 503);
  if (!permitidos(env).has(u)) return resp({ code: "ia_no_autorizada" }, 403);
  let b; try { b = await req.json(); } catch { return resp({ code: "invalido" }, 400); }
  // Primero se descartan las invalidas y despues se recorta a 5 (una entrada rota al principio no se come un lugar); se miran como mucho 50.
  const imgs = (Array.isArray(b.images) ? b.images : []).slice(0, 50).filter((x) => x && /^image\/(png|jpeg|webp|gif)$/.test(x.type) && typeof x.data === "string").slice(0, 5);
  const texto = String(b.prompt || "").slice(0, 60000) + "\n\nRespondé solo con JSON válido, sin texto antes ni después.";
  const usaClaude = !!env.ANTHROPIC_API_KEY && (imgs.length > 0 || !env.DEEPSEEK_API_KEY);
  // Orden: Claude (si hay clave) > modelo abierto en Workers AI > DeepSeek.
  const usaAI = !!env.AI && !usaClaude && (imgs.length > 0 || !env.DEEPSEEK_API_KEY);
  const visionDS = imgs.length > 0 && !usaClaude && !usaAI && !!env.DEEPSEEK_API_KEY;
  if (imgs.length && !usaClaude && !usaAI && !visionDS) return resp({ code: "sin_imagenes" }, 422);
  if ((await usoHoy(env, u)) > tope(env.IA_TOPE_DIA, TOPE_DIA)) { await devolverUso(env, u, est.dia); return topeResp("ia", tope(env.IA_TOPE_DIA, TOPE_DIA)); }
  est.cobrado = true;
  let r, leer;
  const signal = AbortSignal.timeout(ESPERA_IA);
  try {
  if (usaClaude) {
    const content = [...imgs.map((x) => ({ type: "image", source: { type: "base64", media_type: x.type, data: x.data } })), { type: "text", text: texto }];
    r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal,
      headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODELO, max_tokens: 8000, messages: [{ role: "user", content }] }) });
    leer = (j) => (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
  } else if (usaAI) {
    const content = imgs.length ? [{ type: "text", text: texto }, ...imgs.map((x) => ({ type: "image_url", image_url: { url: `data:${x.type};base64,${x.data}` } }))] : texto;
    const out = await env.AI.run(env.IA_MODELO_AI || MODELO_AI, { messages: [{ role: "user", content }], max_tokens: Math.min(Number(env.IA_MAX_TOKENS) || 4000, 8000) });
    r = { ok: true, status: 200, json: async () => out };
    leer = (j) => (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || (typeof j.response === "string" ? j.response : "");
  } else {
    r = await fetch("https://api.deepseek.com/chat/completions", { method: "POST", signal,
      headers: { authorization: "Bearer " + env.DEEPSEEK_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({ model: visionDS ? (env.IA_MODELO_VISION || MODELO_DEEPSEEK_VISION) : (env.IA_MODELO || MODELO_DEEPSEEK), max_tokens: Math.min(Number(env.IA_MAX_TOKENS) || 8000, 32000), stream: false,
        messages: [{ role: "user", content: visionDS ? [{ type: "text", text: texto }, ...imgs.map((x) => ({ type: "image_url", image_url: { url: `data:${x.type};base64,${x.data}` } }))] : texto }] }) });
    leer = (j) => (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
  }
  } catch (e) {
    if (e && (e.name === "TimeoutError" || e.name === "AbortError")) return resp({ code: "ia_timeout" }, 504);
    // Workers AI avisa asi cuando se agota el cupo gratis del dia (10.000 neuronas).
    if (usaAI && /allocation|neurons|quota|rate/i.test(String(e && e.message))) return resp({ code: "rate_limited" }, 429);
    return resp({ code: "ia_error" }, 502);
  }
  // DeepSeek sin saldo (402): si hay modelo abierto en Workers AI, la consulta sigue ahi en vez de cortarse.
  if (r.status === 402 && !usaClaude && !usaAI && env.AI) {
    try {
      const content = imgs.length ? [{ type: "text", text: texto }, ...imgs.map((x) => ({ type: "image_url", image_url: { url: `data:${x.type};base64,${x.data}` } }))] : texto;
      const out = await env.AI.run(env.IA_MODELO_AI || MODELO_AI, { messages: [{ role: "user", content }], max_tokens: Math.min(Number(env.IA_MAX_TOKENS) || 4000, 8000) });
      r = { ok: true, status: 200, json: async () => out };
      leer = (j) => (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || (typeof j.response === "string" ? j.response : "");
    } catch (e) { return resp({ code: /allocation|neurons|quota|rate/i.test(String(e && e.message)) ? "rate_limited" : "ia_error" }, /allocation|neurons|quota|rate/i.test(String(e && e.message)) ? 429 : 502); }
  }
  if (r.status === 429 || r.status === 529) return resp({ code: "rate_limited" }, 429);
  // 402 = la cuenta del modelo no tiene saldo: no es un error pasajero (reintentar no sirve) y el dueño tiene que cargar credito.
  if (r.status === 402) return resp({ code: "ia_sin_saldo" }, 402);
  // Si el modelo de vision no esta disponible para esta cuenta, la app lo dice claro en vez de un error generico.
  if (!r.ok && visionDS && [400, 404, 422].includes(r.status)) return resp({ code: "sin_imagenes" }, 422);
  if (!r.ok) return resp({ code: "ia_error" }, 502);
  let j; try { j = await r.json(); } catch (e) { return resp({ code: e && e.name === "TimeoutError" ? "ia_timeout" : "ia_error" }, e && e.name === "TimeoutError" ? 504 : 502); }
  const crudo = leer(j), out = primerJSON(crudo);
  if (out !== null) return resp({ result: out });
  // Sin JSON: se informa por que (fin "length" = el modelo gasto los tokens antes de responder) sin devolver su texto.
  const fin = (j.choices && j.choices[0] && j.choices[0].finish_reason) || j.stop_reason || null;
  return resp({ code: "invalid_json", fin, largo: crudo.length }, 502);
}
