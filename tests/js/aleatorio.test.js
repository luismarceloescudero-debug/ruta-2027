// Viajes al azar con fast-check: complementa la enumeración de combinaciones.test.js con
// recorridos, costos y parámetros que nadie pensó (cualquier punto de Argentina, paradas, montos, textos).
// Si una propiedad falla, fast-check achica el caso hasta el mínimo y lo muestra con su semilla.
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { cargar } = require("./cargar.js");

const M = cargar(["COSTO_KM", "ajusteViaje", "hTramo", "kmCreible", "aplicarRuta", "totFilas", "restaurarIA", "guardarIA", "baseIA", "iaDe", "clon", "RUTA_IA", "alojDeRuta",
  "variantesRuta", "varianteChile", "pasosChile", "viaChile", "nochesEnRuta", "puntoEnFrac", "nochesLinea", "notaRutaTxt",
  "nombreSent", "osrmRuta", "kmTramo", "hav", "PASOS", "okPt", "PRM_DEF", "esPasoAl", "idxBase", "lugarNoche"], {});
const r = M.PRM_DEF;
const plano = (x) => JSON.parse(JSON.stringify(x));
const RUNS = +process.env.FC_RUNS || 1500;

// ---------- Generadores ----------
const punto = fc.record({ lat: fc.double({ min: -54.8, max: -22, noNaN: true }), lng: fc.double({ min: -73.5, max: -53.7, noNaN: true }) });
const nombre = fc.oneof(fc.constantFrom("Mendoza", "Neuquén", "Temuco, Chile", "Bariloche", "Villa Traful", ""), // Un lugar que se llama literalmente «NaN», «undefined» o «null» no es una fuga de la app (la app muestra el nombre que le dieron) pero el chequeo `sano`
  // busca esas palabras en los textos para detectar numeros rotos: se excluyen de los NOMBRES generados. fast-check lo encontro tras ~90.000 casos (semilla 774188925).
  fc.string({ maxLength: 20 }).filter((t) => !/undefined|NaN|\bnull\b/.test(t)));
const parada = fc.record({ p: punto, lugar: nombre, km: fc.option(fc.integer({ min: 0, max: 2000 }), { nil: undefined }), horas: fc.option(fc.oneof(fc.constant(0), fc.double({ min: 0.1, max: 30, noNaN: true })), { nil: undefined }) });
const monto = fc.oneof(fc.integer({ min: 0, max: 50_000_000 }), fc.double({ min: 0, max: 5_000_000, noNaN: true }));
const lineaCosto = fc.record({
  concepto: fc.oneof(fc.constantFrom("Alojamiento base", "Comidas", "Combustible", "Noche de paso en Neuquén", "2 noches de paso", "Noche de paso (3)", "Excursiones"), fc.string({ minLength: 1, maxLength: 30 })),
  monto,
});
const viaje = fc.record({
  ida: fc.array(parada, { minLength: 2, maxLength: 5 }),
  conVuelta: fc.boolean(),
  costos: fc.array(lineaCosto, { maxLength: 8 }),
  aloj: fc.constantFrom("sin", "basePrecio", "baseSinPrecio", "conPasos"),
  nBase: fc.integer({ min: 0, max: 14 }),
  moneda: fc.constantFrom("ARS", "USD"),
  P: fc.record({
    transporte: fc.constantFrom("auto", "micro", "avion", "", undefined),
    horas: fc.oneof(fc.integer({ min: -3, max: 30 }), fc.constantFrom(NaN, "7", "", null, undefined, Infinity)),
    personas: fc.oneof(fc.integer({ min: 0, max: 20 }), fc.constantFrom(NaN, "3", null)),
    monto: fc.integer({ min: 0, max: 20_000_000 }),
    modo: fc.constantFrom("max", "aprox"),
  }),
  selI: fc.nat(), selV: fc.nat(), conReal: fc.boolean(),
});

function armar(v) {
  const ida = v.ida.map((x, i, a) => {
    const q = { lugar: x.lugar || "Lugar " + i, lat: x.p.lat, lng: x.p.lng, tipo: i === 0 ? "salida" : i === a.length - 1 ? "base" : "paso" };
    if (i && x.km !== undefined) q.km = x.km;
    if (i && x.horas !== undefined) q.horas = x.horas;
    return q;
  });
  const o = { moneda: v.moneda, costos: v.costos.map((c) => ({ ...c })), ruta: { ida }, entra: true };
  if (v.conVuelta) o.ruta.vuelta = ida.slice().reverse().map((p, i, a) => ({ ...p, tipo: i === 0 ? "salida" : i === a.length - 1 ? "llegada" : "paso" }));
  o.total = o.costos.reduce((s, c) => s + c.monto, 0);
  if (v.aloj !== "sin") {
    const base = { rol: "base", nombre: "Cabaña", localidad: ida[ida.length - 1].lugar, noches: v.nBase };
    if (v.aloj !== "baseSinPrecio") base.precio_noche = 90000;
    o.alojamientos = (v.aloj === "conPasos" ? ida.filter((p) => p.tipo === "paso").map((p) => ({ rol: "paso", nombre: "Noche de paso", localidad: p.lugar, noches: 1, precio_noche: 60000 })) : []).concat([base]);
  }
  return o;
}

function osrm(coords) {
  const legs = [], co = [];
  for (let i = 1; i < coords.length; i++) { const d = M.hav(coords[i - 1], coords[i]) * 1.3; legs.push({ distance: d * 1000, duration: (d / 70) * 3600 }); co.push([coords[i - 1][1], coords[i - 1][0]]); }
  co.push([coords[coords.length - 1][1], coords[coords.length - 1][0]]);
  return M.osrmRuta({ routes: [{ distance: legs.reduce((s, l) => s + l.distance, 0), duration: legs.reduce((s, l) => s + l.duration, 0), legs, geometry: { coordinates: co } }] });
}

function opciones(ida) {
  const pts = ida.map((p) => [p.lat, p.lng]), o = pts[0], d = pts[pts.length - 1];
  const vs = M.variantesRuta(pts) || [], out = vs.filter((v) => v.id !== "chile");
  if (vs.some((v) => v.id === "chile")) { const pc = M.pasosChile(o, d); pc.sal.forEach((s) => pc.ent.forEach((e) => { const v = M.varianteChile(o, d, s, e); if (v) out.push(v); })); }
  return { vs, out };
}

const sano = (t) => typeof t === "string" && t.trim() && !/undefined|NaN|\bnull\b/.test(t);

test("viajes al azar: el presupuesto siempre cuadra, sin excepciones y vuelve exacto a lo de la IA", () => {
  let conCambio = 0, chile = 0;
  fc.assert(fc.property(viaje, (v) => {
    const o = armar(v), orig = plano(o);
    const { vs, out } = opciones(o.ruta.ida);
    if (!out.length) return true;
    const vI = out[v.selI % out.length], vV = out[v.selV % out.length];
    const real = v.conReal ? Object.fromEntries(vs.concat(out).map((x) => [x.key || x.id, osrm(x.coords)])) : null;
    const a = M.ajusteViaje(o, vI, vV, v.P, r, real);
    assert.deepStrictEqual(plano(o), orig, "ajusteViaje no debe tocar la opción");
    if (vI.id === "principal" && vV.id === "principal") { assert.strictEqual(a, null); return true; }
    assert.ok(a, "selección distinta de principal da ajuste");
    conCambio++; if (vI.id === "chile" || vV.id === "chile") chile++;

    // total = suma exacta; todo finito y con texto sano
    assert.strictEqual(a.total, a.costos.reduce((s, c) => s + c.monto, 0));
    a.costos.forEach((c) => { assert.ok(Number.isFinite(c.monto), "monto " + c.concepto); assert.ok(sano(c.concepto) || orig.costos.some((x) => x.concepto === c.concepto), "concepto " + c.concepto); });
    // cada noche de paso tiene su línea; frontera a lo sumo una vez
    const largo = o.ruta.ida.slice(1).reduce((x, p, i) => x + M.kmTramo(o.ruta.ida[i], p), 0);
    const pasos = a.ida.paradas.concat(a.vuelta.paradas).filter((p) => p.tipo === "paso");
    assert.strictEqual(a.costos.filter((c) => /^Noche de paso \(/.test(c.concepto)).length, pasos.length);
    assert.ok(a.costos.filter((c) => /Cruce de frontera/.test(c.concepto)).length <= 1);
    // paradas con coordenadas y tramos positivos en los sentidos recalculados
    [[a.ida, vI], [a.vuelta, vV]].forEach(([s, sel]) => {
      assert.ok(Number.isFinite(s.km) && s.km >= 0 && Number.isFinite(s.horas) && s.horas >= 0, "km/horas del sentido");
      if (largo > 5) assert.ok(s.km > 0 && s.horas > 0, "un viaje con distancia no puede dar 0 km");
      s.paradas.forEach((p, i) => {
        assert.ok(Number.isFinite(p.lat) && Number.isFinite(p.lng), "coordenadas");
        if (i && sel.id !== "principal" && largo > 5) assert.ok(p.km > 0 && p.horas > 0, `tramo ${i} ${p.lugar} km=${p.km} h=${p.horas}`);
      });
    });
    assert.ok(a.hmax >= 4 && a.hmax <= 12);

    // aplicar y volver: exacto a lo de la IA; el total guardado es la suma de las filas mostradas
    const o2 = armar(v);
    M.guardarIA(o2); M.aplicarRuta(o2, a, v.P, false, M.notaRutaTxt(vI, vV), false);
    assert.strictEqual(o2.total, M.totFilas(o2.costos, o2.total));
    assert.strictEqual(typeof o2.entra, "boolean");
    if (a.noEntra) assert.strictEqual(o2.entra, false);
    M.restaurarIA(o2);
    assert.deepStrictEqual(plano(o2), orig);
    return true;
  }), { numRuns: RUNS, ...(process.env.FC_SEED ? { seed: +process.env.FC_SEED, path: process.env.FC_PATH, endOnFailure: true } : {}) }); // FC_SEED y FC_PATH reproducen un contraejemplo
  assert.ok(conCambio > RUNS / 4, "casos con ruta cambiada: " + conCambio);
  assert.ok(chile > RUNS / 20, "casos por Chile: " + chile);
});
