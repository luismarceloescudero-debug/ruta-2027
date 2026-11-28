const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

const orsJson = { routes: [{ distance: 5000, duration: 300, legs: [{ distance: 5000, duration: 300 }], geometry: { coordinates: [[-68.8, -32.9], [-68.7, -32.8]] } }] };
function entorno({ sesion, osrmOk }) {
  const g = { calls: [], AbortSignal: { timeout: () => undefined }, Promise,
    haySesion: () => sesion,
    apiFetch: async (m, r, b) => { g.calls.push([m, r, b]); return orsJson; },
    fetch: async () => { if (!osrmOk) throw new Error("osrm caido"); return { ok: true, json: async () => ({ routes: [{ distance: 1000, duration: 60, legs: [{ distance: 1000, duration: 60 }], geometry: { coordinates: [[1, 2], [3, 4]] } }] }) }; } };
  g.M = cargar(["osrmRuta", "rutaOSRM", "rutaCaminos"], g);
  return g;
}
const pts = [[-32.9, -68.8], [-32.8, -68.7]];

test("F8: OSRM responde: no se llama al Worker", async () => {
  const g = entorno({ sesion: true, osrmOk: true });
  assert.equal((await g.M.rutaCaminos(pts)).km, 1);
  assert.equal(g.calls.length, 0);
});
test("F8: OSRM cae y hay sesión: usa /api/ruta con las coordenadas", async () => {
  const g = entorno({ sesion: true, osrmOk: false });
  const r = await g.M.rutaCaminos(pts);
  assert.equal(r.km, 5); assert.equal(r.legs.length, 1); assert.deepEqual(r.geom[0], [-32.9, -68.8]);
  assert.deepEqual(g.calls[0], ["POST", "/api/ruta", { coords: pts }]);
});
test("F8: OSRM cae y no hay sesión: sigue fallando (la app usa su estimación)", async () => {
  const g = entorno({ sesion: false, osrmOk: false });
  await assert.rejects(() => g.M.rutaCaminos(pts));
  assert.equal(g.calls.length, 0);
});
