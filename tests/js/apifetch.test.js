const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");
const base = { localStorage: { getItem: () => "AAAAAAAAAAAAAAAAAAAAAAAAAA" }, JSON };

test("apiFetch anda en navegadores sin AbortSignal.timeout (iOS 15, WebView viejo)", async () => {
  const { apiFetch } = cargar(["claveGuardada", "apiFetch"], { ...base, AbortSignal: {}, AbortController, setTimeout, clearTimeout,
    fetch: async () => ({ ok: true, json: async () => ({ docs: [] }) }) });
  assert.deepEqual(await apiFetch("GET", "/api/datos"), { docs: [] });
});

test("apiFetch: un 200 que no es JSON (portal cautivo) es error de red, no un guardado exitoso", async () => {
  const { apiFetch } = cargar(["claveGuardada", "apiFetch"], { ...base, AbortSignal,
    fetch: async () => ({ ok: true, json: async () => { throw new SyntaxError("html"); } }) });
  await assert.rejects(apiFetch("PUT", "/api/datos/x", { id: "x" }), (e) => e.code === "network");
});
