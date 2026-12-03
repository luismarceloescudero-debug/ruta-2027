const test = require("node:test");
const assert = require("node:assert/strict");
const { gpxViaje, urlTramo } = require("../../src/nucleo.js");

const P = (lugar, lat, lng, tipo = "paso") => ({ lugar, lat, lng, tipo });
const ida = [P("Mendoza", -32.89, -68.84, "salida"), P("San Luis", -33.3, -66.33), P("Merlo", -32.34, -65.01), P("Córdoba", -31.42, -64.18), P("Salta", -24.78, -65.41, "base")];
const viaje = { nombre: "Norte & \"sol\" <3", ruta: { ida, vuelta: [...ida].reverse() } };

test("gpxViaje arma un GPX 1.1 con wpt y rte", () => {
  const x = gpxViaje(viaje);
  assert.match(x, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(x, /<gpx [^>]*version="1\.1"[^>]*xmlns="http:\/\/www\.topografix\.com\/GPX\/1\/1"/);
  assert.equal((x.match(/<wpt /g) || []).length, 5);
  assert.equal((x.match(/<rte>/g) || []).length, 2);
  assert.equal((x.match(/<rtept /g) || []).length, 10);
  assert.match(x, /<wpt lat="-32\.890000" lon="-68\.840000">/);
  assert.match(x, /<\/gpx>\s*$/);
  assert.equal((x.match(/<gpx[ >]/g) || []).length, 1);
});

test("gpxViaje escapa & < > \" ' en nombres y lugares", () => {
  const x = gpxViaje({ nombre: "A & B <c> \"d\" 'e'", ruta: { ida: [P("X & <Y>", 1, 2), P("Z\"'", 3, 4)], vuelta: [] } });
  assert.ok(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(x), "ningun & sin escapar");
  assert.match(x, /X &amp; &lt;Y&gt;/);
  assert.match(x, /A &amp; B &lt;c&gt; &quot;d&quot; &apos;e&apos;/);
  assert.ok(!/<name>[^<]*[<>"][^<]*<\/name>/.test(x));
});

test("gpxViaje no rompe sin paradas, sin ruta o con puntos invalidos", () => {
  for (const v of [{}, null, undefined, { ruta: {} }, { ruta: { ida: [], vuelta: [] } }, { ruta: { ida: [P("Sin coord", "x", null), { lugar: "", lat: 1, lng: 1 }] } }]) {
    const x = gpxViaje(v);
    assert.match(x, /<gpx /); assert.match(x, /<\/gpx>/);
    assert.ok(!/<wpt /.test(x) && !/<rtept /.test(x));
  }
});

test("gpxViaje saca caracteres de control que invalidan el XML", () => {
  const x = gpxViaje({ nombre: "a\u0000b\u0008c\u001fd", ruta: { ida: [P("e\u0001f", 1, 2)] } });
  assert.ok(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x));
});

test("urlTramo: nunca mas de 3 waypoints y los tramos se encadenan", () => {
  const r = urlTramo(ida);
  assert.equal(r.length, 1);
  const u = new URL(r[0]);
  assert.equal(u.origin + u.pathname, "https://www.google.com/maps/dir/");
  assert.equal(u.searchParams.get("api"), "1");
  assert.equal(u.searchParams.get("travelmode"), "driving");
  assert.equal(u.searchParams.get("dir_action"), "navigate");
  assert.equal(u.searchParams.get("origin"), "-32.89,-68.84");
  assert.equal(u.searchParams.get("destination"), "-24.78,-65.41");
  assert.equal(u.searchParams.get("waypoints").split("|").length, 3);
  const muchas = Array.from({ length: 12 }, (_, i) => P("L" + i, -30 - i / 10, -60 - i / 10));
  const t = urlTramo(muchas);
  assert.ok(t.length > 1);
  let prevDest = null;
  for (const s of t) {
    const q = new URL(s).searchParams, w = q.get("waypoints");
    assert.ok((w ? w.split("|").length : 0) <= 3);
    if (prevDest) assert.equal(q.get("origin"), prevDest);
    prevDest = q.get("destination");
  }
  assert.equal(new URL(t[0]).searchParams.get("origin"), "-30,-60");
  assert.equal(prevDest, muchas[11].lat + "," + muchas[11].lng);
});

test("urlTramo codifica todo y no deja separadores crudos", () => {
  const [s] = urlTramo(ida);
  assert.ok(!/[|, ]/.test(s.split("?")[1]), "coma, barra y espacio van codificados");
  assert.match(s, /waypoints=[^&]*%7C/);
});

test("urlTramo con 0, 1 o puntos invalidos devuelve lista vacia; con 2 no hay waypoints", () => {
  assert.deepEqual(urlTramo([]), []); assert.deepEqual(urlTramo(null), []); assert.deepEqual(urlTramo([ida[0]]), []);
  assert.deepEqual(urlTramo([ida[0], P("Mal", "x", 1)]), []);
  const [s] = urlTramo([ida[0], ida[1]]);
  assert.ok(!/waypoints=/.test(s));
});
