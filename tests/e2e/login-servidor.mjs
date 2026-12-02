// Worker de prueba para tests/e2e/login.py (T24): corre el worker/worker.js REAL con D1 en SQLite real (tests/js/d1sqlite.js)
// y un GitHub falso (fetch global). No toca la red ni un secreto real. Solo escucha en 127.0.0.1.
// Uso: node tests/e2e/login-servidor.mjs <puerto>
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const aca = path.dirname(fileURLToPath(import.meta.url)), raiz = path.join(aca, "..", "..");
const { d1 } = createRequire(import.meta.url)(path.join(raiz, "tests", "js", "d1sqlite.js"));
const worker = (await import(pathToFileURL(path.join(raiz, "worker", "worker.js")))).default;
const CANON = "https://ruta-2027.mescudero.workers.dev"; // el Worker solo acepta ingresar por su host canonico
const GH_ID = 4242; // id de GitHub inventado

const indice = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
// KV de prueba: index.html, y si hay carpeta OCR_DIR (la que arma tools/preparar_ocr.js) los archivos del OCR y el service worker.
const kv = async (k, t) => {
  if (k === "index.html") return indice;
  const f = k === "sw.js" || k === "manifest.webmanifest" ? path.join(raiz, k) : process.env.OCR_DIR && k.startsWith("ocr/") ? path.join(process.env.OCR_DIR, k.slice(4)) : null;
  if (!f || !fs.existsSync(f)) return null;
  const b = fs.readFileSync(f);
  return t === "arrayBuffer" ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.toString("utf8");
};
const env = { DB: d1(), SITIO: { get: kv, put: async () => {} },
  GITHUB_CLIENT_ID: "cid-de-prueba", GITHUB_CLIENT_SECRET: "secreto-de-prueba", GITHUB_PERMITIDOS: String(GH_ID),
  // Candado 2/12: el codigo de prueba de login.mjs (ABCD...XYZ) tiene que estar habilitado para cargar sus 2 lugares.
  IA_USUARIOS: "4c8f0d12b766ad2a09be533c0dd5e85cd82358f3f2e53b45daa8b74b1652a779" };

// GitHub falso: intercambio de code, usuario y revocacion del token.
const fetchReal = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  const s = String(u);
  if (s === "https://github.com/login/oauth/access_token") return Response.json({ access_token: "token-de-prueba" });
  if (s === "https://api.github.com/user") return Response.json({ id: GH_ID, login: "<script>no-se-guarda</script>" });
  if (s.startsWith("https://api.github.com/applications/")) return new Response(null, { status: 204 });
  return fetchReal(u, o);
};

const AUTORIZAR = "https://github.com/login/oauth/authorize?";
http.createServer(async (q, r) => {
  // GitHub falso, lado navegador: «autorizar» vuelve al callback del Worker con el mismo state. Nunca sale a internet.
  if (q.url.startsWith("/__github/authorize?")) {
    const st = new URL(q.url, "http://x").searchParams.get("state");
    r.writeHead(302, { location: "/auth/github/callback?code=codigo-de-prueba&state=" + encodeURIComponent(st) }); return r.end();
  }
  const cuerpo = await new Promise((ok) => { const c = []; q.on("data", (d) => c.push(d)); q.on("end", () => ok(Buffer.concat(c))); });
  const h = new Headers();
  for (const [k, v] of Object.entries(q.headers)) if (k !== "host" && k !== "content-length") h.set(k, String(v));
  if (h.has("origin")) h.set("origin", CANON); // el navegador esta en 127.0.0.1; el Worker compara con su host canonico
  h.set("cf-connecting-ip", "203.0.113.7");
  const sinCuerpo = q.method === "GET" || q.method === "HEAD";
  const res = await worker.fetch(new Request(CANON + q.url, { method: q.method, headers: h, body: sinCuerpo ? undefined : cuerpo, redirect: "manual" }), env, { waitUntil() {} });
  const salida = {};
  res.headers.forEach((v, k) => { if (k !== "set-cookie") salida[k] = v.startsWith(AUTORIZAR) ? "/__github/authorize?" + v.slice(AUTORIZAR.length) : v; });
  const cookies = res.headers.getSetCookie();
  if (cookies.length) salida["set-cookie"] = cookies;
  r.writeHead(res.status, salida);
  r.end(Buffer.from(await res.arrayBuffer()));
}).listen(Number(process.argv[2]), "127.0.0.1", () => console.log("listo"));
