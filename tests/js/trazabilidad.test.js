// F4 de cuentas reales (docs/specs/cuentas-reales.md, seccion 5): cada numero dice de donde sale y de que fecha es, con semaforo;
// los precios guardados se ajustan por inflacion (IPC del INDEC, /api/ref) y la fecha del precio es la de cuando se cargo o edito el precio.
const test = require("node:test");
const assert = require("node:assert/strict");
const { montar, run, norm, geoK } = require("./appmontada.js");

const VENENO = `"><img src=x onerror=alert(1)><b id=pwn>`;
const PELIGRO = /<img src=x|<b id=pwn|"><img/;
const HOY = Date.parse("2026-11-28T12:00:00");
const GEO = { [geoK("San Rafael", "Mendoza", "Cuyo")]: [-34.6177, -68.3301, "Argentina", "loc"], ["o|" + norm("Mendoza, Mendoza")]: [-32.8895, -68.8458, "Argentina", "loc"] };
// IPC real (recortado): el indice sube; mayo 2026 = 100, octubre 2026 = 125 => factor 1,25
const REF = { usd: 1605, fecha: "2026-11-27", ipcHasta: "2026-10", ipc: [{ mes: "2026-05", indice: 100 }, { mes: "2026-06", indice: 105 }, { mes: "2026-09", indice: 120 }, { mes: "2026-10", indice: 125 }] };
const lugar = (o) => ({ kind: "place", id: "p" + Math.random().toString(36).slice(2, 8), nombre: "Cabaña", localidad: "San Rafael", provincia: "Mendoza", region: "Cuyo", tipo: "alojamiento", estado: "quiero",
  precio: "$80.000 la noche", createdAt: Date.parse("2026-05-12T10:00:00"), precioFecha: "2026-05-12", ...o });
const plan = (o = {}) => ({ salida: "Mendoza, Mendoza", desde: "2027-03-24", hasta: "2027-03-28", monto: "9999999", moneda: "ARS", modo: "max", personas: 2, transporte: "auto", horas: 12, nivel: 1, paises: ["Argentina"], zonas: [], excl: [], ...o });
function app(lugares, p = plan(), red = null) {
  const ctx = montar(red);
  ctx.__d = { l: lugares, p, geo: GEO, ref: REF, hoy: HOY };
  run(ctx, "S.mode='ok';S.places=__d.l;S.plan=Object.assign({},PLAN_DEF,__d.p);S.geo.map=__d.geo;");
  return ctx;
}
const J = (ctx, js) => JSON.parse(run(ctx, `JSON.stringify(${js})`));
const rec = (ctx, ref = true) => J(ctx, `recomendar(S.places,S.plan,S.geo.map,__d.hoy,{},${ref ? "__d.ref" : "null"})`);

// ---------- semaforo ----------
test("semaforo: verde = cotizacion u oficial/web de hoy; amarillo = reciente o ajustado; rojo = supuesto o sin fecha", () => {
  const ctx = app([]);
  const s = (origen, fecha, ajustado = false) => run(ctx, `semaforo(${JSON.stringify(origen)},${JSON.stringify(fecha)},__d.hoy,${ajustado})`);
  assert.equal(s("cotizacion", "2026-09-01"), "verde", "una cotizacion recibida es verde fuerte");
  assert.equal(s("oficial", "2026-11-28"), "verde");
  assert.equal(s("web", "2026-11-28"), "verde");
  assert.equal(s("web", "2026-11-10"), "amarillo", "de menos de 30 dias");
  assert.equal(s("web", "2026-08-01"), "rojo", "vieja");
  assert.equal(s("guardado", "2026-05-12", true), "amarillo", "ajustado por IPC");
  assert.equal(s("guardado", "2026-05-12", false), "rojo", "viejo y sin ajustar");
  assert.equal(s("guardado", "2026-11-20", false), "amarillo");
  assert.equal(s("guardado", "", false), "rojo", "sin fecha");
  assert.equal(s("ia", "2026-11-28"), "amarillo", "leido por IA: a confirmar");
  assert.equal(s("supuesto", "2026-11-12"), "rojo", "un supuesto fijo es rojo aunque sea reciente");
  assert.equal(s("inventado", "2026-11-28"), "rojo", "un origen desconocido nunca es verde");
});

// ---------- ajuste por IPC ----------
test("ipcFactor: indice del ultimo mes / indice del mes del precio; sin dato no se ajusta (null)", () => {
  const ctx = app([]);
  const f = (mes, ref = "__d.ref") => run(ctx, `ipcFactor(${ref},${JSON.stringify(mes)})`);
  assert.equal(f("2026-05"), 1.25);
  assert.equal(f("2026-10"), 1, "precio del ultimo mes: sin ajuste");
  assert.equal(f("2026-11"), 1, "precio posterior al ultimo dato: sin ajuste");
  assert.equal(f("2026-07"), null, "mes sin indice: no se inventa");
  assert.equal(f("2026-05", "null"), null);
  assert.equal(f("2026-05", "{ipc:[]}"), null);
  assert.equal(f("mayo"), null);
});

// ---------- fecha del precio ----------
test("conPrecioFecha: la fecha es la de cargar o editar el PRECIO, no la de crear el lugar", () => {
  const ctx = app([]);
  const c = (prev, precio) => J(ctx, `conPrecioFecha(${JSON.stringify(prev)},${JSON.stringify(precio)},"2026-11-28")`);
  assert.equal(c({}, "$90.000").precioFecha, "2026-11-28", "lugar nuevo con precio");
  assert.equal(c({ precio: "$80.000", precioFecha: "2026-05-12" }, "$80.000").precioFecha, "2026-05-12", "mismo precio: conserva la fecha");
  assert.equal(c({ precio: "$80.000", precioFecha: "2026-05-12" }, "$95.000").precioFecha, "2026-11-28", "precio editado: fecha de hoy");
  assert.equal(c({ precio: "$80.000" }, "$80.000").precioFecha, undefined, "precio viejo sin fecha: sigue sin fecha (no se inventa una)");
  assert.equal(c({ precio: "$80.000", precioFecha: "2026-05-12" }, "").precioFecha, undefined, "sin precio no hay fecha");
});
test("recomendar usa precioFecha (no createdAt) como fecha del precio guardado", () => {
  const l = lugar({ createdAt: Date.parse("2026-01-01T10:00:00"), precioFecha: "2026-11-20", precio: "$100.000 la noche" });
  const d = rec(app([l]), false).destinos[0];
  assert.equal(new Date(d.precio.ts).toISOString().slice(0, 10), "2026-11-20");
});

// ---------- recomendar con IPC ----------
test("recomendar ajusta el precio guardado por inflacion y deja a la vista el original y la fecha", () => {
  const d = rec(app([lugar()])).destinos[0];
  assert.equal(d.precio.tipo, "guardado");
  assert.equal(d.precio.ajustado, true);
  assert.equal(Math.round(d.precio.original), 80000);
  assert.equal(Math.round(d.precio.noche), 100000, "80.000 x 1,25");
  assert.equal(d.precio.fechaOriginal, "2026-05-12");
});
test("sin referencia (o sin el mes) el precio guardado queda como esta y NO se marca ajustado", () => {
  assert.ok(!rec(app([lugar()]), false).destinos[0].precio.ajustado);
  assert.ok(!rec(app([lugar({ precioFecha: "2026-07-03" })])).destinos[0].precio.ajustado, "julio no tiene indice en la referencia");
});
test("un precio guardado sin fecha no se ajusta (no se adivina de cuando es) y sale en rojo", () => {
  const d = rec(app([lugar({ precioFecha: undefined, createdAt: undefined })])).destinos[0];
  assert.ok(!d.precio.ajustado);
  assert.ok(d.filas.find((f) => f.rubro === "alojamiento").sem === "rojo");
});
test("entre dos guardados manda el mas barato ya ajustado", () => {
  const caro = lugar({ nombre: "A", precio: "$90.000 la noche", precioFecha: "2026-10-05" }); // reciente: 90.000 x 1 = 90.000
  const viejo = lugar({ nombre: "B", precio: "$80.000 la noche" });                              // 80.000 x 1,25 = 100.000
  assert.equal(Math.round(rec(app([caro, viejo])).destinos[0].precio.noche), 90000);
});

// ---------- cada numero con origen, fecha y semaforo ----------
test("cada destino trae sus filas con origen, fecha y semaforo (ningun numero sin etiqueta)", () => {
  const d = rec(app([lugar()])).destinos[0];
  assert.ok(d.filas.length >= 3, "nafta, alojamiento y comida: el peaje solo si lo cargaste");
  for (const f of d.filas) {
    assert.ok(f.origen && f.fecha, `${f.rubro}: falta origen o fecha`);
    assert.ok(["verde", "amarillo", "rojo"].includes(f.sem), `${f.rubro}: semaforo ${f.sem}`);
  }
  assert.equal(d.filas.find((f) => f.rubro === "nafta").sem, "rojo");
  assert.equal(d.filas.find((f) => f.rubro === "comida").origen, "supuesto");
  assert.equal(d.filas.find((f) => f.rubro === "alojamiento").sem, "amarillo");
  assert.equal(d.confianza, "rojo", "el total vale lo que su eslabon mas debil");
});
test("las actividades llevan la fecha de SUS lugares (la mas vieja), no la de los supuestos; sin fecha en alguna queda sin fecha y en rojo", () => {
  const aloj = lugar({ precio: "$100.000 la noche", precioFecha: "2026-11-20" });
  const act = (o) => lugar({ tipo: "gastronomia", nombre: "Bodega", precio: "$38.000 por persona", ...o });
  const fila = (ls) => rec(app(ls)).destinos[0].filas.find((f) => f.rubro === "actividades");
  const a = fila([aloj, act({ precioFecha: "2026-11-25" })]);
  assert.equal(a.fecha, "2026-11-25");
  assert.equal(a.origen, "guardado");
  assert.equal(a.sem, "amarillo", "de hace 3 dias");
  const vieja = fila([aloj, act({ precioFecha: "2026-05-12" }), act({ nombre: "Otra", precioFecha: "2026-11-25" })]);
  assert.equal(vieja.fecha, "2026-05-12", "manda la mas vieja");
  assert.equal(vieja.sem, "rojo");
  const sinFecha = fila([aloj, act({ precioFecha: undefined, createdAt: undefined })]);
  assert.equal(sinFecha.fecha, "");
  assert.equal(sinFecha.sem, "rojo");
});
test("evaluar tambien trae filas con origen, fecha y semaforo", () => {
  const v = J(app([lugar()]), "evaluar().viables[0]");
  assert.ok(v.filas.length >= 3);
  for (const f of v.filas) assert.ok(f.origen && f.fecha && f.sem, `${f.rubro} sin etiqueta`);
});
test("la tarjeta muestra «ajustado por inflacion» con el original y la fecha, y un semaforo por fila", () => {
  const ctx = app([lugar()]);
  ctx.__R = rec(ctx);
  const h = String(run(ctx, "recHTML(__R)"));
  assert.match(h, /ajustado por inflación/i);
  assert.match(h, /del 12\/5/, "fecha del precio original");
  assert.match(h, /80\.000/, "precio original a la vista");
  assert.match(h, /class="sem sem-rojo"/);
  assert.match(h, /class="sem sem-amarillo"/);
  for (const r of ["nafta", "comida", "alojamiento"]) assert.match(h, new RegExp(`data-rubro="${r}"`), `falta la fila ${r}`);
  assert.doesNotMatch(h, /data-rubro="peajes"/, "sin peaje cargado no hay fila de peajes");
  assert.match(h, /supuesto/i);
  assert.match(h, /12\/11/, "fecha de los supuestos fijos");
});
test("la fila de un precio de la web lleva su enlace (safeUrl) y el dominio", () => {
  const ctx = app([lugar()]);
  const R = rec(ctx);
  const clave = R.destinos[0].clave;
  ctx.__v = { [clave]: { ars: 95000, ts: HOY, dom: "turismo.sanrafael.gob.ar", url: "https://turismo.sanrafael.gob.ar/cabanas", ia: false } };
  ctx.__R = J(ctx, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,__v,__d.ref)");
  const h = String(run(ctx, "recHTML(__R)"));
  assert.match(h, /href="https:\/\/turismo\.sanrafael\.gob\.ar\/cabanas"/);
  assert.match(h, /rel="noopener noreferrer"/);
  assert.equal(ctx.__R.destinos[0].filas.find((f) => f.rubro === "alojamiento").sem, "verde", "web de hoy");
});
test("veneno: nada de lo nuevo deja pasar HTML (nombre, dominio, fuentes de la referencia)", () => {
  const ctx = app([lugar({ nombre: VENENO })]);
  const R = rec(ctx);
  ctx.__v = { [R.destinos[0].clave]: { ars: 95000, ts: HOY, dom: VENENO, url: "javascript:alert(1)", ia: false } };
  ctx.__R = J(ctx, "recomendar(S.places,S.plan,S.geo.map,__d.hoy,__v,{ipc:[],fuentes:{bcra:{url:'" + VENENO.replace(/'/g, "") + "'}}})");
  const h = String(run(ctx, "recHTML(__R)"));
  assert.doesNotMatch(h, PELIGRO);
  assert.doesNotMatch(h, /href="javascript:/i);
});

// ---------- cliente de /api/ref ----------
test("refCargar guarda la referencia en S.ref, una sola vez por sesion, y tolera que falle", async () => {
  const web = { usd: 1605, clp: 1.55, fecha: "2026-11-27", ipc: REF.ipc, ipcHasta: "2026-10", fuentes: {} };
  let llamadas = 0;
  const ctx = montar(async (u) => { if (/\/api\/ref$/.test(u)) { llamadas++; return { ok: true, json: async () => web }; } return { ok: false, json: async () => ({}) }; });
  run(ctx, "S.mode='ok'");
  await run(ctx, "refCargar()"); await run(ctx, "refCargar()");
  assert.equal(llamadas, 1);
  assert.equal(run(ctx, "S.ref.usd"), 1605);
  const caido = montar(async () => { throw new Error("sin red"); });
  await run(caido, "refCargar()");
  assert.equal(run(caido, "S.ref"), null);
});
test("refCargar descarta una referencia rota (sin arreglo de IPC o con tipos raros) en vez de guardarla", async () => {
  for (const mala of [null, "x", { ipc: "no" }, { ipc: [{ mes: 5, indice: "a" }] }]) {
    const ctx = montar(async () => ({ ok: true, json: async () => mala }));
    await run(ctx, "refCargar()");
    const ref = run(ctx, "S.ref");
    assert.ok(ref === null || (Array.isArray(ref.ipc) && ref.ipc.every((m) => /^\d{4}-\d{2}$/.test(m.mes) && m.indice > 0)), JSON.stringify(mala));
  }
});
