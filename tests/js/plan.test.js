const test = require("node:test");
const assert = require("node:assert/strict");
const { cargar } = require("./cargar.js");

const BASE = ["litrosViaje", "peajeDe", "precioGuardado", "precioCotizado", "cotizacionValida", "isoOk", "ipcFactor", "fechaMs", "semaforo", "peorSem", "DIA_MS", "iso", "leerMonto", "PRECIO_PERSONA", "aMoneda", "VEL_AUTO", "costoViaje", "COSTO_KM", "PRM_FECHA", "cent", "parse", "nights", "mesesDe", "hav", "aARS", "norm", "PASOS", "ruta", "precioNoche", "PRM_DEF", "FINDES"];
const R = { ...cargar(["PRM_DEF"]).PRM_DEF };

test("ruta: sin cruce usa linea recta x1,25; con Chile elige el paso mas corto", () => {
  const F = cargar(BASE);
  const mendoza = [-32.89, -68.83], santiago = [-33.45, -70.67];
  assert.equal(Math.round(F.ruta(mendoza, [-32.89, -68.0], false).km), Math.round(F.hav(mendoza, [-32.89, -68.0]) * 1.25));
  const r = F.ruta(mendoza, santiago, true);
  assert.equal(r.paso, "Cristo Redentor");
  assert.ok(r.km > F.hav(mendoza, santiago) * 1.25);
});

test("precioNoche lee precios de reels en distintos formatos", () => {
  const F = cargar(BASE);
  const aloj = (precio, extra = {}) => ({ tipo: "alojamiento", precio, ...extra });
  assert.equal(F.precioNoche(aloj("$85.000 la noche"), R, 2), 85000);
  assert.equal(F.precioNoche(aloj("USD 60 por noche"), R, 2), 60 * R.usd);
  assert.equal(F.precioNoche(aloj("$30.000 por persona"), R, 3), 90000);
  assert.equal(F.precioNoche(aloj("$700.000 la semana"), R, 2), 100000);
  assert.equal(F.precioNoche(aloj("$85.000"), R, 4), 170000, "4 personas = 2 habitaciones");
  assert.equal(F.precioNoche(aloj("$85.000", { tipo: "gastronomia" }), R, 2), null);
  assert.equal(F.precioNoche(aloj("gratis"), R, 2), null);
  assert.equal(F.precioNoche(aloj("$500"), R, 2), null, "precio irreal se descarta");
});

test("alertas: paso en invierno es aviso alto y el finde largo se avisa", () => {
  const F = cargar([...BASE, "PASOS_URL", "alertas"], { Date });
  const inv = F.alertas({ lat: -33.45, lng: -70.67, pais: "Chile", nombre: "Santiago", desde: "2027-07-09", hasta: "2027-07-11", pasos: ["Cristo Redentor"], horasIda: 6 });
  assert.equal(inv[0][0], "alto");
  assert.match(inv[0][1], /Cristo Redentor/);
  assert.ok(inv.some((a) => /9 de Julio/.test(a[1])));
  const ver = F.alertas({ lat: -32.89, lng: -68.83, pais: "Argentina", nombre: "Mendoza", desde: "2027-10-20", hasta: "2027-10-22", pasos: [] });
  assert.ok(!ver.some((a) => a[0] === "alto"), "octubre en Mendoza sin cruce: nada alto");
});

test("evaluar arma bases, respeta el tope y ordena por lo que rinde", () => {
  const places = [
    { id: "a", tipo: "alojamiento", nombre: "Cabaña", localidad: "Uspallata", provincia: "Mendoza", region: "Cuyo", precio: "$80.000 la noche" },
    { id: "b", tipo: "naturaleza", nombre: "Cerro", localidad: "Uspallata", provincia: "Mendoza", region: "Cuyo" },
    { id: "c", tipo: "alojamiento", nombre: "Hotel", localidad: "Bariloche", provincia: "Río Negro", region: "Patagonia", precio: "$150.000" },
  ];
  const geo = { map: {} };
  const S = { places, geo, plan: { salida: "Mendoza", desde: "2027-04-02", hasta: "2027-04-04", monto: 1500000, moneda: "ARS", modo: "max",
    transporte: "auto", horas: 7, personas: 2, paises: ["Argentina"], zonas: [], excl: [], nivel: 0, prm: null } };
  const F = cargar(["rangoDeFilas", "veredictoDe", "topeDe", "incertFila", "INCERT", "prmDe", ...BASE, "AR_REG", "PAISES", "geoK", "geoGet", "oKey", "prm", "paisDe", "zonaDe", "zonaKey", "subDe",
    "enZonas", "excluido", "baseList", "evaluar"], { S });
  geo.map[F.oKey()] = [-32.89, -68.83, "Argentina"];
  geo.map[F.geoK("Uspallata", "Mendoza", "Cuyo")] = [-32.59, -69.35, "Argentina", "loc"];
  geo.map[F.geoK("Bariloche", "Río Negro", "Patagonia")] = [-41.13, -71.31, "Argentina", "loc"];
  const E = F.evaluar();
  assert.equal(E.estado, "ok");
  assert.equal(E.total, 2);
  const usp = E.viables.find((x) => /Uspallata/.test(x.nombre));
  assert.ok(usp, "Uspallata es viable en un finde de 2 noches");
  assert.equal(usp.fuente, "reel");
  assert.ok(usp.entra && usp.total <= 1500000);
  assert.equal(E.viables[0], usp, "la base cercana rinde mas que Bariloche en 2 noches");
  assert.ok(E.descartados >= 1 || !E.viables.find((x) => /Bariloche/.test(x.nombre)).entra, "Bariloche no rinde en 2 noches");
});

test("evaluar pide datos cuando faltan salida o fechas", () => {
  const S = { places: [], geo: { map: {} }, plan: { salida: "", desde: "", hasta: "", prm: null } };
  const F = cargar(["rangoDeFilas", "veredictoDe", "topeDe", "incertFila", "INCERT", "prmDe", ...BASE, "geoK", "oKey", "prm", "evaluar"], { S });
  assert.equal(F.evaluar().estado, "faltan");
});

test("alertas: el pronóstico busca la localidad con provincia y país (no «Santa Rosa» suelta)", () => {
  const hoy = new Date(), d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 3);
  const f = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const F = cargar([...BASE, "PASOS_URL", "alertas", "enc"], { Date });
  const A = F.alertas({ lat: -36.62, lng: -64.29, pais: "Argentina", nombre: "Santa Rosa", q: "Santa Rosa, La Pampa, Argentina", desde: f, hasta: f, pasos: [] });
  const link = A.map((a) => a[3]).find((u) => /pron%C3%B3stico/.test(u || ""));
  assert.ok(link, "hay link de pronóstico");
  assert.match(link, /Santa%20Rosa%2C%20La%20Pampa%2C%20Argentina/);
});
