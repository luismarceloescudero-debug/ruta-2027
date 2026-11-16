const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");
const { auditoriaMd, estadoBadge } = cargar(["auditoriaMd", "estadoBadge", "host"], {});

const J = {
  resumen: { total: 3, ok: 2, vacias: 1, errores: 0, tasaOk: 2 / 3, msMedio: 600, dominios: [{ dominio: "booking.com", n: 2 }], alertas: ["Muchas búsquedas vacías: 1 de 3. Revisá cómo se arman las consultas."] },
  filas: [
    { ts: Date.UTC(2026, 10, 16, 15, 0), tipo: "reseñas", q: "hoteles Merlo", prov: "tavily", ms: 800, n: 2, estado: "ok", urls: [{ t: "Hotel", u: "https://booking.com/h" }] },
    { ts: Date.UTC(2026, 10, 16, 14, 0), tipo: "precio", q: "cabaña X", prov: "tavily", ms: 400, n: 0, estado: "vacio", urls: [] }],
};
test("auditoriaMd: pide auditar, resume y lista cada búsqueda con sus enlaces", () => {
  const md = auditoriaMd(J, { ok: false, fallas: ["enlaces"], chequeos: [{ chequeo: "enlaces", ok: false, detalle: "1 de 2 responden" }] });
  assert.match(md, /auditor/i);
  assert.match(md, /Búsquedas: 3/);
  assert.match(md, /67%/);
  assert.match(md, /booking\.com \(2\)/);
  assert.match(md, /Muchas búsquedas vacías/);
  assert.match(md, /hoteles Merlo/);
  assert.match(md, /https:\/\/booking\.com\/h/);
  assert.match(md, /enlaces[^\n]*1 de 2 responden/);
});
test("auditoriaMd: sin búsquedas devuelve null", () => {
  assert.strictEqual(auditoriaMd({ resumen: { total: 0 }, filas: [] }, null), null);
});
test("estadoBadge: texto y clase por estado, nunca solo color", () => {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(estadoBadge("ok"))), { t: "Con resultados", c: "ok" });
  assert.strictEqual(estadoBadge("vacio").t, "Sin resultados");
  assert.strictEqual(estadoBadge("error").c, "mal");
  assert.strictEqual(estadoBadge("cache").t, "De la memoria (menos de 1 h)");
  assert.strictEqual(estadoBadge("otro").t, "otro");
});
