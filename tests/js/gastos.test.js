// G de cuentas reales (docs/specs/cuentas-reales.md, seccion 12): gastos reales del viaje, con lectura de tickets o capturas por IA.
// La IA solo transcribe lo que esta escrito; el dueño confirma en campos editables; la foto NO se guarda; sin vision el registro manual anda igual.
const test = require("node:test");
const assert = require("node:assert/strict");
const { montar, run } = require("./appmontada.js");

const VENENO = `"><img src=x onerror=alert(1)><b id=pwn>`;
const PELIGRO = /<img src=x|<b id=pwn|"><img/;
const HOY = Date.parse("2026-11-28T12:00:00");
const J = (ctx, js) => JSON.parse(run(ctx, `JSON.stringify(${js})`));
const app = () => { const c = montar(); run(c, "S.mode='ok';S.plan=Object.assign({},PLAN_DEF)"); c.__hoy = HOY; return c; };
const viaje = (o = {}) => ({ kind: "trip", id: "t1", nombre: "Escapada", desde: "2027-01-01", hasta: "2027-01-15", personas: 2, ...o });
const val = (ctx, g) => { ctx.__g = g; return J(ctx, "gastoValidar(__g,__hoy)"); };

test("gastoValidar normaliza un gasto valido y descarta lo que no sirve", () => {
  const c = app();
  const g = val(c, { rubro: "nafta", comercio: "YPF Ruta 7", monto: 52000.5, moneda: "ARS", fecha: "2027-01-03", litros: 24.3, precioLitro: 2140, nota: "tanque lleno" });
  assert.equal(g.rubro, "nafta"); assert.equal(g.monto, 52000.5); assert.equal(g.fecha, "2027-01-03"); assert.equal(g.litros, 24.3);
  assert.match(g.id, /^g_/);
  assert.equal(val(c, { rubro: "nafta", monto: 0 }), null, "monto 0 no es un gasto");
  assert.equal(val(c, { rubro: "nafta", monto: -5 }), null);
  assert.equal(val(c, { rubro: "nafta", monto: "abc" }), null);
  assert.equal(val(c, null), null);
  assert.equal(val(c, { rubro: "nafta", monto: Infinity }), null);
});
test("rubro desconocido va a «otros», moneda vacia es ARS, moneda rara se rechaza, fecha fuera de rango queda vacia", () => {
  const c = app();
  assert.equal(val(c, { rubro: "inventado", monto: 100 }).rubro, "otros");
  assert.equal(val(c, { rubro: "comida", monto: 100 }).moneda, "ARS");
  assert.equal(val(c, { rubro: "comida", monto: 100, moneda: "BTC" }), null);
  assert.equal(val(c, { rubro: "comida", monto: 100, fecha: "ayer" }).fecha, "");
  assert.equal(val(c, { rubro: "comida", monto: 100, fecha: "2019-01-01" }).fecha, "", "demasiado vieja");
  assert.equal(val(c, { rubro: "comida", monto: 100, fecha: "2031-01-01" }).fecha, "", "demasiado lejana");
});
test("los litros solo valen en nafta y dentro de lo razonable; el resto de los campos se recorta", () => {
  const c = app();
  assert.equal(val(c, { rubro: "comida", monto: 100, litros: 20 }).litros, undefined);
  assert.equal(val(c, { rubro: "nafta", monto: 100, litros: 0 }).litros, undefined);
  assert.equal(val(c, { rubro: "nafta", monto: 100, litros: 900 }).litros, undefined, "900 L no entra en un tanque");
  assert.ok(val(c, { rubro: "comida", monto: 100, comercio: "x".repeat(500), nota: "y".repeat(500) }).comercio.length <= 80);
});
test("nunca guarda una foto ni campos ajenos: solo los campos del gasto", () => {
  const g = val(app(), { rubro: "comida", monto: 100, foto: "data:image/jpeg;base64,AAAA", imagen: "x", data: "y", base64: "z", __proto__: { a: 1 } });
  assert.deepEqual(Object.keys(g).sort(), ["comercio", "fecha", "id", "moneda", "monto", "nota", "rubro"].filter((k) => k in g).sort());
  assert.ok(!JSON.stringify(g).includes("base64"));
});

// ---- lectura de tickets (IA con imagen): solo transcribe ----
const tk = (ctx, j) => { ctx.__j = j; return J(ctx, "ticketDeIA(__j,__hoy)"); };
test("ticketDeIA acepta lo que esta escrito y deja en blanco lo que no (nunca inventa)", () => {
  const c = app();
  const t = tk(c, { comercio: "YPF", monto: 52000, moneda: "ARS", fecha: "2027-01-03", rubro: "nafta", litros: 24.3, precioLitro: 2140 });
  assert.equal(t.monto, 52000); assert.equal(t.litros, 24.3);
  const parcial = tk(c, { comercio: null, monto: 15800, moneda: null, fecha: null, rubro: null, litros: null, precioLitro: null });
  assert.equal(parcial.monto, 15800);
  assert.equal(parcial.comercio, ""); assert.equal(parcial.fecha, ""); assert.equal(parcial.litros, undefined);
  assert.equal(tk(c, { monto: null }), null, "sin monto no hay ticket");
  assert.equal(tk(c, "no soy json"), null);
  assert.equal(tk(c, null), null);
  assert.equal(tk(c, { monto: "1 millon" }), null, "un monto que no es numero se descarta");
});
test("ticketDeIA descarta el precio por litro si no cierra con monto y litros (lectura dudosa)", () => {
  const c = app();
  const ok = tk(c, { monto: 52000, rubro: "nafta", litros: 24.3, precioLitro: 2140 }); // 24,3 x 2140 = 52.002
  assert.equal(ok.precioLitro, 2140);
  const mal = tk(c, { monto: 52000, rubro: "nafta", litros: 24.3, precioLitro: 900 });
  assert.equal(mal.precioLitro, undefined, "900 por litro no explica 52.000 por 24,3 L");
  assert.equal(mal.dudoso, true, "y queda marcado para que el dueño lo revise");
});
test("ticketPrompt pide transcribir sin estimar y responder solo JSON", () => {
  const p = String(run(app(), "ticketPrompt()"));
  assert.match(p, /no (inventes|estimes)/i); assert.match(p, /JSON/); assert.match(p, /null/);
  assert.match(p, /monto/); assert.match(p, /litros/);
});

// ---- resumen, consumo real y set dorado ----
const resumen = (ctx, t) => { ctx.__t = t; return J(ctx, "gastosResumen(__t)"); };
test("gastosResumen suma por rubro en pesos (un gasto en USD se convierte una vez) y cuenta litros", () => {
  const c = app();
  const r = resumen(c, viaje({ gastos: [
    { id: "g1", rubro: "nafta", monto: 52000, moneda: "ARS", litros: 24 },
    { id: "g2", rubro: "nafta", monto: 40000, moneda: "ARS", litros: 18.5 },
    { id: "g3", rubro: "alojamiento", monto: 100, moneda: "USD" },
    { id: "g4", rubro: "comida", monto: 15000, moneda: "ARS" }] }));
  const usd = J(c, "prm().usd");
  assert.equal(r.porRubro.nafta, 92000); assert.equal(r.porRubro.alojamiento, 100 * usd); assert.equal(r.porRubro.comida, 15000);
  assert.equal(r.total, 92000 + 100 * usd + 15000);
  assert.equal(r.litros, 42.5); assert.equal(r.cantidad, 4);
});
test("consumo real = litros / km x 100, solo si hay litros y un km valido", () => {
  const c = app();
  const g = [{ id: "g1", rubro: "nafta", monto: 90000, moneda: "ARS", litros: 50 }];
  assert.equal(resumen(c, viaje({ gastos: g, kmReal: 700 })).consumoReal, (50 / 700) * 100);
  assert.equal(resumen(c, viaje({ gastos: g })).consumoReal, null, "sin km no se adivina");
  assert.equal(resumen(c, viaje({ gastos: g, kmReal: 0 })).consumoReal, null);
  assert.equal(resumen(c, viaje({ gastos: [{ id: "g", rubro: "comida", monto: 5, moneda: "ARS" }], kmReal: 700 })).consumoReal, null, "sin litros no hay consumo");
});
test("gastosReal arma el bloque `real` del set dorado (docs/specs/dorado-formato.md) solo con numeros", () => {
  const c = app(); c.__t = viaje({ gastos: [{ id: "g1", rubro: "nafta", monto: 52000, moneda: "ARS", litros: 24, comercio: "YPF privado" }, { id: "g2", rubro: "peajes", monto: 6500, moneda: "ARS" },
    { id: "g3", rubro: "otros", monto: 3000, moneda: "ARS" }], kmReal: 700 });
  const r = J(c, "gastosReal(__t)");
  assert.deepEqual(r, { moneda: "ARS", km: 700, nafta: 52000, peajes: 6500, alojamiento: 0, comida: 0, actividades: 0, otros: 3000, total: 61500 });
  assert.doesNotMatch(JSON.stringify(r), /YPF|privado/, "ningun nombre ni comercio en lo que va al repo");
});

// ---- agregar y borrar (puro) ----
test("conGasto agrega sin tocar el viaje original, tiene tope de 200 y sinGasto borra por id", () => {
  const c = app(); c.__t = viaje(); c.__g = val(c, { rubro: "comida", monto: 100 });
  const t2 = J(c, "conGasto(__t,__g)");
  assert.equal(t2.gastos.length, 1); assert.equal(c.__t.gastos, undefined);
  c.__t = viaje({ gastos: Array.from({ length: 200 }, (_, i) => ({ id: "g" + i, rubro: "comida", monto: 1, moneda: "ARS" })) });
  assert.equal(J(c, "conGasto(__t,__g)").gastos.length, 200, "no pasa de 200 (el documento tiene tope de tamaño)");
  c.__t = t2; assert.equal(J(c, `sinGasto(__t,${JSON.stringify(t2.gastos[0].id)})`).gastos.length, 0);
});

// ---- leerTicket (con IA simulada) ----
test("leerTicket devuelve el ticket validado, o un mensaje claro si no hay vision o la lectura no sirve", async () => {
  const c = app(); const f = { type: "image/jpeg", size: 1000 };
  c.__f = f;
  run(c, "ocrLeer=async()=>{throw new Error('sin_ocr')}"); // aca se prueba el camino de la IA: el OCR del celular no esta disponible
  run(c, `S.sample={json:async()=>({comercio:"YPF",monto:52000,moneda:"ARS",rubro:"nafta",litros:24.3,precioLitro:2140,fecha:"2027-01-03"})}`);
  const ok = await run(c, "leerTicket(__f)");
  assert.equal(ok.ticket.monto, 52000); assert.equal(ok.error, undefined);
  run(c, `S.sample={json:async()=>{throw {code:"sin_imagenes"}}}`);
  assert.match((await run(c, "leerTicket(__f)")).error, /fotos|imágenes|a mano/i);
  run(c, `S.sample={json:async()=>({monto:null})}`);
  assert.match((await run(c, "leerTicket(__f)")).error, /no pude leer/i);
  run(c, "S.sample=null");
  assert.match((await run(c, "leerTicket(__f)")).error, /a mano/i, "sin IA: se carga a mano");
  run(c, `S.sample={json:async()=>({monto:100})}`);
  assert.match((await run(c, "leerTicket({type:'application/pdf',size:10})")).error, /imagen/i, "solo imagenes");
  assert.match((await run(c, "leerTicket({type:'image/jpeg',size:50*1024*1024})")).error, /grande|pesa/i, "tope de tamaño");
});

// ---- pantalla ----
test("gastosHTML muestra lista, total, formulario y el boton de leer ticket; todo por esc()", () => {
  const c = app();
  c.__t = viaje({ kmReal: 700, gastos: [{ id: "g1", rubro: "nafta", comercio: VENENO, monto: 52000, moneda: "ARS", litros: 24, fecha: "2027-01-03", nota: VENENO }] });
  const h = String(run(c, "gastosHTML(__t)"));
  assert.doesNotMatch(h, PELIGRO);
  assert.match(h, /Gastos reales/); assert.match(h, /id="gAdd"/); assert.match(h, /id="gFoto"/); assert.match(h, /data-gdel="g1"/);
  assert.match(h, /52\.000/); assert.match(h, /id="gKm"/);
  assert.match(h, /consumo real/i);
});
test("gastosHTML sin gastos invita a cargar el primero y no muestra consumo", () => {
  const c = app(); c.__t = viaje();
  const h = String(run(c, "gastosHTML(__t)"));
  assert.match(h, /Todavía no cargaste gastos/); assert.doesNotMatch(h, /consumo real/i);
});
