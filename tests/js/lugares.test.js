// Búsquedas que caían en otra ciudad u otro país (Santa Rosa, La Pampa → California). Spec: docs/specs/fix-lugares.md
const test = require("node:test");
const assert = require("node:assert/strict");
const { cargar } = require("./cargar.js");
const j = (x) => JSON.parse(JSON.stringify(x)); // los objetos vienen de otro contexto (vm)

const L = cargar(["lugarQ", "PAIS_RE", "paisDe_", "busquedaAloj", "AL_FILTRO", "enc", "llOk", "coordsAloj", "norm", "geoK", "geoGet",
  "nombreNominatim", "gmDir", "gmDirLL", "llTxt", "okPt", "fechasAloj", "esPasoAl", "alojDeRuta", "clon", "idxBase", "parse", "iso"],
  { S: { places: [{ id: "p1", localidad: "Merlo", provincia: "San Luis", region: "Cuyo" }],
         geo: { map: { "merlo|san luis|cuyo": [-32.34, -65.01, "Argentina", "loc"], "san rafael|mendoza|cuyo": [-34.61, -68.33, "Argentina", "loc"] } } } });

test("lugarQ: conserva provincia y suma Argentina solo si falta el país", () => {
  assert.equal(L.lugarQ("Santa Rosa, La Pampa"), "Santa Rosa, La Pampa, Argentina");
  assert.equal(L.lugarQ("  Santa Rosa , La Pampa "), "Santa Rosa, La Pampa, Argentina");
  assert.equal(L.lugarQ("Temuco, Araucanía, Chile"), "Temuco, Araucanía, Chile");
  assert.equal(L.lugarQ("Colonia del Sacramento, Uruguay"), "Colonia del Sacramento, Uruguay");
  assert.equal(L.lugarQ("Florianópolis, Brasil"), "Florianópolis, Brasil");
  assert.equal(L.lugarQ(""), "");
});

test("paisDe_: país del texto o Argentina", () => {
  assert.equal(L.paisDe_("Santa Rosa, La Pampa"), "Argentina");
  assert.equal(L.paisDe_("Puerto Varas, Los Lagos, Chile"), "Chile");
  assert.equal(L.paisDe_("Asunción, Paraguay"), "Paraguay");
});

test("busquedaAloj: con coordenadas, Booking por latitud/longitud y Airbnb por caja del mapa", () => {
  const r = L.busquedaAloj({ loc: "Santa Rosa, La Pampa", ll: [-36.6203, -64.2906], pers: 2, nivel: 1 });
  assert.match(r.booking, /ss=Santa%20Rosa%2C%20La%20Pampa%2C%20Argentina/);
  assert.match(r.booking, /&latitude=-36\.6203&longitude=-64\.2906&dest_type=latlong/);
  assert.match(r.airbnb, /ne_lat=-36\.5203&ne_lng=-64\.1906&sw_lat=-36\.7203&sw_lng=-64\.3906&search_by_map=true/);
});

test("busquedaAloj: sin coordenadas no inventa ninguna y un lugar de Chile no recibe «, Argentina»", () => {
  const r = L.busquedaAloj({ loc: "Temuco, Araucanía, Chile", pers: 2, nivel: 0 });
  assert.doesNotMatch(r.booking, /latitude|Argentina/);
  assert.doesNotMatch(r.airbnb, /ne_lat/);
  assert.match(r.booking, /ss=Temuco%2C%20Araucan%C3%ADa%2C%20Chile/);
  const malo = L.busquedaAloj({ loc: "Santa Rosa", ll: [0, 0], pers: 2 });
  assert.doesNotMatch(malo.booking, /latitude/);
});

test("coordsAloj: de la fila, del lugar guardado o de la caché de ubicaciones", () => {
  assert.deepEqual(j(L.coordsAloj({ localidad: "Santa Rosa, La Pampa", lat: -36.62, lng: -64.29 })), [-36.62, -64.29]);
  assert.deepEqual(j(L.coordsAloj({ id: "p1", localidad: "Merlo, San Luis" })), [-32.34, -65.01]);
  assert.deepEqual(j(L.coordsAloj({ localidad: "San Rafael, Mendoza" })), [-34.61, -68.33]);
  assert.equal(L.coordsAloj({ localidad: "Santa Rosa" }), null);
  assert.equal(L.coordsAloj({ localidad: "Noche de paso, km 420 desde Mendoza" }), null);
});

test("alojDeRuta: cada noche de paso lleva las coordenadas de su parada", () => {
  const al = [{ rol: "base", nombre: "Cabaña", localidad: "Villa Traful, Neuquén", noches: 5 }];
  const a = { nochesBase: null, pPaso: 1000,
    ida: { paradas: [{ tipo: "salida" }, { tipo: "paso", lugar: "Santa Rosa, La Pampa", lat: -36.62, lng: -64.29 }, { tipo: "base" }] },
    vuelta: { paradas: [{ tipo: "salida" }, { tipo: "paso", lugar: "Noche de paso, km 500 desde Villa Traful", lat: -37.1, lng: -66.2 }, { tipo: "llegada" }] } };
  const r = L.alojDeRuta(al, a);
  assert.equal(r[0].lat, -36.62); assert.equal(r[0].lng, -64.29);
  assert.equal(r[2].lat, -37.1); assert.equal(r[2].lng, -66.2);
  assert.equal(r[1].lat, undefined);
});

test("nombreNominatim: suma el país cuando no es Argentina", () => {
  assert.equal(L.nombreNominatim({ address: { city: "Temuco", state: "Región de la Araucanía", country: "Chile" } }), "Temuco, Región de la Araucanía, Chile");
  assert.equal(L.nombreNominatim({ address: { city: "Santa Rosa", state: "La Pampa", country: "Argentina" } }), "Santa Rosa, La Pampa");
  assert.equal(L.nombreNominatim({ address: { town: "Municipio de Malargüe", state: "Mendoza" } }), "Malargüe, Mendoza");
  assert.equal(L.nombreNominatim({}), "");
});

test("gmDir: usa coordenadas si todas las paradas las tienen; si no, nombres con país", () => {
  const conLL = L.gmDir([{ lugar: "Mendoza", lat: -32.89, lng: -68.84 }, { lugar: "Noche de paso, km 420 desde Mendoza", lat: -35.1, lng: -66.3 }, { lugar: "Santa Rosa, La Pampa", lat: -36.62, lng: -64.29 }]);
  assert.match(conLL, /origin=-32\.89000,-68\.84000&destination=-36\.62000,-64\.29000&waypoints=-35\.10000%2C-66\.30000/);
  assert.doesNotMatch(conLL, /Noche/);
  const sinLL = L.gmDir([{ lugar: "Mendoza, Mendoza" }, { lugar: "Santa Rosa, La Pampa" }]);
  assert.match(sinLL, /destination=Santa%20Rosa%2C%20La%20Pampa%2C%20Argentina/);
});

test("fechasAloj: orden de viaje (paso ida, base, paso vuelta) aunque la IA las liste en otro orden", () => {
  const A = [
    { rol: "base", nombre: "Cabaña", noches: 3 },
    { rol: "paso", nombre: "Noche de paso (ida)", noches: 1 },
    { rol: "paso", nombre: "Noche de paso (vuelta)", noches: 1 },
  ];
  const f = L.fechasAloj(A, "2027-01-01");
  assert.deepEqual(j(f[1]), { ci: "2027-01-01", co: "2027-01-02" });
  assert.deepEqual(j(f[0]), { ci: "2027-01-02", co: "2027-01-05" });
  assert.deepEqual(j(f[2]), { ci: "2027-01-05", co: "2027-01-06" });
});

test("fechasAloj: 0 noches no pide fechas y sin fecha de salida no hay fechas", () => {
  const f = L.fechasAloj([{ rol: "paso", nombre: "Noche de paso (ida)", noches: 1 }, { rol: "base", noches: 0 }], "2027-01-01");
  assert.deepEqual(j(f[1]), { ci: "", co: "" });
  assert.deepEqual(j(L.fechasAloj([{ rol: "base", noches: 2 }], "")), [{ ci: "", co: "" }]);
});

test("paradasHTML: cada parada abre Google Maps con provincia y país, y la noche sin nombre por coordenadas", () => {
  const P = cargar(["paradasHTML", "TIPO_PARADA", "gmSearch", "enc", "lugarQ", "PAIS_RE", "norm", "okPt", "llTxt"], { esc: (v) => String(v ?? "") });
  const h = P.paradasHTML([{ lugar: "Santa Rosa, La Pampa", lat: -36.62, lng: -64.29, tipo: "salida" },
    { lugar: "Noche de paso, km 420 desde Santa Rosa", lat: -37.5, lng: -66.1, tipo: "paso", km: 420, horas: 5 }]);
  assert.match(h, /query=Santa%20Rosa%2C%20La%20Pampa%2C%20Argentina/);
  assert.match(h, /query=-37\.50000%2C-66\.10000/);
  assert.doesNotMatch(h, /query=Noche/);
});

// M1a: «Ver reel» a la vista. Spec: docs/specs/m1a-reel-a-la-vista.md
const M1 = cargar(["esc", "safeUrl", "reelUrl", "reelEtq", "TIPOS", "ESTADOS", "COLOR", "rowHTML"]);
const sinAnidar = (h) => !/<button[^>]*>(?:(?!<\/button>)[\s\S])*<a[\s>]/.test(h);

test("M1a: reelUrl usa el link por safeUrl y reconstruye ig_<codigo> si falta", () => {
  assert.equal(M1.reelUrl({ id: "p1", link: "https://www.instagram.com/reel/AbC_1-x/" }), "https://www.instagram.com/reel/AbC_1-x/");
  assert.equal(M1.reelUrl({ id: "ig_AbC_1-x", link: "" }), "https://www.instagram.com/reel/AbC_1-x/");
  assert.equal(M1.reelUrl({ id: "ig_AbC", link: "http://instagram.com/reel/AbC/" }), "https://www.instagram.com/reel/AbC/");
  assert.equal(M1.reelUrl({ id: "p1", link: "" }), "");
  assert.equal(M1.reelUrl({ id: "p1", link: "javascript:alert(1)" }), "");
  assert.equal(M1.reelUrl({ id: 'ig_a"><script>', link: "" }), "");
});

test("M1a: la fila con reel tiene «Ver reel» fuera del <button>, nunca un <a> dentro", () => {
  const h = M1.rowHTML({ id: "ig_Zz9", nombre: "Cabana", tipo: "tip", estado: "quiero" });
  assert.ok(sinAnidar(h), h);
  assert.match(h, /<a [^>]*href="https:\/\/www\.instagram\.com\/reel\/Zz9\/"[^>]*rel="noopener noreferrer"[^>]*>Ver reel<\/a>/);
  assert.match(h, /<button class="row" data-place="ig_Zz9"/);
});

test("M1a: sin reel la fila no suma enlace y un link malo no se muestra", () => {
  assert.doesNotMatch(M1.rowHTML({ id: "p1", nombre: "X", tipo: "tip", estado: "quiero" }), /<a /);
  assert.doesNotMatch(M1.rowHTML({ id: "p1", nombre: "X", tipo: "tip", estado: "quiero", link: "javascript:alert(1)" }), /<a |javascript/);
});

test("M1a: la fila dice «Ver publicación» si el link es de una publicación /p/", () => {
  const h = M1.rowHTML({ id: "p1", nombre: "X", tipo: "tip", estado: "quiero", link: "https://www.instagram.com/p/AbC/" });
  assert.match(h, />Ver publicación<\/a>/);
  assert.doesNotMatch(h, />Ver reel<\/a>/);
});
