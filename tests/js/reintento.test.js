const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar");
const { conReintento } = cargar(["conReintento"], { setTimeout });

test("reintenta una falla transitoria de la IA y devuelve el segundo resultado", async () => {
  let n = 0;
  const r = await conReintento(async () => { if (n++ === 0) throw { code: "ia_error" }; return 42; }, 0);
  assert.strictEqual(r, 42); assert.strictEqual(n, 2);
});
test("JSON incompleto y red caída también se reintentan", async () => {
  for (const code of ["invalid_json", "network", "rate_limited"]) {
    let n = 0;
    await conReintento(async () => { if (n++ === 0) throw { code }; return 1; }, 0);
    assert.strictEqual(n, 2, code);
  }
});
test("errores definitivos no se reintentan", async () => {
  for (const code of ["ia_no_autorizada", "tope_diario", "sin_ia"]) {
    let n = 0;
    await assert.rejects(conReintento(async () => { n++; throw { code }; }, 0));
    assert.strictEqual(n, 1, code);
  }
});
test("como máximo 3 intentos", async () => {
  let n = 0;
  await assert.rejects(conReintento(async () => { n++; throw { code: "ia_error" }; }, 0));
  assert.strictEqual(n, 3);
});

test("ia_timeout y timeout no se reintentan (el usuario ya esperó mucho)", async () => {
  for (const code of ["ia_timeout", "timeout"]) {
    let n = 0;
    await assert.rejects(conReintento(async () => { n++; throw { code }; }, 0));
    assert.strictEqual(n, 1, code);
  }
});
test("el tercer parametro limita los reintentos (0 = un solo intento)", async () => {
  for (const [max, esperado] of [[0, 1], [1, 2], [2, 3]]) {
    let n = 0;
    await assert.rejects(conReintento(async () => { n++; throw { code: "ia_error" }; }, 0, max));
    assert.strictEqual(n, esperado, "max " + max);
  }
});
