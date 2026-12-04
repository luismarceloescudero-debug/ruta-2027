// Reporte del dueño 3/12 punto 3: en modo oscuro todas las tarjetas se veian iguales. Ahora alternan tonos parecidos y, cada
// cuatro, una de mayor contraste con el fondo. Todos los tonos tienen que cumplir contraste AA (4.5:1) con el texto.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8");
const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// variables del tema oscuro (bloque data-theme="dark")
const oscuro = css.match(/:root\[data-theme="dark"\]\{([^}]*)\}/)[1];
const v = (n) => oscuro.match(new RegExp("--" + n + ":\s*(#[0-9A-Fa-f]{6})"))[1];
const TEXTOS = { ink: v("ink"), muted: v("muted"), lake: v("lake"), ruta: v("ruta"), roca: v("roca") };

// reglas de tonos alternados: `.card:nth-...{--card:#xxxxxx;--card2:#yyyyyy}` dentro del modo oscuro
const tonos = [...css.matchAll(/([^{}]*\.card:nth-[^{}]*)\{([^}]*--card:\s*#[0-9A-Fa-f]{6}[^}]*)\}/g)].map((m) => ({
  sel: m[1].trim(),
  card: m[2].match(/--card:\s*(#[0-9A-Fa-f]{6})/)[1],
  card2: (m[2].match(/--card2:\s*(#[0-9A-Fa-f]{6})/) || [])[1],
}));

test("oscuro: hay al menos 3 tonos de tarjeta alternados ademas del base", () => {
  assert.ok(tonos.length >= 3, "tonos encontrados: " + tonos.length);
  const distintos = new Set([v("card"), ...tonos.map((t) => t.card.toUpperCase())].map((x) => x.toUpperCase()));
  assert.ok(distintos.size >= 4, "tonos distintos: " + distintos.size);
});
test("oscuro: los tonos alternados solo viven en el modo oscuro (el claro no cambia)", () => {
  for (const t of tonos) assert.match(t.sel, /data-theme="dark"|data-theme="light"\]\)/, "selector fuera del modo oscuro: " + t.sel);
});
test("oscuro: cada tono cumple AA (4.5:1) con el texto, el texto de apoyo y los acentos", () => {
  for (const t of tonos) {
    for (const [n, c] of Object.entries(TEXTOS)) assert.ok(ratio(c, t.card) >= 4.5, `${n} ${c} sobre ${t.card}: ${ratio(c, t.card).toFixed(2)}`);
    if (t.card2) for (const [n, c] of Object.entries(TEXTOS)) assert.ok(ratio(c, t.card2) >= 4.5, `${n} ${c} sobre card2 ${t.card2}: ${ratio(c, t.card2).toFixed(2)}`);
  }
});
test("oscuro: los tonos parecidos se distinguen del base y uno marca mas contraste con el fondo", () => {
  const base = v("card"), paper = v("paper");
  const dif = tonos.map((t) => ratio(t.card, base));
  assert.ok(dif.every((r) => r > 1.02), "todos se tienen que notar distintos del base: " + dif.map((x) => x.toFixed(3)));
  assert.ok(Math.max(...tonos.map((t) => ratio(t.card, paper))) >= 1.5, "uno tiene que contrastar mas con el fondo (>= 1.5:1 contra el fondo)");
});
