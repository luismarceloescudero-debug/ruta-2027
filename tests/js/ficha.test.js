// M1c: ficha del lugar con acciones. Spec: docs/specs/m1c-ficha-acciones.md
const test = require("node:test");
const assert = require("node:assert/strict");
const { cargar } = require("./cargar.js");

const NOMBRES = ["esc", "safeUrl", "reelUrl", "enc", "norm", "PAIS_RE", "lugarQ", "gmSearch", "AL_FILTRO", "llOk", "busquedaAloj", "irLink",
  "armarConsulta", "puedeConsultar", "MAIL_RE", "contactoValido", "fichaHTML", "hoyISO", "iso", "TIPOS", "ESTADOS", "COLOR", "conPrecioFecha", "readPlace", "isoOk",
  "CONSULTA_TOPE_DIA", "anotarConsulta", "consultasDe", "CONSULTAS_CLAVE", "consultasLeer", "consultaAnotar", "contactoAviso", "reelEtq"];
const campos = { pNombre: " Casa ", pLoc: "Merlo", pProv: "San Luis", pReg: "Cuyo", pTipo: "alojamiento", pEst: "quiero", pPrecio: "", pConf: "", pLink: "", pNota: "", pMail: "", pWa: "" };
let valores = {};
const $ = (s) => { const k = s.slice(1); return k in campos ? { value: k in valores ? valores[k] : campos[k], checked: false } : null; };
const F = cargar(NOMBRES, { $, almacen: { avisoDeError: (e) => "AVISO:" + e.message }, location: { protocol: "https:", hostname: "ruta.test" } });

const PLAN = { salida: "Mendoza, Mendoza", desde: "2027-03-24", hasta: "2027-03-28", personas: 2 };
const ALOJ = { id: "ig_Zz9", nombre: "Cabana del Lago", tipo: "alojamiento", localidad: "Merlo", provincia: "San Luis", estado: "quiero",
  contacto: { wa: "+54 9 2611 234567", mail: "hola@cabana.com" } };
const HOY = "2026-12-04";
const ficha = (p, plan = PLAN, cs = []) => F.fichaHTML(p, plan, { cs, hoy: HOY, });
const hrefs = (h) => [...h.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
const accion = (h, a) => { const m = h.match(new RegExp(`<a [^>]*data-acc="${a}"[^>]*href="([^"]*)"|<a [^>]*href="([^"]*)"[^>]*data-acc="${a}"`)); return m ? (m[1] || m[2]).replace(/&amp;/g, "&") : null; };
const sinAnidar = (h) => !/<button[^>]*>(?:(?!<\/button>)[\s\S])*<a[\s>]/.test(h);

test("ficha: el reel sale de reelUrl (link o ig_) y no aparece sin ninguno", () => {
  assert.equal(accion(ficha(ALOJ), "reel"), "https://www.instagram.com/reel/Zz9/");
  assert.equal(accion(ficha({ ...ALOJ, id: "p1", link: "https://www.instagram.com/p/AbC/" }), "reel"), "https://www.instagram.com/p/AbC/");
  assert.equal(accion(ficha({ ...ALOJ, id: "p1" }), "reel"), null);
});

test("ficha: Google Maps y Como llegar (solo con salida en el plan)", () => {
  const h = ficha(ALOJ);
  assert.match(accion(h, "maps"), /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Cabana%20del%20Lago%2C%20Merlo%2C%20San%20Luis%2C%20Argentina$/);
  const d = accion(h, "llegar");
  assert.match(d, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=Mendoza%2C%20Mendoza%2C%20Argentina&destination=Cabana/);
  const sin = ficha(ALOJ, { ...PLAN, salida: "" });
  assert.equal(accion(sin, "llegar"), null);
  assert.match(sin, /cargá tu salida en Planear/);
});

test("ficha: Booking y Airbnb solo si es alojamiento y con las fechas del plan", () => {
  const h = ficha(ALOJ);
  const b = decodeURIComponent(accion(h, "booking").replace(/^\/ir\?u=/, ""));
  assert.match(b, /^https:\/\/www\.booking\.com\/searchresults/);
  assert.match(b, /checkin=2027-03-24&checkout=2027-03-28/);
  assert.ok(accion(h, "booking").startsWith("/ir?u="), "pasa por /ir en el sitio publicado");
  assert.match(decodeURIComponent(accion(h, "airbnb")), /airbnb\.com\.ar.*checkin=2027-03-24/);
  const sf = ficha(ALOJ, { ...PLAN, desde: "", hasta: "" });
  assert.equal(accion(sf, "booking"), null);
  assert.equal(accion(sf, "airbnb"), null);
  assert.match(sf, /Elegí fechas en Planear/);
  const comida = ficha({ ...ALOJ, tipo: "comida" });
  assert.equal(accion(comida, "booking"), null);
  assert.doesNotMatch(comida, /Elegí fechas en Planear para reservar/);
});

test("ficha: wa.me y mailto son exactamente los de armarConsulta", () => {
  const c = F.armarConsulta(ALOJ, PLAN, "");
  const h = ficha(ALOJ);
  assert.equal(accion(h, "wa"), c.wa);
  assert.equal(accion(h, "mail"), c.mail);
  assert.match(c.wa, /^https:\/\/wa\.me\/5492611234567\?text=/);
  assert.match(c.mail, /^mailto:hola@cabana\.com\?subject=/);
});

test("ficha: Gmail web con encodeURIComponent y Copiar mensaje con el texto de armarConsulta", () => {
  const c = F.armarConsulta(ALOJ, PLAN, ""), h = ficha(ALOJ);
  assert.equal(accion(h, "gmail"), `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent("hola@cabana.com")}&su=${encodeURIComponent(c.asunto)}&body=${encodeURIComponent(c.texto)}`);
  const m = h.match(/<button[^>]*data-acc="copiar"[^>]*data-txt="([^"]*)"/);
  assert.ok(m, "hay boton Copiar mensaje");
  assert.equal(m[1].replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"), c.texto);
});

test("ficha: sin contacto no hay wa.me ni mailto, y dice que falta", () => {
  const h = ficha({ ...ALOJ, contacto: undefined });
  assert.equal(accion(h, "wa"), null);
  assert.equal(accion(h, "mail"), null);
  assert.equal(accion(h, "gmail"), null);
  assert.doesNotMatch(h, /wa\.me|mailto:/);
  assert.match(h, /Falta el WhatsApp|Falta el mail/);
  const solo = ficha({ ...ALOJ, contacto: { mail: "hola@cabana.com" } });
  assert.equal(accion(solo, "wa"), null);
  assert.ok(accion(solo, "mail"));
});

test("ficha: sin fechas no hay consulta y se avisa", () => {
  const h = ficha(ALOJ, { ...PLAN, desde: "" });
  assert.equal(accion(h, "wa"), null);
  assert.equal(accion(h, "mail"), null);
  assert.match(h, /Elegí fechas en Planear/);
});

test("ficha: tope diario y una consulta por negocio ocultan el boton y lo explican", () => {
  const diez = Array.from({ length: 10 }, (_, i) => ({ lugar: "otro" + i, fecha: HOY, estado: "enviada" }));
  const t = ficha(ALOJ, PLAN, diez);
  assert.equal(accion(t, "wa"), null);
  assert.match(t, /10 consultas por día/);
  const y = ficha(ALOJ, PLAN, [{ lugar: "ig_Zz9", fecha: HOY, estado: "enviada" }]);
  assert.equal(accion(y, "mail"), null);
  assert.match(y, /Ya consultaste/);
});

test("ficha: javascript: no genera enlace; el nombre va escapado; nunca <a> dentro de <button>", () => {
  const mal = { id: "p1", nombre: '<img src=x onerror=alert(1)>"', tipo: "alojamiento", link: "javascript:alert(1)",
    contacto: { wa: "javascript:alert(1)", mail: "x@y.com\"><script>" } };
  const h = ficha(mal);
  assert.doesNotMatch(h, /javascript:/i);
  assert.doesNotMatch(h, /<img|<script/);
  assert.match(h, /&lt;img/);
  assert.equal(accion(h, "reel"), null);
  assert.ok(sinAnidar(h));
  assert.ok(sinAnidar(ficha(ALOJ)));
  assert.ok(hrefs(ficha(ALOJ)).every((u) => /^(https:\/\/|\/ir\?u=|mailto:)/.test(u)), hrefs(ficha(ALOJ)).join("\n"));
});

test("ficha: Editar es un boton secundario, no un enlace", () => {
  const h = ficha(ALOJ);
  assert.match(h, /<button class="btn" id="fichaEditar">Editar<\/button>/);
});

test("readPlace: guarda mail y WhatsApp validos y descarta los invalidos", () => {
  valores = { pMail: " hola@cabana.com ", pWa: "+54 (9) 2611-234567" };
  assert.deepEqual(JSON.parse(JSON.stringify(F.readPlace({ id: "p1" }).contacto)), { mail: "hola@cabana.com", wa: "5492611234567" });
  valores = { pMail: "no es mail", pWa: "123" };
  assert.equal(F.readPlace({ id: "p1", contacto: { mail: "viejo@x.com" } }).contacto, undefined);
  valores = { pMail: "hola@cabana.com", pWa: "abc" };
  assert.deepEqual(JSON.parse(JSON.stringify(F.readPlace({ id: "p1" }).contacto)), { mail: "hola@cabana.com" });
  valores = {};
});

// ---- Correcciones de la revision de codigo (M1c) ----
const j = (x) => JSON.parse(JSON.stringify(x));
const storageFalso = (ini = {}, falla = false) => { const m = { ...ini }; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { if (falla) throw new Error("cuota"); m[k] = String(v); } }; };

test("consultas: la segunda toma (pasados 5 dias) es recordatorio y a la tercera puedeConsultar dice no", () => {
  let cs = F.anotarConsulta([], ALOJ, "wa", "2026-12-01");
  assert.equal(cs[0].estado, "enviada");
  assert.equal(F.puedeConsultar(cs, ALOJ, "wa", "2026-12-03").ok, false);
  assert.equal(F.puedeConsultar(cs, ALOJ, "wa", "2026-12-07").ok, true);
  cs = F.anotarConsulta(cs, ALOJ, "wa", "2026-12-07");
  assert.equal(cs[1].estado, "recordatorio");
  assert.equal(F.puedeConsultar(cs, ALOJ, "wa", "2027-01-30").ok, false);
});

test("consultas: una sola anotacion por lugar y dia (wa + mail + gmail = 1) y el tope cuenta lugares", () => {
  let cs = [];
  for (const c of ["wa", "mail", "gmail"]) cs = F.anotarConsulta(cs, ALOJ, c, HOY);
  assert.equal(cs.length, 1);
  for (let i = 0; i < 9; i++) cs = F.anotarConsulta(cs, { id: "otro" + i }, "wa", HOY);
  assert.equal(cs.length, 10);
  assert.equal(F.puedeConsultar(cs, { id: "nuevo", contacto: { wa: "5492611234567" } }, "wa", HOY).motivo, "tope_diario");
});

test("consultasLeer: un JSON roto no se pisa sin aviso (queda el crudo en otra clave)", () => {
  const st = storageFalso({ [F.CONSULTAS_CLAVE]: '[{"lugar":"x"' });
  assert.deepEqual(j(F.consultasLeer(st)), []);
  assert.equal(st.m[F.CONSULTAS_CLAVE + "_roto"], '[{"lugar":"x"');
  const st2 = storageFalso({ [F.CONSULTAS_CLAVE]: '{"no":"lista"}' });
  assert.deepEqual(j(F.consultasLeer(st2)), []);
  assert.equal(st2.m[F.CONSULTAS_CLAVE + "_roto"], '{"no":"lista"}');
  assert.deepEqual(j(F.consultasLeer(storageFalso({ [F.CONSULTAS_CLAVE]: '[{"lugar":"a","fecha":"2026-12-01"}]' }))), [{ lugar: "a", fecha: "2026-12-01" }]);
});

test("consultaAnotar: guarda, y si el almacenamiento falla devuelve un aviso (no traga el error)", () => {
  const st = storageFalso();
  assert.equal(F.consultaAnotar(st, ALOJ, "wa", HOY), "");
  assert.equal(JSON.parse(st.m[F.CONSULTAS_CLAVE]).length, 1);
  assert.equal(F.consultaAnotar(st, ALOJ, "mail", HOY), "");
  assert.equal(JSON.parse(st.m[F.CONSULTAS_CLAVE]).length, 1);
  assert.match(F.consultaAnotar(storageFalso({}, true), ALOJ, "wa", HOY), /^AVISO:/);
});

test("readPlace: conserva las claves de contacto que no son mail/wa y avisa si lo escrito no vale", () => {
  valores = { pMail: "", pWa: "" };
  assert.deepEqual(j(F.readPlace({ id: "p1", contacto: { mail: "a@b.com", wa: "5491100000000", web: "https://x.com" } }).contacto), { web: "https://x.com" });
  valores = { pMail: "nuevo@b.com", pWa: "" };
  assert.deepEqual(j(F.readPlace({ id: "p1", contacto: { wa: "5491100000000", web: "https://x.com" } }).contacto), { web: "https://x.com", mail: "nuevo@b.com" });
  valores = {};
  assert.equal(F.contactoAviso("no es mail", ""), "El mail no parece válido.");
  assert.match(F.contactoAviso("", "123"), /entre 8 y 15 dígitos/);
  assert.equal(F.contactoAviso("hola@cabana.com", "+54 9 2611 234567"), "");
  assert.equal(F.contactoAviso("", ""), "");
});

test("ficha: Booking y Airbnb usan el nivel del plan y las coordenadas, como las opciones del plan", () => {
  const h = ficha(ALOJ, { ...PLAN, nivel: 2 }, []);
  const hh = F.fichaHTML(ALOJ, { ...PLAN, nivel: 2 }, { cs: [], hoy: HOY, ll: [-34.6, -58.4] });
  const b = decodeURIComponent(accion(hh, "booking").replace(/^\/ir\?u=/, ""));
  assert.match(b, /order=bayesian_review_score/);
  assert.match(b, /latitude=-34\.6&longitude=-58\.4&dest_type=latlong/);
  assert.match(decodeURIComponent(accion(hh, "airbnb")), /superhost=true.*ne_lat=/);
  assert.doesNotMatch(decodeURIComponent(accion(h, "booking")), /latitude=/);
  const n1 = decodeURIComponent(accion(ficha(ALOJ, { ...PLAN, nivel: 1 }), "booking"));
  assert.match(n1, /order=review_score_and_price/);
});

test("reelUrl: no inventa /reel/ cuando el link guardado era una publicacion /p/", () => {
  assert.equal(F.reelUrl({ id: "ig_AbC", link: "http://instagram.com/p/AbC/" }), "https://www.instagram.com/p/AbC/");
  assert.equal(F.reelUrl({ id: "ig_AbC", link: "https://www.instagram.com/p/AbC/" }), "https://www.instagram.com/p/AbC/");
  assert.equal(F.reelUrl({ id: "ig_AbC", link: "texto raro" }), "");
  assert.equal(F.reelUrl({ id: "ig_AbC", link: "" }), "https://www.instagram.com/reel/AbC/");
});

test("ficha: el boton dice «Ver reel» solo si es un reel; si es /p/ dice «Ver publicación»", () => {
  assert.equal(F.reelEtq("https://www.instagram.com/reel/AbC/"), "Ver reel");
  assert.equal(F.reelEtq("https://www.instagram.com/p/AbC/"), "Ver publicación");
  assert.match(ficha({ ...ALOJ, id: "p1", link: "https://www.instagram.com/p/AbC/" }), />Ver publicación<\/a>/);
  assert.match(ficha(ALOJ), />Ver reel<\/a>/);
});

test("ficha: un tip sin ubicacion no ofrece Google Maps ni Como llegar; con ubicacion si", () => {
  const tip = { id: "t1", nombre: "Truco de millas", tipo: "tip", link: "https://www.instagram.com/reel/T1/" };
  const h = ficha(tip);
  assert.equal(accion(h, "maps"), null);
  assert.equal(accion(h, "llegar"), null);
  assert.ok(accion(h, "reel"));
  assert.ok(accion(ficha({ ...tip, localidad: "Merlo" }), "maps"));
});

test("ficha: no muestra el precio (no tiene fecha ni origen en la ficha)", () => {
  assert.doesNotMatch(ficha({ ...ALOJ, precio: "$150.000 la noche" }), /150\.000/);
});

test("contacto: un % en el mail o en el WhatsApp no cuela otro destinatario ni un salto de linea", () => {
  for (const mal of ["a%2Cb@x.com", "a%0Ab@x.com", "a%0D%0ABcc:z@x.com@x.com"]) {
    assert.equal(F.contactoValido(mal, "").mail, undefined, mal);
    const c = F.armarConsulta({ ...ALOJ, contacto: { mail: mal } }, PLAN, "");
    assert.equal(c.mail, "", mal);
    assert.doesNotMatch(ficha({ ...ALOJ, contacto: { mail: mal } }), /mailto:|mail\.google\.com/, mal);
    assert.equal(F.puedeConsultar([], { ...ALOJ, contacto: { mail: mal } }, "mail", HOY).motivo, "sin_contacto", mal);
  }
  assert.equal(F.contactoValido("", "54911%0A1234567").wa, undefined);
  const w = F.armarConsulta({ ...ALOJ, contacto: { wa: "54911%0A1234567" } }, PLAN, "");
  assert.equal(w.wa, "");
  assert.doesNotMatch(ficha({ ...ALOJ, contacto: { wa: "54911%0A1234567" } }), /wa\.me/);
  for (const bien of ["hola@cabana.com", "reservas+sol@cabana.com.ar", "a.b_c-d@x-y.com"]) {
    assert.equal(F.contactoValido(bien, "").mail, bien);
    assert.equal(F.armarConsulta({ ...ALOJ, contacto: { mail: bien } }, PLAN, "").mail.split("?")[0], "mailto:" + encodeURI(bien));
  }
});
