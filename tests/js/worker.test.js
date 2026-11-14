const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const firmar = async (claims, kid = "k1") => {
  const { publicKey, privateKey } = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const b64u = (b) => Buffer.from(b).toString("base64url");
  const h = b64u(JSON.stringify({ alg: "RS256", kid })), p = b64u(JSON.stringify(claims));
  const f = b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(h + "." + p)));
  const jwk = await crypto.subtle.exportKey("jwk", publicKey);
  return { jwt: `${h}.${p}.${f}`, jwks: { keys: [{ ...jwk, kid: "k1" }] } };
};
const BUENO = { iss: "https://token.actions.githubusercontent.com", aud: "ruta-2027-worker",
  repository: "luismarceloescudero-debug/ruta-2027", ref: "refs/heads/main", exp: 2e9, nbf: 1e9 };

test("verificar acepta solo el token de la CI de main de este repo", async () => {
  const { verificar } = await import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));
  const ok = await firmar(BUENO);
  assert.equal(await verificar(ok.jwt, ok.jwks, 1.5e9), true);
  for (const cambio of [{ repository: "otro/ruta-2027" }, { ref: "refs/heads/rama" }, { aud: "otro" },
    { iss: "https://evil.example" }, { exp: 1.4e9 }]) {
    const t = await firmar({ ...BUENO, ...cambio });
    assert.equal(await verificar(t.jwt, t.jwks, 1.5e9), false, JSON.stringify(cambio));
  }
  const otraClave = await firmar(BUENO);
  assert.equal(await verificar(ok.jwt, otraClave.jwks, 1.5e9), false, "firma con otra clave");
  const kidMalo = await firmar(BUENO, "k9");
  assert.equal(await verificar(kidMalo.jwt, kidMalo.jwks, 1.5e9), false, "kid desconocido");
  assert.equal(await verificar("basura", ok.jwks), false);
  assert.equal(await verificar("", ok.jwks), false);
});

test("claveValida y primerJSON", async () => {
  const { claveValida, primerJSON } = await import(pathToFileURL(path.join(__dirname, "..", "..", "worker", "worker.js")));
  assert.equal(claveValida("ABCDEFGHIJKLMNOPQRSTUVWXYZ"), true);
  for (const c of ["", "abc", "ABCDEFGHIJKLMNOPQRSTUVWXY1", "ABCDEFGHIJKLMNOPQRSTUVWXYZA", null]) assert.equal(claveValida(c), false, String(c));
  assert.deepEqual(primerJSON('{"a":1}'), { a: 1 });
  assert.deepEqual(primerJSON('```json\n[1,2]\n```'), [1, 2]);
  assert.deepEqual(primerJSON('Acá va: {"titulo":"X"} listo'), { titulo: "X" });
  assert.equal(primerJSON("nada"), null);
});
