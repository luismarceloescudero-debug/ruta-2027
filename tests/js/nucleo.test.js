const test = require("node:test");
const assert = require("node:assert/strict");
const { cargar } = require("./cargar.js");

const { safeUrl, respaldoValidar } = cargar(["safeUrl", "ESTADOS", "respaldoValidar"]);

test("safeUrl acepta https y completa el esquema", () => {
  assert.equal(safeUrl("https://www.instagram.com/reel/abc/"), "https://www.instagram.com/reel/abc/");
  assert.equal(safeUrl("instagram.com/reel/abc"), "https://instagram.com/reel/abc");
  assert.equal(safeUrl("  https://maps.google.com/?q=Uspallata "), "https://maps.google.com/?q=Uspallata");
});

test("safeUrl bloquea esquemas peligrosos y basura", () => {
  for (const v of ["javascript:alert(1)", "JavaScript:alert(1)", " javascript:alert(1)", "data:text/html,<b>x</b>",
    "http://inseguro.com", "vbscript:x", "file:///etc/passwd", "", null, undefined, "nada", "https://localhost/x"]) {
    assert.equal(safeUrl(v), "", String(v));
  }
});

test("respaldoValidar acepta el formato exportado y limpia links", () => {
  const out = respaldoValidar({ app: "ruta2027", v: 1, docs: [
    { kind: "place", id: "p_1", nombre: "Uspallata", link: "javascript:alert(1)" },
    { kind: "trip", id: "t_1", nombre: "Finde largo" },
    { kind: "geo", id: "geo_cache", map: {} },
    { kind: "place", id: "../x", nombre: "Ruta rara" },
    { kind: "place", nombre: "Sin id" },
    null,
  ] });
  assert.equal(out.length, 2);
  assert.equal(out[0].link, "");
  assert.equal(out[1].kind, "trip");
});

test("respaldoValidar acepta un arreglo suelto y rechaza otra cosa", () => {
  assert.equal(respaldoValidar([{ kind: "place", id: "p_2", link: "instagram.com/reel/z" }])[0].link, "https://instagram.com/reel/z");
  assert.throws(() => respaldoValidar({ hola: 1 }));
  assert.throws(() => respaldoValidar(null));
});

test("nuevaClave da 26 caracteres base32 distintos cada vez", () => {
  const { nuevaClave } = cargar(["nuevaClave"], { crypto: globalThis.crypto });
  const a = nuevaClave(), b = nuevaClave();
  assert.match(a, /^[A-Z2-7]{26}$/);
  assert.notEqual(a, b);
});

test("respaldoIgnorados cuenta lo descartado sin contar el geo", () => {
  const { respaldoValidar: v, respaldoIgnorados } = cargar(["safeUrl", "ESTADOS", "respaldoValidar", "respaldoIgnorados"]);
  const o = { docs: [{ kind: "place", id: "p_1" }, { kind: "place", id: "a/b" }, { kind: "geo", id: "geo_cache" }, null] };
  assert.equal(respaldoIgnorados(o, v(o)), 2);
  assert.equal(respaldoIgnorados([{ kind: "trip", id: "t_1" }], v([{ kind: "trip", id: "t_1" }])), 0);
});
