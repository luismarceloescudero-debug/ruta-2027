// Carga el <script> real de index.html en un contexto aislado (sin DOM real) para probar la app completa.
// Lo usan los tests de "cuentas reales" (docs/specs/cuentas-reales.md). `red` reemplaza a fetch.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const src = scripts.reduce((a, b) => (b.length > a.length ? b : a), "");

function elemento() {
  const guardado = {};
  const p = new Proxy(function () {}, {
    get(_, k) {
      if (k in guardado) return guardado[k];
      if (k === "dataset" || k === "style" || k === "classList") return new Proxy({}, { get: () => () => {}, set: () => true });
      if (k === Symbol.toPrimitive) return () => "";
      if (k === "length") return 0;
      return p;
    },
    set(_, k, v) { guardado[k] = v; return true; },
    apply() { return p; },
  });
  return p;
}

function montar(red = null) {
  const el = elemento();
  const doc = new Proxy({}, { get: (_, k) => (k === "querySelectorAll" ? () => [] : k === "addEventListener" ? () => {} : el), set: () => true });
  const almacen = { ruta2027_clave: "ABCDEFGHIJKLMNOPQRSTUVWXYZ" };
  const llamadas = [];
  const ctx = vm.createContext({
    document: doc, URL, URLSearchParams, Date, Math, JSON, Promise, console: { log() {}, warn() {}, error() {} },
    localStorage: { getItem: (k) => almacen[k] ?? null, setItem: (k, v) => { almacen[k] = String(v); }, removeItem: (k) => { delete almacen[k]; } },
    navigator: {}, location: { protocol: "http:", hostname: "localhost", href: "http://localhost/", search: "", origin: "http://localhost" },
    history: { replaceState() {} }, MutationObserver: class { observe() {} }, IntersectionObserver: class { observe() {} },
    fetch: (u, o) => { llamadas.push({ url: String(u), body: o && o.body ? JSON.parse(o.body) : null }); return red ? red(String(u), o) : Promise.reject(new Error("sin red")); },
    AbortSignal: { timeout: () => ({}) }, AbortController,
    matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {}, requestAnimationFrame: () => 0,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    TextEncoder, Intl, Blob: class {}, FileReader: class {}, structuredClone,
    window: {}, alert() {}, confirm: () => false, prompt: () => null,
  });
  ctx.window = ctx;
  ctx.__llamadas = llamadas;
  try { vm.runInContext(src, ctx); } catch (e) { /* init() puede fallar sin DOM real: lo que importa son las funciones ya declaradas */ }
  return ctx;
}
const run = (ctx, code) => vm.runInContext(code, ctx);
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
const geoK = (a, b, c) => norm([a, b, c].join("|"));
module.exports = { montar, run, norm, geoK, src };
