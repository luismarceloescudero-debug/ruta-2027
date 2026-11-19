const test = require("node:test");
const assert = require("node:assert/strict");
const { cargar } = require("./cargar");

const { icsEsc, icsFold, viajeIcs } = cargar(["icsEsc", "icsFold", "viajeIcs"]);

test("viajeIcs arma un VEVENT de dia completo", () => {
  const t = { id: "t1", nombre: "Escapada a Bariloche", desde: "2027-02-12", hasta: "2027-02-15",
    total: "$ 120.000", salida: "CABA",
    alojamientos: [{ rol: "base", nombre: "Cabaña", localidad: "Bariloche", noches: 3 }],
    checklist: [{ ok: true, t: "Reservar cabaña" }, { ok: false, t: "Comprar viandas" }],
    itinerario: "Día 1: salida.\nDía 2: lago." };
  const ics = viajeIcs(t);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /VERSION:2\.0/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270212/);
  assert.match(ics, /DTEND;VALUE=DATE:20270216/, "hasta es exclusivo: un dia despues");
  assert.match(ics, /DTSTAMP:\d{8}T\d{6}Z/);
  assert.match(ics, /SUMMARY:Escapada a Bariloche/);
  assert.match(ics, /LOCATION:Bariloche/);
  assert.match(ics, /DESCRIPTION:Escapada armada en Ruta 2027\.\\n\\nTotal estimado/);
  assert.match(ics, /END:VEVENT\r\nEND:VCALENDAR\r\n$/);
});

test("viajeIcs sin desde o con fecha mal formada devuelve null", () => {
  assert.equal(viajeIcs(null), null);
  assert.equal(viajeIcs({}), null);
  assert.equal(viajeIcs({ desde: "no-fecha" }), null);
});

test("viajeIcs escapa resumen y ubicacion y usa la ubicacion de la base", () => {
  const ics = viajeIcs({ id: "x", nombre: "Cabaña, Río; Grande", desde: "2027-03-01",
    alojamientos: [{ rol: "base", localidad: "S.F. del Valle" }] });
  assert.match(ics, /SUMMARY:Cabaña\\, Río\\; Grande/);
  assert.match(ics, /LOCATION:S\.F\. del Valle/);
});

test("icsEsc escapa y icsFold dobla sin perder el original", () => {
  assert.equal(icsEsc("a\nb"), "a\\nb");
  assert.equal(icsEsc("a;b,c\\d"), "a\\;b\\,c\\\\d");
  const largo = "x".repeat(200);
  assert.ok(icsFold(largo).includes("\r\n "));
  assert.equal(icsFold(largo).replace(/\r\n /g, ""), largo);
});
