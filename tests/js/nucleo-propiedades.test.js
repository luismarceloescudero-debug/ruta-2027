// Propiedades de las cuentas del nucleo con datos inventados de la misma forma que los reales (los reales viven en privado/, nunca aca).
const test = require("node:test");
const assert = require("node:assert/strict");
const fc = require("fast-check");
const N = require("../../src/nucleo.js");

const R = { ...N.PRM_DEF };
const dest = fc.record({ km: fc.option(fc.integer({ min: 0, max: 400000 }).map(x => x / 100), { nil: null }), pais: fc.constantFrom("Argentina", "Chile", "Brasil"), cruza: fc.boolean(),
  nochesDest: fc.integer({ min: 0, max: 20 }), nochesPaso: fc.integer({ min: 0, max: 3 }), precioNoche: fc.option(fc.integer({ min: 8000, max: 3e6 }), { nil: null }), acts: fc.option(fc.integer({ min: 0, max: 5e5 }), { nil: null }) });
const plan = fc.record({ transporte: fc.constantFrom("auto", "micro", "avion"), pers: fc.integer({ min: 1, max: 8 }), noches: fc.integer({ min: 0, max: 20 }) });

test("costoViaje: el total es la suma de sus filas, sin NaN ni negativos", () => {
  fc.assert(fc.property(plan, dest, (p, d) => {
    const c = N.costoViaje(p, d, R);
    assert.equal(c.centavos, c.filas.reduce((a, f) => a + f.centavos, 0));
    assert.equal(c.total, c.centavos / 100);
    assert.ok(Number.isFinite(c.total) && c.total >= 0);
    c.filas.forEach(f => assert.ok(Number.isInteger(f.centavos) && f.centavos > 0));
  }), { numRuns: 500 });
});

test("rangoDeFilas: minimo <= probable <= maximo y el probable es la suma de las filas", () => {
  const fila = fc.record({ rubro: fc.constantFrom("nafta", "alojamiento", "comida", "actividades", "otro"), origen: fc.constantFrom("supuesto", "guardado", "web", "ia"), sem: fc.constantFrom("rojo", "verde"), centavos: fc.integer({ min: 1, max: 5e8 }) });
  fc.assert(fc.property(fc.array(fila, { minLength: 1, maxLength: 9 }), fs => {
    const suma = fs.reduce((a, f) => a + f.centavos, 0) / 100, r = N.rangoDeFilas(fs.map(f => ({ ...f })));
    assert.ok(r.min <= r.prob + 1e-6 && r.prob <= r.max + 1e-6, JSON.stringify(r));
    assert.ok(Math.abs(r.prob - suma) < 1e-6 * Math.max(1, suma));
    assert.ok([r.min, r.prob, r.max].every(Number.isFinite) && r.min >= 0);
  }), { numRuns: 500 });
});

test("precioNoche y aMoneda: nunca NaN; el precio por noche es null o esta en el rango creible", () => {
  const txt = fc.oneof(fc.constant(""), fc.string({ maxLength: 40 }), fc.integer({ min: 1, max: 900000 }).map(n => `$${n} por persona`), fc.integer({ min: 1, max: 900 }).map(n => `USD ${n} la noche`));
  fc.assert(fc.property(txt, fc.integer({ min: 1, max: 8 }), (precio, pers) => {
    const v = N.precioNoche({ tipo: "alojamiento", precio, region: "Cuyo" }, R, pers);
    assert.ok(v === null || (Number.isFinite(v) && v >= 8000 && v <= 3e6), String(v));
  }), { numRuns: 1000 });
  fc.assert(fc.property(fc.integer({ min: 0, max: 5e7 }).map(c => c / 100), fc.constantFrom("ARS", "USD", "CLP", "BRL", "UYU"), fc.constantFrom("ARS", "USD", "CLP", "BRL", "UYU"),
    (v, de, a) => { const x = N.aMoneda(v, de, a, R); assert.ok(Number.isFinite(x) && x >= 0); }), { numRuns: 500 });
});
