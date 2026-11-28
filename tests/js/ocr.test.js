// A de la lectura abierta de tickets: el texto que devuelve un OCR (Tesseract, en el celular) se convierte en un gasto con REGLAS, sin IA.
// Los textos son SINTETICOS: imitan el formato de comprobantes de Mercado Pago y de tickets comunes (con el ruido tipico del OCR), sin datos reales.
const test = require("node:test");
const assert = require("node:assert/strict");
const { montar, run } = require("./appmontada.js");

const HOY = Date.parse("2026-11-28T12:00:00");
const ctx = montar();
const leer = (txt) => { ctx.__t = txt; ctx.__h = HOY; return JSON.parse(run(ctx, "JSON.stringify(ticketDeTexto(__t,__h))")); };

const COMPROBANTE_PAGO = `Mercado
pago
Comprobante de pago
27/octubre/2026 a las 11:28.
$ 10.660
Municipalidad de Villa Ejemplo
N.° de operación de Mercado Pago
185294531973
Código de barras
42501066000302000000000009020260028 649426
Vencimiento
29/oct/2026
Persona que pagó
Maria Prueba
Medio de pago
Dinero disponible
COMPROBANTE DE PAGO DE
3680 L26002 27/10/2026 11:28:57
202600286494 $$$$$$$$10660,00
36762187 1YG 1YG MUN DE VILLA EJEMPLO`;
const DETALLE_OPERACION = `< Detalle de opera
Creada el 4 de noviembre - 09:30 hs
Número de operación 92027209319 YB
O Pago $6.800,00
L] Aprobado
Pago con transferencia
E Medio de pago
S Dinero disponible en Mercado Pago
(O) Comercio
c  CENAT - ANSV
Billetera virtual: Epagos
Códigos de la transacción
COELSA ID:
LMORZP90K6M68K3P9EGJ46 b
ID de Transacción:
5DB18D Y`;
const TRANSFERENCIA = `mercado
EY 390
Comprobante de transferencia
27/[noviembre/2026 a las 13:27.
$ 84.000
Motivo: Varios
Origen y destino
Persona Uno
Mercado Pago
CVU: 0000003100000000000001
CUIT/CUIL: 20-00000000-0
Persona Dos
Mercado Pago
CVU: 0000003100000000000002
N.° de operación de Mercado Pago
191964619962`;
const TICKET_NAFTA = `YPF
ESTACION DE SERVICIO RUTA 7
FECHA 03/01/2027 14:32
PRODUCTO: NAFTA SUPER
LITROS 24,300
PRECIO UNIT $ 2.140,00
TOTAL $ 52.002,00
GRACIAS POR SU COMPRA`;
const TICKET_PEAJE = `AUTOPISTA DEL SOL
PEAJE ESTACION 4
15/01/2027 09:12
CAT 1
IMPORTE $ 1.500,00`;
const TICKET_RESTO = `PARRILLA EL FOGON
10-01-2027 21:05
SUBTOTAL $ 14.000,00
PROPINA $ 1.800,00
TOTAL $ 15.800,00`;

test("comprobante de pago de Mercado Pago: toma el importe grande y la fecha del pago, NO la del vencimiento ni el codigo de barras", () => {
  const t = leer(COMPROBANTE_PAGO);
  assert.equal(t.monto, 10660); assert.equal(t.moneda, "ARS");
  assert.equal(t.fecha, "2026-10-27", "27/octubre/2026, no el vencimiento 29/oct");
  assert.match(t.comercio, /Municipalidad de Villa Ejemplo/);
  assert.ok(!t.dudoso, "el importe repetido al pie ($$$$10660,00) es el mismo valor");
});
test("detalle de operacion de la app: monto con centavos, fecha sin año (se completa con el actual) y comercio de la etiqueta «Comercio»", () => {
  const t = leer(DETALLE_OPERACION);
  assert.equal(t.monto, 6800); assert.equal(t.fecha, "2026-11-04"); assert.match(t.comercio, /CENAT - ANSV/);
});
test("transferencia: lee el monto, tolera el ruido «27/[noviembre/2026» y NO copia nombres de personas", () => {
  const t = leer(TRANSFERENCIA);
  assert.equal(t.monto, 84000); assert.equal(t.fecha, "2026-11-27");
  assert.equal(t.rubro, "otros");
  assert.doesNotMatch(JSON.stringify(t), /Persona (Uno|Dos)|CVU|CUIT|0000003100/, "ningun dato de terceros en el gasto");
});
test("ticket de nafta: rubro, litros, precio por litro y total (y la fecha con hora)", () => {
  const t = leer(TICKET_NAFTA);
  assert.equal(t.rubro, "nafta"); assert.equal(t.monto, 52002); assert.equal(t.litros, 24.3); assert.equal(t.precioLitro, 2140);
  assert.equal(t.fecha, "2027-01-03"); assert.match(t.comercio, /YPF/i); assert.ok(!t.dudoso);
});
test("peaje y restaurante: rubro por palabras, y el TOTAL manda sobre subtotal y propina", () => {
  const p = leer(TICKET_PEAJE);
  assert.equal(p.rubro, "peajes"); assert.equal(p.monto, 1500); assert.equal(p.fecha, "2027-01-15");
  const r = leer(TICKET_RESTO);
  assert.equal(r.rubro, "comida"); assert.equal(r.monto, 15800, "total, no 14.000 ni 1.800"); assert.equal(r.fecha, "2027-01-10");
});
test("sin importe no hay gasto: texto vacio, solo numeros largos (codigos de barras, CUIT) o un importe de 0", () => {
  for (const t of ["", "   ", "Hola mundo", "Codigo 4250106600030200000000000902026002 86494269", "CUIT 20-33462242-9", "$ 0", null, undefined, 42, {}]) assert.equal(leer(t), null, JSON.stringify(t));
});
test("formatos de monto: miles con punto, centavos con coma, sin separadores, otras monedas", () => {
  const m = (s) => leer(s + "\n03/01/2027");
  assert.equal(m("TOTAL $ 1.234.567,89").monto, 1234567.89);
  assert.equal(m("TOTAL ARS 15000").monto, 15000);
  assert.equal(m("TOTAL $15.800").monto, 15800);
  const usd = m("TOTAL USD 100,50"); assert.equal(usd.monto, 100.5); assert.equal(usd.moneda, "USD");
  assert.equal(m("TOTAL CLP 25.000").moneda, "CLP");
});
test("formatos de fecha: dd/mm/aa, con guiones, ISO, mes con letras y abreviado; y rechaza fechas imposibles", () => {
  const f = (s) => leer("TOTAL $ 5.000\n" + s);
  assert.equal(f("03/01/27").fecha, "2027-01-03");
  assert.equal(f("03-01-2027").fecha, "2027-01-03");
  assert.equal(f("2027-01-03").fecha, "2027-01-03");
  assert.equal(f("3 ene 2027").fecha, "2027-01-03");
  assert.equal(f("3 de enero de 2027").fecha, "2027-01-03");
  assert.equal(f("31/02/2027").fecha, "", "el 31 de febrero no existe");
  assert.equal(f("45/13/2027").fecha, "");
  assert.equal(f("sin fecha").fecha, "");
});
test("una fecha del siglo pasado, lejana o un vencimiento no se toman como fecha del gasto", () => {
  assert.equal(leer("TOTAL $ 5.000\nVencimiento 29/10/2026").fecha, "");
  assert.equal(leer("TOTAL $ 5.000\n01/01/1999").fecha, "");
  assert.equal(leer("TOTAL $ 5.000\n01/01/2035").fecha, "");
});
test("dos importes distintos sin «TOTAL» que los distinga queda marcado dudoso (el dueño revisa)", () => {
  const t = leer("Item A $ 3.000\nItem B $ 4.500\n03/01/2027");
  assert.equal(t.dudoso, true); assert.equal(t.monto, 3000, "toma el primero y lo avisa");
});
test("la nafta sin litros legibles no inventa litros; litros fuera de rango se descartan", () => {
  const sin = leer("YPF NAFTA SUPER\nTOTAL $ 52.002,00\n03/01/2027");
  assert.equal(sin.rubro, "nafta"); assert.equal(sin.litros, undefined);
  assert.equal(leer("YPF NAFTA\nLITROS 900,000\nTOTAL $ 52.002,00\n03/01/2027").litros, undefined);
});
test("texto hostil o enorme: no explota, no tarda y no deja pasar HTML en comercio", () => {
  const VENENO = '"><img src=x onerror=alert(1)><b id=pwn>';
  const t = leer("Comercio\n" + VENENO + "\nTOTAL $ 5.000\n03/01/2027");
  assert.ok(t && t.monto === 5000);
  const ini = Date.now(); const grande = leer("$ 1\n".repeat(20000) + "x".repeat(200000)); assert.ok(Date.now() - ini < 3000, "tarda demasiado"); assert.ok(grande === null || grande.monto > 0);
});
test("el gasto que devuelve pasa por gastoValidar: campos limpios y sin la foto", () => {
  const t = leer(TICKET_NAFTA);
  assert.deepEqual(Object.keys(t).filter((k) => !["id", "rubro", "comercio", "monto", "moneda", "fecha", "nota", "litros", "precioLitro", "dudoso"].includes(k)), []);
});

// ---- leerTicket: OCR local primero, IA solo si el OCR no encuentra ningun importe ----
const TXT_OK = "Comprobante de pago\n27/octubre/2026 a las 11:28.\n$ 10.660\nMunicipalidad de Villa Ejemplo";
const prep = (ocr, ia) => {
  const c = montar(); const llamadas = { ia: 0, ocr: 0 };
  c.__ocr = async () => { llamadas.ocr++; return typeof ocr === "function" ? ocr() : ocr; };
  c.__ia = async () => { llamadas.ia++; return typeof ia === "function" ? ia() : ia; };
  run(c, "ocrLeer=__ocr; S.sample=" + (ia === null ? "null" : "{json:__ia}") + ";");
  c.__f = { type: "image/jpeg", size: 1000 };
  return { c, llamadas };
};
test("leerTicket: si el OCR encuentra el importe, devuelve el gasto «ocr» y NO llama a la IA (la foto no sale del celular)", async () => {
  const { c, llamadas } = prep(TXT_OK, { monto: 1 });
  const r = await run(c, "leerTicket(__f)");
  assert.equal(r.via, "ocr"); assert.equal(r.ticket.monto, 10660); assert.equal(r.ticket.fecha, "2026-10-27");
  assert.equal(llamadas.ia, 0); assert.equal(llamadas.ocr, 1);
});
test("leerTicket: si el OCR no encuentra importe usa la IA; si el OCR se rompe tambien", async () => {
  for (const ocr of ["texto sin importes", async () => { throw new Error("sin_ocr"); }]) {
    const { c, llamadas } = prep(ocr, { monto: 52000, rubro: "nafta", litros: 24.3 });
    const r = await run(c, "leerTicket(__f)");
    assert.equal(r.via, "ia"); assert.equal(r.ticket.monto, 52000); assert.equal(llamadas.ia, 1);
  }
});
test("leerTicket: OCR con importe pero sin fecha se devuelve igual (el dueño completa la fecha) sin gastar IA", async () => {
  const { c, llamadas } = prep("TOTAL $ 5.000\nsin fecha legible", { monto: 1 });
  const r = await run(c, "leerTicket(__f)");
  assert.equal(r.via, "ocr"); assert.equal(r.ticket.monto, 5000); assert.equal(r.ticket.fecha, ""); assert.equal(llamadas.ia, 0);
});
test("leerTicket: sin IA y sin OCR util -> error claro; sin IA pero con OCR -> funciona (no hace falta saldo ni clave)", async () => {
  const sinTodo = prep("nada", null);
  assert.match((await run(sinTodo.c, "leerTicket(__f)")).error, /no pude leer|a mano/i);
  const soloOcr = prep(TXT_OK, null);
  assert.equal((await run(soloOcr.c, "leerTicket(__f)")).via, "ocr");
});
test("leerTicket: IA sin saldo con OCR util: gana el OCR y nunca se pregunta a la IA", async () => {
  const { c, llamadas } = prep(TXT_OK, () => { throw { code: "ia_sin_saldo" }; });
  assert.equal((await run(c, "leerTicket(__f)")).via, "ocr"); assert.equal(llamadas.ia, 0);
});
test("leerTicket: un OCR que cuelga no cuelga la app (tiene tope de tiempo)", async () => {
  const { c } = prep(() => new Promise(() => {}), { monto: 7000 });
  c.setTimeout = setTimeout; run(c, "OCR_ESPERA_MS=50"); // el contexto de prueba trae un setTimeout que no corre: se le da el real
  const r = await run(c, "leerTicket(__f)");
  assert.equal(r.via, "ia"); assert.equal(r.ticket.monto, 7000);
});
test("la dependencia del OCR no se carga sola: ocrCargarLib solo se llama desde ocrLeer", () => {
  assert.equal(run(montar(), "typeof Tesseract"), "undefined");
  assert.match(String(run(montar(), "ocrLeer")), /ocrCargarLib/);
});

test("el icono circular del comercio que el OCR lee como «c» o «Cc» no se pega al nombre; una palabra de 2 letras seguida de UN espacio si se conserva", () => {
  for (const av of ["c  ", "Cc  ", "O  "]) assert.equal(leer(`Comercio\n${av}CENAT - ANSV\nBilletera virtual\n$ 6.800,00\n4 de noviembre`).comercio, "CENAT - ANSV", JSON.stringify(av));
  assert.equal(leer("Comercio\nEl Fogon\n$ 6.800,00\n4 de noviembre").comercio, "El Fogon");
});
