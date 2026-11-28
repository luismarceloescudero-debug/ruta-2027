// T24 del login con GitHub (docs/specs/login-github-cookie.md): C1 y C2 en un navegador real (Playwright, Node).
// Levanta tests/e2e/login-servidor.mjs (el worker/worker.js REAL, D1 en SQLite, GitHub falso) y prueba:
//   C1  iniciar sesion -> localStorage.clear() -> recargar: sigue adentro, sin formulario de codigo y /api/datos = 200.
//   C2  navegador nuevo (contexto vacio) -> Entrar con GitHub -> ve sus datos: <= 3 toques y 0 veces el codigo.
// Antes carga 2 lugares con el codigo (como el dueño hoy) y une la cuenta por primera vez con ese codigo (un solo paso).
// Uso: node tests/e2e/login.mjs        (sale con 1 si algo falla)
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const aca = path.dirname(fileURLToPath(import.meta.url)), raiz = path.join(aca, "..", "..");
const { chromium } = createRequire(import.meta.url)("playwright");
const CLAVE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"; // codigo de prueba inventado
const FALLAS = [], ERRS = [];

const libre = () => new Promise((ok) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const chequeo = (ok, msg) => { console.log((ok ? "  ok    " : "  FALLA ") + msg); if (!ok) FALLAS.push(msg); };
const aCuentas = (p) => p.getByRole("button", { name: /Cuentas/i }).first().click();
// La CSP real del Worker prohibe eval: se sondea con funciones (page.evaluate las manda por CDP, sin eval).
const lugares = (p) => p.evaluate(() => (typeof S === "undefined" ? -1 : S.mode === "cloud" ? S.places.length : -2));
async function conDatos(p, n = 2) {
  const fin = Date.now() + 15000;
  while (Date.now() < fin) { if ((await lugares(p).catch(() => -1)) === n) return; await p.waitForTimeout(150); }
  throw new Error(`no aparecieron ${n} lugares (hay ${await lugares(p)})`);
}

async function nuevoContexto(b, base) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage(), api = [];
  p.on("pageerror", (e) => ERRS.push(String(e)));
  p.on("response", (r) => { if (r.url().includes("/api/datos")) api.push(r.status());  });
  // Red de seguridad: si algo intentara salir a GitHub de verdad, se corta (el GitHub falso vive en login-servidor.mjs).
  await p.route(/^https:\/\/([^/]+\.)?github(usercontent|assets)?\.com\//, (route) => { FALLAS.push("salio a GitHub real: " + route.request().url().slice(0, 60)); route.abort(); });
  return { ctx, p, api };
}

const puerto = await libre(), base = `http://127.0.0.1:${puerto}`;
const srv = spawn("node", [path.join(aca, "login-servidor.mjs"), String(puerto)], { cwd: raiz, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((ok, mal) => { srv.stdout.once("data", (d) => (String(d).includes("listo") ? ok() : mal(new Error("servidor de prueba: " + d)))); srv.once("exit", () => mal(new Error("el servidor de prueba se cerro"))); });
let b;
try {
  b = await chromium.launch({ args: ["--no-sandbox"] });
  // Datos del dueño: 2 lugares guardados con el codigo, como hoy.
  const sem = await b.newContext();
  for (const i of ["a", "b"]) {
    const r = await sem.request.put(`${base}/api/datos/${i}`, { headers: { authorization: "Clave " + CLAVE, "content-type": "application/json" },
      data: { id: i, kind: "place", nombre: "Lugar " + i, tipo: "lugar", estado: "quiero" } });
    chequeo(r.status() === 200, `siembra del lugar ${i} con el codigo: ${r.status()}`);
  }
  await sem.close();

  console.log("Primera vez (une la cuenta con el codigo, una sola vez)");
  let { ctx, p, api } = await nuevoContexto(b, base);
  await p.goto(base + "/"); await aCuentas(p);
  chequeo((await p.locator("a[href='/auth/github/login']").count()) === 1, "boton «Entrar con GitHub» a la vista");
  await p.locator("a[href='/auth/github/login']").click();
  await p.waitForSelector("#syVin");
  chequeo(!p.url().includes("login="), "la URL queda limpia (sin ?login=)");
  await p.fill("#syVinIn", CLAVE); await p.click("#syVin");
  await conDatos(p);
  chequeo((await lugares(p)) === 2, "tras unir, ve sus 2 lugares");
  const c = (await ctx.cookies()).find((x) => x.name === "__Host-r27_s");
  chequeo(!!c && c.httpOnly && c.secure && c.sameSite === "Lax", "cookie __Host-r27_s HttpOnly, Secure, Lax");
  chequeo((await p.evaluate(() => localStorage.getItem("ruta2027_clave"))) === null, "el codigo NO queda en localStorage");

  console.log("C1: vaciar localStorage y recargar");
  await p.evaluate(() => localStorage.clear()); api.length = 0;
  await p.reload(); await aCuentas(p); await conDatos(p);
  chequeo((await p.locator("#syNew, #syUse, #syVin").count()) === 0, "C1: no aparece formulario de codigo");
  chequeo((await p.locator("#view").innerText()).includes("Sesión iniciada"), "C1: dice «Sesión iniciada»");
  chequeo(api.includes(200), "C1: GET /api/datos = 200");
  await ctx.close();

  console.log("C2: navegador nuevo, solo GitHub");
  ({ ctx, p, api } = await nuevoContexto(b, base));
  let toques = 0;
  await p.goto(base + "/"); await aCuentas(p); toques++;
  await p.locator("a[href='/auth/github/login']").click(); toques++;
  await conDatos(p);
  chequeo(toques <= 3, `C2: ${toques} toques`);
  chequeo((await p.locator("#syVin, #syVinIn").count()) === 0, "C2: 0 veces el codigo (ya estaba unida)");
  chequeo((await lugares(p)) === 2, "C2: ve sus datos");

  console.log("Cerrar sesion");
  await aCuentas(p); await p.click("#syOut");
  await p.waitForLoadState("load"); await aCuentas(p); // la recarga vuelve a Planear
  await p.waitForSelector("a[href='/auth/github/login']");
  const [modo, n] = await p.evaluate(() => [S.mode, S.places.length]);
  chequeo(modo === "local" && n === 0, `tras cerrar sesion la app vuelve a modo local y vacio (${modo}, ${n} lugares)`);
  await ctx.close();
} finally { if (b) await b.close(); srv.kill(); }
chequeo(!ERRS.length, "sin errores de pagina" + (ERRS.length ? ": " + ERRS.join("; ") : ""));
console.log("\nFALLAS:", FALLAS.length);
process.exit(FALLAS.length ? 1 : 0);
