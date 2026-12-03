// Correcciones de la revision de codigo de M4b (se escribieron antes del arreglo y fallaban).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gpxViaje, urlTramo, xmlEsc, nombreArchivoGpx } = require("../../src/nucleo.js");

const P = (lugar, lat, lng, tipo = "paso") => ({ lugar, lat, lng, tipo });
const cuentaWpt = x => (x.match(/<wpt /g) || []).length;

test("coordenadas invalidas (null, '', true, [], 91...) se descartan, no salen como 0", () => {
  for (const m of [null, "", " ", true, false, [], {}, 91, -91, "x", NaN, Infinity]) {
    const x = gpxViaje({ ruta: { ida: [P("Bien", 1, 2), { lugar: "Mala", lat: m, lng: 5 }], vuelta: [{ lugar: "Mala2", lat: m, lng: 5 }] } });
    assert.equal(cuentaWpt(x), 1, "solo el punto bueno: " + JSON.stringify(m));
    assert.ok(!/Mala/.test(x));
    assert.deepEqual(urlTramo([P("A", 1, 2), { lugar: "M", lat: m, lng: 5 }]), []);
  }
  assert.equal(cuentaWpt(gpxViaje({ ruta: { ida: [P("L", 5, 181)] } })), 0);
  assert.equal(cuentaWpt(gpxViaje({ ruta: { ida: [P("L", 5, -181)] } })), 0);
  assert.equal(urlTramo([P("A", 1, 2), P("B", "3.5", "4.5")]).length, 1, "string numerico vale");
});

test("gpxViaje: wpt de la ida mas los de la vuelta que no estan (sin repetir)", () => {
  const v = { ruta: { ida: [P("A", 1, 1), P("B", 2, 2)], vuelta: [P("B", 2, 2), P("C", 3, 3), P("D", 4, 4)] } };
  const x = gpxViaje(v);
  assert.equal(cuentaWpt(x), 4);
  assert.match(x, /<wpt lat="3\.000000" lon="3\.000000"><name>C</);
  assert.equal((x.match(/<rtept /g) || []).length, 5);
  const solo = gpxViaje({ ruta: { vuelta: [P("C", 3, 3), P("D", 4, 4)] } });
  assert.equal(cuentaWpt(solo), 2);
  assert.equal((solo.match(/<rte>/g) || []).length, 1);
  assert.equal(urlTramo(v.ruta.vuelta).length, 1);
});

test("coordenadas con 6 decimales, sin notacion cientifica", () => {
  const x = gpxViaje({ ruta: { ida: [P("A", 1e-7, 5), P("B", -32.123456789, -68.5)] } });
  assert.ok(!/e-/i.test(x));
  assert.match(x, /lat="0\.000000" lon="5\.000000"/);
  assert.match(x, /lat="-32\.123457" lon="-68\.500000"/);
  assert.ok(!/e-/i.test(urlTramo([P("A", 1e-7, 5), P("B", 2, 3)])[0]));
});

test("xmlEsc saca U+FFFE y U+FFFF y la regex los escribe escapados", () => {
  assert.equal(xmlEsc("a\ufffeb\uffffc\u0000d&"), "abcd&amp;");
  const src = fs.readFileSync(path.join(__dirname, "..", "..", "src", "nucleo.js"), "utf8");
  assert.ok(!/[\ufffe\uffff]/.test(src), "ningun literal invalido en el fuente");
});

test("urlTramo: 2, 5, 6, 8 y 9 puntos", () => {
  const n = k => Array.from({ length: k }, (_, i) => P("L" + i, -30 - i, -60 - i));
  const cuenta = k => urlTramo(n(k)).map(s => { const w = new URL(s).searchParams.get("waypoints"); return w ? w.split("|").length : 0; });
  assert.deepEqual(cuenta(2), [0]);
  assert.deepEqual(cuenta(5), [3]);
  assert.deepEqual(cuenta(6), [3, 0]);
  assert.deepEqual(cuenta(8), [3, 2]);
  assert.deepEqual(cuenta(9), [3, 3]);
  const t = urlTramo(n(9));
  assert.equal(new URL(t[0]).searchParams.get("destination"), new URL(t[1]).searchParams.get("origin"));
  assert.equal(new URL(t[1]).searchParams.get("destination"), "-38,-68");
});

test("nombre de archivo del GPX sin diacriticos y con fallback viaje", () => {
  assert.equal(nombreArchivoGpx("Córdoba & Tucumán ñandú"), "cordoba-tucuman-nandu");
  assert.equal(nombreArchivoGpx("???"), "viaje");
  assert.equal(nombreArchivoGpx(undefined), "viaje");
});
