const test = require("node:test");
const assert = require("node:assert/strict");
const { cargar } = require("./cargar.js");

// evaluar() usa S (estado global) y estas dependencias de primer nivel.
// Con places vacio el flujo solo llega al chequeo de geo, sin pisar baseList/hav/ruta.
const S = { plan: {}, places: [], geo: { map: {} } };
const F = cargar(["rangoDeFilas", "veredictoDe", "topeDe", "incertFila", "INCERT", "prmDe", "litrosViaje", "peajeDe", "precioGuardado", "precioCotizado", "cotizacionValida", "isoOk", "ipcFactor", "fechaMs", "semaforo", "peorSem", "DIA_MS", "iso", "aARS", "leerMonto", "PRECIO_PERSONA", "VEL_AUTO", "costoViaje", "COSTO_KM", "PRM_FECHA", "cent", "precioNoche", "ruta", "hav", "PASOS", "geoGet", "geoK", "paisDe", "evaluar", "prm", "PRM_DEF", "nights", "parse", "oKey", "norm", "baseList"], { S });

const desde = "2027-03-24", hasta = "2027-03-28", salida = "Merlo, San Luis";
function reiniciar(geoOrigen) {
  S.plan = { salida, desde, hasta, prm: {} };
  S.places = [];
  S.geo.map = { ["o|" + F.norm(salida)]: geoOrigen };
}

test("evaluar: origen no ubicable [null,null,...,\"x\"] pide geo, no calcula desde (0,0)", () => {
  reiniciar([null, null, "", "x"]);
  const e = F.evaluar();
  assert.equal(e.estado, "geo");
  assert.equal(e.sinGeo, 1);
});

test("evaluar: origen con coordenadas reales no queda atrapado en el estado geo", () => {
  reiniciar([-32.89, -68.83, "Argentina", "loc"]);
  assert.equal(F.evaluar().estado, "ok");
});

test("evaluar: origen en el formato viejo (3 elementos, sin etiqueta) sigue valiendo", () => {
  reiniciar([-32.89, -68.83, "Argentina"]);
  assert.equal(F.evaluar().estado, "ok");
});
