// Sesion: codigo de sincronizacion, cookie de sesion en D1, CSRF, ingreso con GitHub (login, callback, vincular) y /auth/*.
import { redIP, tope, sha, usoHoy, MS_DIA, hayIA, permitidos, resp } from "./comun.js";

export const claveValida = (c) => /^[A-Z2-7]{26}$/.test(String(c || ""));
const hashClave = async (c) => {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ruta2027:" + c));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

// ---------- Login con cookie de sesion (docs/specs/login-github-cookie.md, F1: sesiones sin GitHub) ----------
// El `u` de siempre (hash del codigo) sigue siendo la llave de los datos. La cookie solo es otra forma de llegar a el:
// en D1 hay una fila con SHA-256 del token (nunca el token), el id de GitHub y el `u` al que esta vinculada.
const COOKIE_S = "__Host-r27_s";
const COOKIE_MAX = 34560000; // 400 dias en segundos: el maximo que aceptan los navegadores

const SES_INACTIVIDAD = 90 * MS_DIA, SES_ABSOLUTA = 400 * MS_DIA, SES_PENDIENTE = 30 * 60e3;
const ROTAR_CADA = 30 * MS_DIA, GRACIA = 2 * 60e3, SES_MAX = 10;
const ATRIBUTOS = "Path=/; Secure; HttpOnly; SameSite=Lax";
export const cookieSesion = (token) => `${COOKIE_S}=${token}; ${ATRIBUTOS}; Max-Age=${COOKIE_MAX}`;
export const cookieBorrar = () => `${COOKIE_S}=; ${ATRIBUTOS}; Max-Age=0`;
// GITHUB_PERMITIDOS: ids numericos de GitHub separados por coma. Sin lista, nadie. Un id con ceros a la izquierda o con letras se ignora.
export const permitidosGh = (env) => new Set(String(env.GITHUB_PERMITIDOS || "").split(",").map((x) => x.trim()).filter((x) => /^[1-9]\d{0,11}$/.test(x)));
const aleatorio = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
// Una sola cookie con ese nombre y la forma exacta de un token (43 caracteres, como los que emitimos); si no, se ignora sin tocar D1.
function leerCookie(req, nombre) {
  let v = null, n = 0;
  for (const par of (req.headers.get("cookie") || "").split(";")) {
    const i = par.indexOf("=");
    if (i > 0 && par.slice(0, i).trim() === nombre) { n++; v = par.slice(i + 1).trim(); }
  }
  return n === 1 && /^[A-Za-z0-9_-]{43}$/.test(v) ? v : null;
}
// Navegador y red /64 se guardan solo como huella corta (la gracia de la rotacion vale para el mismo navegador y la misma red).
const huella = async (t) => (await sha("r27huella:" + t)).slice(0, 16);
const huellas = async (req) => [await huella(req.headers.get("user-agent") || ""), await huella(redIP(req.headers.get("cf-connecting-ip") || "sin-ip"))];

// Crea una sesion y devuelve el token en claro (para la cookie). Sin `u` = pendiente (30 min, no cuenta para el tope de 10).
// Con `u` completa: si ya hay 10 de ese gh, se borra la mas vieja, en el mismo lote que el alta.
export async function crearSesion(env, { gh, u = null, ua = null, red = null }, ahora = Date.now(), antes = []) {
  const token = aleatorio(), th = await sha(token);
  const vence = u ? ahora + SES_INACTIVIDAD : ahora + SES_PENDIENTE;
  const lote = [...antes];
  if (u) lote.push(env.DB.prepare("DELETE FROM sesiones WHERE gh = ? AND u IS NOT NULL AND rota IS NULL AND th IN (SELECT th FROM sesiones WHERE gh = ? AND u IS NOT NULL AND rota IS NULL ORDER BY creada DESC LIMIT -1 OFFSET ?)").bind(gh, gh, SES_MAX - 1));
  lote.push(env.DB.prepare("INSERT INTO sesiones (th, gh, u, creada, ultimo, vence, emitida, rota, ua, red) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)")
    .bind(th, gh, u || null, ahora, ahora, vence, ahora, ua === null ? null : await huella(ua), red === null ? null : await huella(red)));
  await env.DB.batch(lote);
  return token;
}

// Busca la sesion de la cookie. Devuelve {u, gh} (completa), {u:null, gh, pendiente:true} o null. Una lectura de D1 por pedido;
// escribe solo para deslizar el vencimiento (a lo sumo una vez por dia) o rotar el token (cada 30 dias). Si hay cookie nueva, la deja en ctx.cookies.
async function sesionDe(req, env, ctx, efectos = true) {
  if (String(env.LOGIN_GITHUB || "").trim().toLowerCase() === "no") return null;
  const token = leerCookie(req, COOKIE_S);
  if (!token) return null;
  try {
    const ahora = Date.now(), th = await sha(token);
    const f = await env.DB.prepare("SELECT gh, u, creada, ultimo, vence, emitida, rota, ua, red FROM sesiones WHERE th = ?").bind(th).first();
    if (!f || !permitidosGh(env).has(String(f.gh))) return null;
    if (f.vence <= ahora || f.creada + SES_ABSOLUTA <= ahora) return null;
    const [ua, red] = await huellas(req);
    if (f.rota != null) {
      // Token ya rotado: sirve unos minutos para otra pestaña del mismo navegador. Fuera de eso se asume robo: caen todas las sesiones de ese gh.
      if (ahora - f.rota <= GRACIA && f.ua === ua && f.red === red) return { u: f.u, gh: f.gh };
      await env.DB.prepare("DELETE FROM sesiones WHERE gh = ?").bind(f.gh).run();
      return null;
    }
    if (!f.u) return { u: null, gh: f.gh, pendiente: true };
    const vence = Math.min(ahora + SES_INACTIVIDAD, f.creada + SES_ABSOLUTA);
    if (!efectos) return { u: f.u, gh: f.gh }; // escritura que no paso el CSRF: se rechaza mas arriba, sin rotar ni deslizar
    if (ahora - f.emitida > ROTAR_CADA) {
      const nuevo = aleatorio();
      // El alta del token nuevo depende de que el UPDATE haya cambiado una fila (changes() = 1): si otro pedido rotó primero, este no emite nada.
      const [marca] = await env.DB.batch([
        env.DB.prepare("UPDATE sesiones SET rota = ?, ua = ?, red = ? WHERE th = ? AND rota IS NULL").bind(ahora, ua, red, th),
        env.DB.prepare("INSERT INTO sesiones (th, gh, u, creada, ultimo, vence, emitida, rota, ua, red) SELECT ?, gh, u, creada, ?, ?, ?, NULL, ?, ? FROM sesiones WHERE th = ? AND rota = ? AND changes() = 1")
          .bind(await sha(nuevo), ahora, vence, ahora, ua, red, th, ahora),
      ]);
      if (marca.meta.changes === 1) ctx.cookies.push(cookieSesion(nuevo));
    } else if (ahora - f.ultimo > MS_DIA) {
      await env.DB.prepare("UPDATE sesiones SET ultimo = ?, vence = ? WHERE th = ?").bind(ahora, vence, th).run();
    }
    return { u: f.u, gh: f.gh };
  } catch { return null; }
}

// Quien pide: el codigo de siempre (header Clave valido, gana) o, si no, la cookie de sesion. Devuelve {u, via, ...} o null.
export async function autenticar(req, env, ctx, efectos = true) {
  const c = (req.headers.get("authorization") || "").replace(/^Clave\s+/i, "");
  if (claveValida(c)) return { u: await hashClave(c), via: "clave" };
  const s = await sesionDe(req, env, ctx, efectos);
  return s ? { ...s, via: "cookie" } : null;
}
export async function usuario(req, env, ctx = { cookies: [] }) { const a = await autenticar(req, env, ctx); return a ? a.u : null; }

// Contra CSRF: una escritura con cookie tiene que traer x-r27 (un formulario ajeno no puede mandarla), y si trae Origin o
// Sec-Fetch-Site tienen que ser los propios. Con el header Clave no hace falta: el navegador no lo manda solo.
export const csrfOk = (req, url) => {
  if (req.headers.get("x-r27") !== "1") return false;
  const o = req.headers.get("origin"), s = req.headers.get("sec-fetch-site");
  return (o === null || o === url.origin) && (s === null || s === "same-origin");
};

// ---------- Ingreso con GitHub (F2): login, callback y vinculacion unica. Inerte sin GITHUB_CLIENT_ID/SECRET o con LOGIN_GITHUB=no. ----------
const HOST_CANON = "ruta-2027.mescudero.workers.dev";
const REDIRECT_URI = "https://" + HOST_CANON + "/auth/github/callback";
const COOKIE_O = "__Host-r27_o", ESTADO_VIDA = 10 * 60e3, ESTADOS_MAX = 500;
const AUTH_TOPE = 30, VINCULAR_TOPE = 10, ESPERA_GH = 10000;
// Los secretos se recortan: un espacio o salto de linea pegado al cargarlos en Cloudflare haria que GitHub rechace el ingreso.
const cid = (env) => String(env.GITHUB_CLIENT_ID || "").trim(), csec = (env) => String(env.GITHUB_CLIENT_SECRET || "").trim();
const githubConfigurado = (env) => !!(cid(env) && csec(env)) && String(env.LOGIN_GITHUB || "").trim().toLowerCase() !== "no";
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const redDe = (req) => redIP(req.headers.get("cf-connecting-ip") || "sin-ip");
const cookieNonceBorrar = () => `${COOKIE_O}=; ${ATRIBUTOS}; Max-Age=0`;
// Una falla del callback es siempre una redireccion a un codigo fijo: nunca se refleja texto de GitHub ni del pedido.
const falla = (cab, codigo) => { const h = new Headers({ ...cab, location: "/?login=" + codigo }); h.append("set-cookie", cookieNonceBorrar()); return new Response(null, { status: 302, headers: h }); };

async function githubLogin(req, env, url, r) {
  if (!githubConfigurado(env)) return r({ code: "login_no_configurado" }, 503);
  const sf = req.headers.get("sec-fetch-site");
  if (sf !== null && sf !== "same-origin" && sf !== "none") return r({ code: "origen_no_permitido" }, 403);
  if (url.host !== HOST_CANON) return new Response(null, { status: 302, headers: { location: "https://" + HOST_CANON + "/auth/github/login", "cache-control": "no-store", "referrer-policy": "no-referrer" } });
  if ((await usoHoy(env, "auth:" + (await sha("ruta2027-auth:" + redDe(req))))) > tope(env.AUTH_TOPE_DIA, AUTH_TOPE)) return r({ code: "tope_diario" }, 429);
  const ahora = Date.now();
  await env.DB.prepare("DELETE FROM oauth_estados WHERE vence < ?").bind(ahora).run();
  // M9: con la tabla llena ya no se rechaza (llenarla desde varias redes bloqueaba el ingreso del dueño): se descartan los que
  // vencen primero hasta dejar lugar. La tabla sigue acotada a ESTADOS_MAX y cada red sigue con su tope diario (AUTH_TOPE).
  // Descarte y alta en el mismo lote (transaccion): dos ingresos a la vez no dejan la tabla en 501.
  const state = aleatorio(), verifier = aleatorio(), nonce = aleatorio();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM oauth_estados WHERE sh IN (SELECT sh FROM oauth_estados ORDER BY vence ASC LIMIT max(0, (SELECT COUNT(*) FROM oauth_estados) - ?))").bind(ESTADOS_MAX - 1),
    env.DB.prepare("INSERT INTO oauth_estados (sh, verif, nh, vence) VALUES (?, ?, ?, ?)").bind(await sha(state), verifier, await sha(nonce), ahora + ESTADO_VIDA),
  ]);
  const reto = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const q = new URLSearchParams({ client_id: cid(env), redirect_uri: REDIRECT_URI, state, code_challenge: reto, code_challenge_method: "S256", allow_signup: "false" });
  const h = new Headers({ location: "https://github.com/login/oauth/authorize?" + q, "cache-control": "no-store", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff" });
  h.append("set-cookie", `${COOKIE_O}=${nonce}; ${ATRIBUTOS}; Max-Age=600`);
  return new Response(null, { status: 302, headers: h });
}

async function githubCallback(req, env, url, cab) {
  if (!githubConfigurado(env)) return falla(cab, "config");
  const p = url.searchParams;
  if (p.has("error")) return falla(cab, "cancelado");
  const state = p.get("state") || "", code = p.get("code") || "";
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(state) || !/^[A-Za-z0-9_.-]{1,256}$/.test(code)) return falla(cab, "estado_invalido");
  // Consumo unico: despues de esta linea ese state no sirve nunca mas (ni siquiera si lo que sigue falla).
  const fila = await env.DB.prepare("DELETE FROM oauth_estados WHERE sh = ? AND vence > ? RETURNING verif, nh").bind(await sha(state), Date.now()).first();
  if (!fila) return falla(cab, "estado_invalido");
  const nonce = leerCookie(req, COOKIE_O);
  if (!nonce || (await sha(nonce)) !== fila.nh) return falla(cab, "estado_invalido");
  let token;
  try {
    const t = await fetch("https://github.com/login/oauth/access_token", { method: "POST", signal: AbortSignal.timeout(ESPERA_GH),
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ client_id: cid(env), client_secret: csec(env), code, redirect_uri: REDIRECT_URI, code_verifier: fila.verif }) });
    if (t.status >= 500) return falla(cab, "github_caido");
    const j = await t.json().catch(() => null);
    token = j && !j.error && typeof j.access_token === "string" && j.access_token ? j.access_token : null;
  } catch { return falla(cab, "github_caido"); }
  if (!token) return falla(cab, "estado_invalido");
  let id = null, caido = false;
  try {
    const u = await fetch("https://api.github.com/user", { signal: AbortSignal.timeout(ESPERA_GH), headers: { authorization: "Bearer " + token, accept: "application/vnd.github+json", "user-agent": "ruta-2027" } });
    if (u.status >= 500) caido = true;
    else { const j = u.ok ? await u.json().catch(() => null) : null; id = j && typeof j.id === "number" && Number.isSafeInteger(j.id) && j.id > 0 ? j.id : null; }
  } catch { caido = true; }
  // El token de GitHub no se guarda: se revoca ya (si no se puede, vence solo; no frena el ingreso).
  try { await fetch("https://api.github.com/applications/" + encodeURIComponent(cid(env)) + "/token", { method: "DELETE", signal: AbortSignal.timeout(ESPERA_GH),
    headers: { authorization: "Basic " + btoa(cid(env) + ":" + csec(env)), accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "ruta-2027" }, body: JSON.stringify({ access_token: token }) }); } catch {}
  token = null;
  if (caido) return falla(cab, "github_caido");
  if (id === null) return falla(cab, "estado_invalido");
  if (!permitidosGh(env).has(String(id))) return falla(cab, "no_permitido");
  const v = await env.DB.prepare("SELECT u FROM vinculos WHERE gh = ?").bind(id).first();
  const nuevo = await crearSesion(env, { gh: id, u: v ? v.u : null, ua: req.headers.get("user-agent") || "", red: redDe(req) });
  const h = new Headers({ ...cab, location: v ? "/" : "/?login=vincular" });
  h.append("set-cookie", cookieSesion(nuevo));
  h.append("set-cookie", cookieNonceBorrar());
  return new Response(null, { status: 302, headers: h });
}

// Vincular una sola vez: cuenta de GitHub -> codigo. No pasa por autenticar(): lee la cookie pendiente (para el gh) y el header
// Clave (para el codigo, nunca un `u` ya calculado). La base garantiza la unicidad (gh PRIMARY KEY, u UNIQUE) dentro de un solo lote.
async function vincular(req, env, url, ctx, r) {
  if (!githubConfigurado(env)) return r({ code: "login_no_configurado" }, 503);
  const o = req.headers.get("origin");
  if (req.headers.get("x-r27") !== "1" || req.headers.get("sec-fetch-site") !== "same-origin" || (o !== null && o !== url.origin)) return r({ code: "csrf" }, 403);
  if ((await usoHoy(env, "vinc:" + (await sha("ruta2027-vinc:" + redDe(req))))) > tope(env.VINCULAR_TOPE_DIA, VINCULAR_TOPE)) return r({ code: "tope_diario" }, 429);
  const s = await sesionDe(req, env, ctx, false);
  if (!s) return r({ code: "sin_sesion" }, 401);
  if (!s.pendiente) return r({ code: "ya_vinculada" }, 409);
  const c = (req.headers.get("authorization") || "").replace(/^Clave\s+/i, "");
  if (!claveValida(c)) return r({ code: "codigo_invalido" }, 400);
  const u = await hashClave(c), ahora = Date.now(), vieja = leerCookie(req, COOKIE_S);
  let nuevo;
  try {
    nuevo = await crearSesion(env, { gh: s.gh, u, ua: req.headers.get("user-agent") || "", red: redDe(req) }, ahora, [
      env.DB.prepare("INSERT INTO vinculos (gh, u, creado) VALUES (?, ?, ?)").bind(s.gh, u, ahora),
      env.DB.prepare("DELETE FROM sesiones WHERE th = ?").bind(await sha(vieja)),
    ]);
  } catch (e) {
    if (!/UNIQUE|constraint/i.test(String(e && e.message))) return r({ code: "error" }, 503); // un fallo de D1 no es "codigo ya vinculado"
    const g = await env.DB.prepare("SELECT 1 AS x FROM vinculos WHERE gh = ?").bind(s.gh).first();
    return r({ code: g ? "ya_vinculado" : "codigo_ya_vinculado" }, 409);
  }
  return r({ ok: true }, 200, { "set-cookie": cookieSesion(nuevo) });
}

// ---------- /auth/*: sesion por cookie. sesion, salir y salir-todas, y el ingreso con GitHub (F2). ----------
const RUTAS_AUTH = { "/auth/sesion": "GET", "/auth/salir": "POST", "/auth/salir-todas": "POST", "/auth/github/login": "GET", "/auth/github/callback": "GET", "/auth/vincular": "POST" };
export async function auth(req, env, url, ctx) {
  const cab = { "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" };
  const r = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", ...cab, ...extra } });
  const metodo = RUTAS_AUTH[url.pathname];
  if (!metodo) return r({ code: "no_encontrado" }, 404);
  if (req.method !== metodo) return r({ code: "metodo_no_permitido" }, 405, { allow: metodo });
  if (url.pathname === "/auth/sesion") {
    const s = await sesionDe(req, env, ctx);
    return r({ sesion: !!s, vinculada: !!(s && s.u) });
  }
  if (url.pathname === "/auth/github/login") return githubLogin(req, env, url, r);
  if (url.pathname === "/auth/github/callback") return githubCallback(req, env, url, cab);
  if (url.pathname === "/auth/vincular") return vincular(req, env, url, ctx, r);
  // salir y salir-todas: son POST con cookie, asi que piden lo mismo que cualquier escritura.
  if (!csrfOk(req, url)) return r({ code: "csrf" }, 403);
  if (url.pathname === "/auth/salir") {
    const token = leerCookie(req, COOKIE_S);
    // Borra esa sesion y, si el token ya estaba rotado, tambien su sucesor: el que se emitio en el mismo instante en que este rotó (emitida = rota).
    if (token) { const th = await sha(token); await env.DB.prepare("DELETE FROM sesiones WHERE th = ? OR (gh = (SELECT gh FROM sesiones WHERE th = ?) AND creada = (SELECT creada FROM sesiones WHERE th = ?) AND emitida = (SELECT rota FROM sesiones WHERE th = ?))").bind(th, th, th, th).run(); }
    return r({ ok: true }, 200, { "set-cookie": cookieBorrar() });
  }
  const s = await sesionDe(req, env, ctx);
  if (!s) return r({ code: "sin_sesion" }, 401, { "set-cookie": cookieBorrar() });
  ctx.cookies.length = 0; // si justo se rotó, esa cookie nueva ya no sirve: se cierran todas
  await env.DB.prepare("DELETE FROM sesiones WHERE gh = ?").bind(s.gh).run();
  return r({ ok: true }, 200, { "set-cookie": cookieBorrar() });
}

export { SES_ABSOLUTA };

export async function apiEstado(env, a, u) {
  // Con codigo queda exactamente como siempre; con cookie suma de donde viene.
  if (u) return resp({ ia: hayIA(env) && permitidos(env).has(u), id: u, ...(a.via === "cookie" ? { via: "cookie", sesion: true } : {}) });
  return resp(a && a.pendiente ? { ia: false, sesion: true, pendiente: true } : { ia: false });
}
