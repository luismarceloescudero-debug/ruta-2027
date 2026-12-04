// M4a, lado de la vista: con Leaflet cargado el mapa propio reemplaza al iframe de Google; sin Leaflet queda el iframe de respaldo.
const test = require("node:test");
const assert = require("node:assert/strict");
const { montar, run } = require("./appmontada.js");

const OP = { titulo: "t", destino: "Bariloche", moneda: "ARS", total: 1000, costos: [], lugares: [], alojamientos: [{ rol: "Base", nombre: "Cabaña", noches: 3, lat: -41.13, lng: -71.31, precio_noche: 90000 }],
  ruta: { ida: [{ lugar: "Mendoza", lat: -32.89, lng: -68.85, horas: 0, tipo: "origen" }, { lugar: "Bariloche", lat: -41.13, lng: -71.31, horas: 14, tipo: "base" }], vuelta: [] } };
function app(estado) {
  const ctx = montar();
  ctx.__o = JSON.parse(JSON.stringify(OP));
  run(ctx, "S.mode='ok';S.plan=Object.assign({},PLAN_DEF,{salida:'Mendoza',desde:'2027-03-20',hasta:'2027-03-28',transporte:'auto'});S.plan.ops=[null,__o,null];S.plan.nivel=1;S.lf.estado=" + JSON.stringify(estado));
  return ctx;
}
const slot = (ctx) => String(run(ctx, "mapaSlot(__o,{ida:'principal',vuelta:'principal'})"));

test("sin Leaflet: mientras carga se avisa (sin pedirle nada a Google) y si no cargo queda el iframe de respaldo", () => {
  for (const e of ["", "cargando"]) {
    const h = slot(app(e));
    assert.match(h, /Cargando el mapa…/, e);
    assert.doesNotMatch(h, /<iframe |data-lf=/, e);
  }
  const no = slot(app("no"));
  assert.match(no, /<iframe /);
  assert.doesNotMatch(no, /data-lf=|Cargando el mapa/);
});
test("con Leaflet cargado: contenedor del mapa propio, leyenda de ida llena y vuelta punteada, y sin iframe", () => {
  const h = slot(app("ok"));
  assert.match(h, /<div class="lf-mapa" data-lf="m[0-9a-z]+" role="region" aria-label="Mapa de la ruta de ida y vuelta"/);
  assert.doesNotMatch(h, /<iframe /);
  assert.match(h, /Ida \(línea llena\)/);
  assert.match(h, /Vuelta \(línea punteada\)/);
  assert.match(h, /Estaciones de servicio/);
  assert.match(h, /data-lf-est/);
  assert.match(h, /Abrir en Google Maps/, "la salida a Google Maps sigue");
});
test("el mapa guarda lo que hay que dibujar (variante de ida, de vuelta y la opcion con sus paradas)", () => {
  const ctx = app("ok");
  slot(ctx);
  const ok = run(ctx, "(()=>{const M=S.mapa[mapaKey(__o)];return !!(M.lfd&&M.lfd.vI&&M.lfd.vI.coords.length>=2&&M.lfd.o===__o);})()");
  assert.equal(ok, true);
});
test("el cargador pide Leaflet solo a este sitio (/vendor/leaflet/) y no deja la pagina esperando si falla", () => {
  // En este contexto todos los elementos son un unico proxy que recuerda lo ultimo que se le asigno.
  const ctx = montar();
  run(ctx, "S.lf.estado=''");
  run(ctx, "lfCargar()");
  assert.equal(run(ctx, "document.createElement('x').src"), "/vendor/leaflet/leaflet.js");
  assert.equal(run(ctx, "document.createElement('x').href"), "/vendor/leaflet/leaflet.css");
  assert.equal(run(ctx, "S.lf.estado"), "cargando");
  run(ctx, "document.createElement('x').onerror()");
  assert.equal(run(ctx, "S.lf.estado"), "no");
  run(ctx, "lfCargar()");
  assert.equal(run(ctx, "S.lf.estado"), "no", "no reintenta en bucle");
});
