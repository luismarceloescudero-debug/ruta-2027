const test = require("node:test");
const assert = require("node:assert/strict");
const { cargar } = require("./cargar.js");

const F = cargar(["parse", "nights", "mesesDe", "hav", "aARS", "FERIADOS", "FINDES"]);

test("nights cuenta noches entre fechas", () => {
  assert.equal(F.nights("2027-03-24", "2027-03-28"), 4);
  assert.equal(F.nights("", "2027-03-28"), 0);
});

test("mesesDe cubre los meses del viaje", () => {
  assert.deepEqual([...F.mesesDe("2027-06-28", "2027-07-02")].sort((a, b) => a - b), [6, 7]);
  assert.equal(F.mesesDe("", "").size, 0);
});

test("hav da distancias razonables", () => {
  const mendoza = [-32.89, -68.83], santiago = [-33.45, -70.67];
  const km = F.hav(mendoza, santiago);
  assert.ok(km > 170 && km < 190, `Mendoza-Santiago en linea recta: ${km}`);
  assert.equal(F.hav(mendoza, mendoza), 0);
});

test("aARS convierte con las cotizaciones dadas", () => {
  const r = { usd: 1000, clp: 2, brl: 200, uyu: 30 };
  assert.equal(F.aARS(10, "USD", r), 10000);
  assert.equal(F.aARS(10, "ARS", r), 10);
  assert.equal(F.aARS(10, "CLP", r), 20);
});

test("feriados 2027: fechas validas, del año y ordenadas", () => {
  let prev = "";
  for (const [d, nombre, t] of F.FERIADOS) {
    assert.match(d, /^2027-\d\d-\d\d$/, nombre);
    assert.ok(!isNaN(F.parse(d)), nombre);
    assert.ok(["f", "n", "c"].includes(t), nombre);
    assert.ok(d > prev, `orden en ${d}`);
    prev = d;
  }
});

test("Carnaval y Semana Santa siguen a la Pascua 2027 (28/3)", () => {
  const dias = Object.fromEntries(F.FERIADOS.map(([d, n]) => [d, n]));
  assert.match(dias["2027-02-08"], /Carnaval/);
  assert.match(dias["2027-02-09"], /Carnaval/);
  assert.match(dias["2027-03-26"], /Viernes Santo/);
});

test("cada finde largo empieza antes de terminar y cae en 2027", () => {
  for (const [a, b, n] of F.FINDES) {
    assert.ok(F.nights(a, b) >= 2, n);
    assert.ok(a.startsWith("2027") && b.startsWith("2027"), n);
  }
});
