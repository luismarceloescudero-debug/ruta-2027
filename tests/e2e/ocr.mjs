// OCR del celular (A) de punta a punta, en un navegador real: el Worker REAL (con su CSP real) sirve los archivos de Tesseract que arma
// tools/preparar_ocr.js; se genera un comprobante SINTETICO como imagen, se sube en «Leer un ticket» y se comprueba lo que lee.
// Tambien: la foto no viaja a la IA (/api/ia nunca se llama), no queda en el viaje guardado, y no hay violaciones de la CSP.
// Uso: node tests/e2e/ocr.mjs        (sale con 1 si algo falla)
import { spawn, execFileSync } from "node:child_process";
import net from "node:net";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const aca = path.dirname(fileURLToPath(import.meta.url)), raiz = path.join(aca, "..", "..");
const { chromium } = createRequire(import.meta.url)("playwright");
const FALLAS = [], ERRS = [];
const chequeo = (ok, msg) => { console.log((ok ? "  ok    " : "  FALLA ") + msg); if (!ok) FALLAS.push(msg); };
const libre = () => new Promise((ok) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });

const ocrDir = fs.mkdtempSync(path.join(os.tmpdir(), "ocr-e2e-"));
execFileSync("node", [path.join(raiz, "tools", "preparar_ocr.js"), ocrDir], { stdio: "pipe" });
const puerto = await libre(), base = `http://127.0.0.1:${puerto}`;
const srv = spawn("node", [path.join(aca, "login-servidor.mjs"), String(puerto)], { cwd: raiz, env: { ...process.env, OCR_DIR: ocrDir }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((ok, mal) => { srv.stdout.once("data", (d) => (String(d).includes("listo") ? ok() : mal(new Error("servidor de prueba: " + d)))); srv.once("exit", () => mal(new Error("el servidor de prueba se cerro"))); });

// Comprobantes SINTETICOS (sin datos reales), como imagen: un pago tipo Mercado Pago y un ticket de nafta.
const COMPROBANTE = `<body style="margin:0;background:#fff;font:30px/1.5 Arial,sans-serif;color:#111;width:460px;padding:24px">
<b style="font-size:34px">Comprobante de pago</b><br>27/octubre/2026 a las 11:28.<br><br><b style="font-size:56px">$ 10.660</b><br><b>Municipalidad de Villa Ejemplo</b><br><br>
N.° de operación de Mercado Pago<br><b>185294531973</b><br><br>Vencimiento<br><b>29/oct/2026</b></body>`;
const NAFTA = `<body style="margin:0;background:#fff;font:28px/1.5 'Courier New',monospace;color:#111;width:460px;padding:24px">
YPF<br>ESTACION DE SERVICIO RUTA 7<br>FECHA 03/01/2027 14:32<br>PRODUCTO: NAFTA SUPER<br>LITROS 24,300<br>PRECIO UNIT $ 2.140,00<br><b>TOTAL $ 52.002,00</b></body>`;

let b;
try {
  b = await chromium.launch({ args: ["--no-sandbox"] });
  const imagen = async (html) => { const p = await (await b.newContext({ viewport: { width: 520, height: 560 } })).newPage(); await p.setContent(html); const png = await p.screenshot(); await p.context().close(); return png; };
  const png1 = await imagen(COMPROBANTE), png2 = await imagen(NAFTA);

  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const TRIP = { kind: "trip", id: "t_e2e", nombre: "Escapada de prueba", desde: "2027-01-01", hasta: "2027-01-15", personas: 2, region: "Cuyo", lugares: [], createdAt: Date.now() };
  await ctx.addInitScript((t) => { if (!localStorage.getItem("ruta2027")) localStorage.setItem("ruta2027", JSON.stringify([t])); }, TRIP);
  const p = await ctx.newPage();
  let llamadasIA = 0; const csp = [];
  p.on("pageerror", (e) => ERRS.push(String(e)));
  p.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text().slice(0, 140)); });
  p.on("request", (r) => { if (r.url().includes("/api/ia")) llamadasIA++; });
  const consola = [], pedidos = [];
  p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") consola.push(m.type() + ": " + m.text().slice(0, 200)); });
  p.on("response", (r) => { if (r.url().includes("/ocr/")) pedidos.push(r.status() + " " + r.url().replace(base, "") + " " + (r.headers()["content-type"] || "")); });
  p.on("requestfailed", (r) => { if (r.url().includes("/ocr/")) pedidos.push("FALLO " + r.url().replace(base, "") + " " + (r.failure() && r.failure().errorText)); });
  await p.goto(base + "/");
  await p.getByRole("button", { name: /Viajes/i }).first().click();
  await p.locator("[data-trip]").first().click();
  await p.locator("#gbox").waitFor();

  console.log("Comprobante de pago");
  const t0 = Date.now();
  await p.setInputFiles("#gFoto", { name: "pago.png", mimeType: "image/png", buffer: png1 });
  await p.waitForFunction(() => /Leído|No pude|Leí/.test(document.querySelector("#gSt").textContent), null, { timeout: 90000 }).catch(() => {});
  const ms1 = Date.now() - t0, st = await p.locator("#gSt").innerText();
  chequeo(/Leído en tu teléfono/.test(st), "dice que lo leyó en el teléfono: «" + st.slice(0, 90) + "…»");
  chequeo((await p.inputValue("#gMon")).replace(/\D/g, "") === "10660", "monto 10.660 (leyó «" + (await p.inputValue("#gMon")) + "»)");
  chequeo((await p.inputValue("#gFec")) === "2026-10-27", "fecha del pago 2026-10-27, no el vencimiento (leyó «" + (await p.inputValue("#gFec")) + "»)");
  chequeo(/Municipalidad de Villa Ejemplo/i.test(await p.inputValue("#gCom")), "comercio «" + (await p.inputValue("#gCom")) + "»");
  chequeo(llamadasIA === 0, "la foto no se mandó a la IA (/api/ia: " + llamadasIA + " llamadas)");
  console.log("   (primera lectura: " + (ms1 / 1000).toFixed(1) + " s, con descarga del motor)");
  if (FALLAS.length) {
    console.log("   pedidos /ocr/:", pedidos.join(" | ")); console.log("   consola:", consola.slice(0, 6).join(" | "));
    const diag = await p.evaluate(async (b64) => { try { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const t = await ocrLeer(new File([u], "x.png", { type: "image/png" })); return "TEXTO: " + t.slice(0, 200).replace(/\n/g, " / "); } catch (e) { return "ERROR: " + (e && (e.message || JSON.stringify(e))) + " | " + String(e && e.stack).slice(0, 200); } }, png1.toString("base64"));
    console.log("   diagnostico ocrLeer:", diag);
  }
  await p.click("#gAdd");
  await p.waitForFunction(() => document.querySelector("#gbox").innerText.includes("Total gastado"), null, { timeout: 10000 });

  console.log("Ticket de nafta (segunda lectura, con el motor ya bajado)");
  const t1 = Date.now();
  await p.setInputFiles("#gFoto", { name: "nafta.png", mimeType: "image/png", buffer: png2 });
  await p.waitForFunction(() => /Leído|No pude|Leí/.test(document.querySelector("#gSt").textContent), null, { timeout: 90000 }).catch(() => {});
  const ms2 = Date.now() - t1;
  chequeo((await p.inputValue("#gRub")) === "nafta", "rubro nafta (leyó «" + (await p.inputValue("#gRub")) + "»)");
  chequeo((await p.inputValue("#gMon")).replace(/\D/g, "") === "5200200" || (await p.inputValue("#gMon")).replace(/\./g, "").startsWith("52002"), "monto 52.002 (leyó «" + (await p.inputValue("#gMon")) + "»)");
  chequeo((await p.inputValue("#gLit")).replace(",", ".").startsWith("24.3"), "litros 24,3 (leyó «" + (await p.inputValue("#gLit")) + "»)");
  chequeo((await p.inputValue("#gFec")) === "2027-01-03", "fecha 2027-01-03 (leyó «" + (await p.inputValue("#gFec")) + "»)");
  console.log("   (segunda lectura: " + (ms2 / 1000).toFixed(1) + " s)");
  chequeo(llamadasIA === 0, "tampoco la segunda foto fue a la IA");

  const guardado = await p.evaluate(() => localStorage.getItem("ruta2027"));
  chequeo(!/data:image|base64|\.png|foto/i.test(guardado) && guardado.length < 5000, "la foto no quedó guardada en el viaje (" + guardado.length + " bytes en total)");
  chequeo(csp.length === 0, "sin violaciones de la política de seguridad" + (csp.length ? ": " + csp[0] : ""));
  const cab = (await (await p.request.get(base + "/")).headers())["content-security-policy"] || "";
  chequeo(/'wasm-unsafe-eval'/.test(cab) && !/script-src[^;]*'unsafe-eval'/.test(cab.replace("'wasm-unsafe-eval'", "")), "la CSP real permite WebAssembly y sigue sin eval de JavaScript");
  await ctx.close();
} finally { if (b) await b.close(); srv.kill(); fs.rmSync(ocrDir, { recursive: true, force: true }); }
chequeo(!ERRS.length, "sin errores de página" + (ERRS.length ? ": " + ERRS.join("; ") : ""));
console.log("\nFALLAS:", FALLAS.length);
process.exit(FALLAS.length ? 1 : 0);
