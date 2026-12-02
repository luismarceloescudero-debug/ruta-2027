// F9a — consultas de disponibilidad y cotizaciones (docs/specs/cuentas-reales.md, seccion 8). Funciones puras de src/nucleo.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { cargar } = require("./cargar.js");

const M = cargar(["armarConsulta", "puedeConsultar", "sinRespuesta", "cotizacionValida", "precioCotizado", "rangoFechasTxt", "CONSULTA_TOPE_DIA"]);
const PLAN = { desde: "2027-01-01", hasta: "2027-01-15", personas: 2 };
const LUGAR = { id: "p_1", nombre: "Cabañas El Pinar", localidad: "Merlo", provincia: "San Luis", contacto: { mail: "reservas@elpinar.example", wa: "+54 9 2656 12-3456", fuente: "https://elpinar.example/contacto", fecha: "2026-11-20" } };
const plano = (x) => JSON.parse(JSON.stringify(x));

test("rangoFechasTxt: mismo mes y meses distintos", () => {
  assert.equal(M.rangoFechasTxt("2027-01-01", "2027-01-15"), "del 1 al 15 de enero de 2027");
  assert.equal(M.rangoFechasTxt("2026-12-28", "2027-01-05"), "del 28 de diciembre de 2026 al 5 de enero de 2027");
  assert.equal(M.rangoFechasTxt("", "2027-01-05"), "");
});

test("armarConsulta: asunto, texto fijo con nombre del alojamiento y solo el nombre de pila", () => {
  const c = M.armarConsulta(LUGAR, PLAN, "Marcelo Escudero Pérez");
  assert.equal(c.asunto, "Consulta disponibilidad 1–15/01/2027, 2 personas");
  assert.match(c.texto, /^Hola, ¿cómo están\?/);
  assert.match(c.texto, /del 1 al 15 de enero de 2027/);
  assert.match(c.texto, /2 personas/);
  assert.match(c.texto, /Cabañas El Pinar/);
  assert.match(c.texto, /tarifa por noche, si incluye desayuno, el anticipo que piden y la política de cancelación/);
  assert.match(c.texto, /Marcelo$/);
  assert.doesNotMatch(c.texto, /Escudero|Pérez/);
});

test("armarConsulta: mailto y wa.me salen del contacto guardado; sin contacto no hay canal", () => {
  const c = M.armarConsulta(LUGAR, PLAN, "Marcelo");
  assert.ok(c.mail.startsWith("mailto:reservas@elpinar.example?subject="));
  assert.ok(c.mail.includes("&body="));
  assert.ok(!/[\n ]/.test(c.mail), "el enlace va codificado");
  assert.ok(c.wa.startsWith("https://wa.me/5492656123456?text="));
  const sin = M.armarConsulta({ nombre: "X" }, PLAN, "Marcelo");
  assert.equal(sin.mail, ""); assert.equal(sin.wa, "");
  const malo = M.armarConsulta({ nombre: "X", contacto: { mail: "no es mail", wa: "abc" } }, PLAN, "Marcelo");
  assert.equal(malo.mail, ""); assert.equal(malo.wa, "");
});

test("armarConsulta: un contacto no se deduce del dominio ni del nombre, y el mail no inyecta cabeceras", () => {
  const c = M.armarConsulta({ nombre: "Hotel Sol", link: "https://hotelsol.example", contacto: {} }, PLAN, "Marcelo");
  assert.equal(c.mail, ""); assert.equal(c.wa, "");
  const inj = M.armarConsulta({ nombre: "X", contacto: { mail: "a@b.example?bcc=otro@x.example" } }, PLAN, "Marcelo");
  assert.equal(inj.mail, "");
  const salto = M.armarConsulta({ nombre: "Hotel\r\nBcc: x@y.example", contacto: { mail: "a@b.example" } }, PLAN, "Mar\ncelo");
  assert.ok(!/%0D|%0A/i.test(salto.mail.split("&body=")[0]), "el asunto no lleva saltos de linea");
  assert.ok(!/\r|\n/.test(salto.texto.split("\n")[0]));
});

test("armarConsulta: sin fechas o sin personas no arma mensaje", () => {
  assert.equal(M.armarConsulta(LUGAR, { personas: 2 }, "M"), null);
  assert.equal(M.armarConsulta(LUGAR, { desde: "2027-01-01", hasta: "2027-01-15" }, "M"), null);
});

test("puedeConsultar: tope de 10 por dia, una por negocio y recordatorio a los 5 dias como maximo", () => {
  assert.equal(M.CONSULTA_TOPE_DIA, 10);
  const hoy = "2026-12-02";
  assert.deepEqual(plano(M.puedeConsultar([], LUGAR, "mail", hoy)), { ok: true, motivo: "" });
  const diez = Array.from({ length: 10 }, (_, i) => ({ lugar: "otro" + i, canal: "mail", fecha: hoy, estado: "enviada" }));
  assert.equal(M.puedeConsultar(diez, LUGAR, "mail", hoy).motivo, "tope_diario");
  assert.equal(M.puedeConsultar(diez.slice(0, 9), LUGAR, "mail", hoy).ok, true);
  const previa = [{ lugar: "p_1", canal: "mail", fecha: "2026-12-01", estado: "enviada" }];
  assert.equal(M.puedeConsultar(previa, LUGAR, "mail", hoy).motivo, "ya_consultado");
  assert.equal(M.puedeConsultar(previa, LUGAR, "mail", "2026-12-05").motivo, "ya_consultado");
  assert.equal(M.puedeConsultar(previa, LUGAR, "mail", "2026-12-05").ok, false);
  assert.equal(M.puedeConsultar(previa, LUGAR, "mail", "2026-12-06").ok, true, "a los 5 dias puede mandar el recordatorio");
  const conRec = [...previa, { lugar: "p_1", canal: "mail", fecha: "2026-12-06", estado: "recordatorio" }];
  assert.equal(M.puedeConsultar(conRec, LUGAR, "mail", "2026-12-20").motivo, "ya_consultado");
  const respondida = [{ lugar: "p_1", canal: "mail", fecha: "2026-11-01", estado: "respondida" }];
  assert.equal(M.puedeConsultar(respondida, LUGAR, "mail", hoy).ok, false);
});

test("puedeConsultar: sin contacto para ese canal no se puede, y entradas basura no rompen", () => {
  assert.equal(M.puedeConsultar([], { id: "x", contacto: {} }, "mail", "2026-12-02").motivo, "sin_contacto");
  assert.equal(M.puedeConsultar([], LUGAR, "wa", "2026-12-02").ok, true);
  assert.equal(M.puedeConsultar([null, 3, { fecha: 5 }], LUGAR, "mail", "2026-12-02").ok, true);
  assert.equal(M.puedeConsultar(null, LUGAR, "mail", "2026-12-02").ok, true);
});

test("sinRespuesta: a los 7 dias sin respuesta; con respuesta o antes de los 7, no", () => {
  const e = { lugar: "p_1", canal: "mail", fecha: "2026-12-01", estado: "enviada" };
  assert.equal(M.sinRespuesta([e], LUGAR, "2026-12-07"), false);
  assert.equal(M.sinRespuesta([e], LUGAR, "2026-12-08"), true);
  assert.equal(M.sinRespuesta([{ ...e, estado: "respondida" }], LUGAR, "2026-12-30"), false);
  assert.equal(M.sinRespuesta([], LUGAR, "2026-12-30"), false);
});

const COT = { v: 95000, cur: "ARS", desde: "2027-01-01", hasta: "2027-01-15", fecha: "2026-12-03", canal: "mail" };
test("cotizacionValida: acepta lo completo y descarta monto, moneda o fecha invalidos", () => {
  assert.deepEqual(plano(M.cotizacionValida(COT)), { tipo: "cotizacion", ...COT });
  for (const mal of [null, 5, {}, { ...COT, v: 0 }, { ...COT, v: -1 }, { ...COT, v: "x" }, { ...COT, cur: "EUR" }, { ...COT, fecha: "mañana" }, { ...COT, fecha: "" }, { ...COT, desde: "2027-01-20", hasta: "2027-01-02" }]) {
    assert.equal(M.cotizacionValida(mal), null, JSON.stringify(mal));
  }
});

const R = { usd: 1605, clp: 1.7, brl: 280, uyu: 40, nafta: 1700 };
test("precioCotizado: manda sobre el precio publicado, en pesos por noche del grupo, sin multiplicar por personas", () => {
  const p = { id: "p_1", tipo: "alojamiento", precio: "$ 30.000 por noche", precioFecha: "2026-11-01", cotizacion: COT };
  const c = M.precioCotizado(p, R, 2, { desde: "2027-01-01", hasta: "2027-01-15" });
  assert.equal(c.v, 95000); assert.equal(c.cot, true); assert.equal(c.fp, "2026-12-03");
  const usd = M.precioCotizado({ ...p, cotizacion: { ...COT, v: 60, cur: "USD" } }, R, 4, null);
  assert.equal(usd.v, 60 * 1605);
});

test("precioCotizado: si no cubre las fechas del viaje o no es un alojamiento, no se usa", () => {
  const p = { id: "p_1", tipo: "alojamiento", cotizacion: { ...COT, desde: "2027-01-01", hasta: "2027-01-07" } };
  assert.equal(M.precioCotizado(p, R, 2, { desde: "2027-01-01", hasta: "2027-01-15" }), null);
  assert.ok(M.precioCotizado(p, R, 2, { desde: "2027-01-02", hasta: "2027-01-06" }));
  assert.equal(M.precioCotizado({ ...p, tipo: "actividad" }, R, 2, null), null);
  assert.equal(M.precioCotizado({ id: "p_2", tipo: "alojamiento" }, R, 2, null), null);
});

