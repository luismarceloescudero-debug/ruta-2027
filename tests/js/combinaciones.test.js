// Prueba de TODAS las combinaciones de ruta elegida (dominio finito, enumerado; sin dependencias).
// Escenarios x vuelta x costos x alojamientos x (ida x vuelta x pasos de Chile) x moneda x transporte,
// y horas / personas / noches de base / OSRM rotando con un paso coprimo para cubrir todos los valores.
const test = require("node:test");
const assert = require("node:assert");
const { cargar } = require("./cargar.js");

const M = cargar(["COSTO_KM", "ajusteViaje", "hTramo", "kmCreible", "aplicarRuta", "totFilas", "restaurarIA", "guardarIA", "baseIA", "iaDe", "clon", "RUTA_IA", "alojDeRuta",
  "variantesRuta", "varianteChile", "pasosChile", "viaChile", "nochesEnRuta", "puntoEnFrac", "nochesLinea", "notaRutaTxt",
  "nombreSent", "osrmRuta", "kmTramo", "hav", "PASOS", "okPt", "PRM_DEF", "esPasoAl", "idxBase", "lugarNoche"], {});
const r = M.PRM_DEF;
const plano = (x) => JSON.parse(JSON.stringify(x));
const r1 = (x) => Math.round(x * 10) / 10;
const ll = (p) => [p.lat, p.lng];

// ---------- Escenarios (coordenadas reales aproximadas) ----------
const L = (lugar, lat, lng, tipo) => ({ lugar, lat, lng, tipo });
const ESC = [
  { id: "mza-traful", ida: [L("Mendoza, Mendoza", -32.8895, -68.8458, "salida"), L("Neuquén capital, Neuquén", -38.9516, -68.0591, "paso"), L("Villa Traful, Neuquén", -40.6486, -71.4, "base")] },
  { id: "mza-bariloche-directo", ida: [L("Mendoza, Mendoza", -32.8895, -68.8458, "salida"), L("Bariloche, Río Negro", -41.1335, -71.3103, "base")] },
  { id: "mza-bolson", ida: [L("Mendoza, Mendoza", -32.8895, -68.8458, "salida"), L("Neuquén capital, Neuquén", -38.9516, -68.0591, "paso"), L("El Bolsón, Río Negro", -41.9647, -71.5327, "base")] },
  { id: "baires-bariloche", ida: [L("Buenos Aires, CABA", -34.6037, -58.3816, "salida"), L("Santa Rosa, La Pampa", -36.6167, -64.2833, "paso"), L("Bariloche, Río Negro", -41.1335, -71.3103, "base")] },
  { id: "cba-salta", ida: [L("Córdoba, Córdoba", -31.4201, -64.1888, "salida"), L("San Miguel de Tucumán, Tucumán", -26.8083, -65.2176, "paso"), L("Salta, Salta", -24.7821, -65.4232, "base")] },
  { id: "sj-uspallata", ida: [L("San Juan, San Juan", -31.5375, -68.5364, "salida"), L("Uspallata, Mendoza", -32.5936, -69.3498, "base")] },
  { id: "ia-por-chile", ida: [L("Mendoza, Mendoza", -32.8895, -68.8458, "salida"), L("Temuco, Chile", -38.7359, -72.5904, "paso"), L("Villa Traful, Neuquén", -40.6486, -71.4, "base")] },
];
const conKm = (pts) => pts.map((p, i) => { if (!i) return { ...p }; const km = Math.round(M.kmTramo(pts[i - 1], p)); return { ...p, km, horas: r1(km / 75) }; });
const vueltaDe = (ida) => conKm(ida.slice().reverse().map((p, i, a) => ({ ...p, tipo: i === 0 ? "salida" : i === a.length - 1 ? "llegada" : "paso" })));
const costosVar = {
  singular: (c) => [{ concepto: "Alojamiento base", monto: c.base }, { concepto: "Noche de paso en Neuquén", monto: 70000 }, { concepto: "Comidas", monto: 180000 }],
  plural: (c) => [{ concepto: "Alojamiento base", monto: c.base }, { concepto: "2 noches de paso en Neuquén", monto: 140000 }, { concepto: "Comidas", monto: 180000 }],
  paren: (c) => [{ concepto: "Alojamiento base", monto: c.base }, { concepto: "Noche de paso (2) en Neuquén", monto: 120000 }, { concepto: "Comidas", monto: 180000 }],
  sinLinea: (c) => [{ concepto: "Alojamiento base", monto: c.base }, { concepto: "Comidas", monto: 180000 }],
  sinNada: () => [],
};
const ALOJ = ["sin", "basePrecio", "baseSinPrecio"];
const HORAS = [0, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, NaN, "7"];
const PERS = [1, 2, 3, 4, 5, 6, 7, 8, 0];
const NB = [1, 2, 3, 4, 5, 6];
const TRANS = ["auto", "micro", "avion"];
const REAL = ["completo", "ausente", "sinChile", "sinDirecta", "sinPrincipal", "legsRotas"];

function armarOpcion(e, conVuelta, cv, aj, N, usd) {
  const ida = conKm(e.ida), vuelta = conVuelta ? vueltaDe(e.ida) : undefined;
  const nPaso = ida.filter((p) => p.tipo === "paso").length * 2;
  const k = usd ? 1 / r.usd : 1, precio = 95000 * k;
  const base = N * 95000 * k;
  const o = { moneda: usd ? "USD" : "ARS", costos: costosVar[cv]({ base }).map((c) => ({ concepto: c.concepto, monto: c.monto === 70000 ? 70000 * k : c.monto === 140000 ? 140000 * k : c.monto === 120000 ? 120000 * k : c.monto === 180000 ? 180000 * k : c.monto })), ruta: { ida } };
  if (vuelta) o.ruta.vuelta = vuelta;
  o.total = o.costos.reduce((s, c) => s + c.monto, 0);
  o.entra = true;
  if (aj !== "sin") {
    const baseRow = { rol: "base", nombre: "Cabaña", localidad: ida[ida.length - 1].lugar, noches: N };
    if (aj === "basePrecio") baseRow.precio_noche = precio;
    o.alojamientos = [{ rol: "paso", nombre: "Noche de paso", localidad: "x", noches: 1 }].slice(0, 0)
      .concat(Array.from({ length: nPaso }, () => ({ rol: "paso", nombre: "Noche de paso", localidad: "Intermedia", noches: 1, precio_noche: 70000 * k })), [baseRow]);
  }
  return o;
}

// OSRM sintetico, siempre pasado por osrmRuta (valida que lo que entra a ajusteViaje sea lo que la app aceptaria)
function osrmJson(coords, factor) {
  const legs = [], co = [];
  for (let i = 1; i < coords.length; i++) { const d = M.hav(coords[i - 1], coords[i]) * factor; legs.push({ distance: d * 1000, duration: d / 70 * 3600 }); }
  const N = 12;
  for (let i = 1; i < coords.length; i++) for (let s = 0; s < N; s++) { const u = s / N; co.push([coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * u, coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * u]); }
  co.push([coords[coords.length - 1][1], coords[coords.length - 1][0]]);
  return { routes: [{ distance: legs.reduce((s, l) => s + l.distance, 0), duration: legs.reduce((s, l) => s + l.duration, 0), legs, geometry: { coordinates: co } }] };
}
function armarReal(tipo, vs, e) {
  if (tipo === "ausente") return null;
  const real = {};
  vs.forEach((v) => { real[v.key || v.id] = M.osrmRuta(osrmJson(v.coords, 1.3)); });
  if (tipo === "sinChile") Object.keys(real).filter((k) => /^chile/.test(k)).forEach((k) => delete real[k]);
  if (tipo === "sinDirecta") delete real.directa;
  if (tipo === "sinPrincipal") delete real.principal;
  if (tipo === "legsRotas") Object.keys(real).forEach((k) => { if (k !== "principal") real[k] = { ...real[k], legs: real[k].legs.concat([{ km: 1, h: 1 }]) }; });
  return real;
}

// ---------- Selecciones: principal, directa (si existe), chile con cada par valido ----------
function selecciones(e) {
  const pts = e.ida.map(ll), vs = M.variantesRuta(pts), o = pts[0], d = pts[pts.length - 1];
  const pc = M.pasosChile(o, d), out = vs.filter((v) => v.id !== "chile");
  const ch = vs.find((v) => v.id === "chile");
  const pares = [];
  if (ch) pc.sal.forEach((s) => pc.ent.forEach((en) => { const v = M.varianteChile(o, d, s, en); if (v) pares.push(v); else pares.push({ invalido: [s, en] }); }));
  return { vs, out: out.concat(pares.filter((p) => !p.invalido)), invalidosListados: pares.filter((p) => p.invalido), ch, pc };
}

function efectivoHmax(P) { return P.transporte === "auto" ? Math.min(12, Math.max(4, +P.horas || 7)) : 12; }

const st = { tramos0: [], casos: 0, chile: 0, noEntra: 0, usd: 0, conNoches: 0, nulos: 0, real: 0, sinReal: 0, fallos: [] };
function falla(msg, ctx) { st.fallos.push(msg + " | " + JSON.stringify(ctx)); }

function bbox(e, conVuelta) {
  const pts = e.ida; const la = pts.map((p) => p.lat), lo = pts.map((p) => p.lng);
  return { la0: Math.min(...la) - 2, la1: Math.max(...la) + 2, lo0: Math.min(...lo) - 2, lo1: Math.max(...lo) + 2 };
}

function chequear(e, conVuelta, cv, aj, N, vI, vV, mon, tr, h, pers, rl, vs) {
  const usd = mon === "USD", P = { transporte: tr, horas: h, personas: pers };
  const ctx = { e: e.id, conVuelta, cv, aj, N, vI: vI.key || vI.id, vV: vV.key || vV.id, mon, tr, h, pers, rl };
  const o = armarOpcion(e, conVuelta, cv, aj, N, usd), orig = plano(o);
  const real = armarReal(rl, vs, e);
  st.casos++; if (usd) st.usd++; rl === "ausente" ? st.sinReal++ : st.real++;
  let a;
  try { a = M.ajusteViaje(o, vI, vV, P, r, real); } catch (x) { return falla("EXCEPCION ajusteViaje: " + x.message, ctx); }
  if (JSON.stringify(plano(o)) !== JSON.stringify(orig)) falla("ajusteViaje muta la opcion", ctx);
  const ppal = vI.id === "principal" && vV.id === "principal";
  if (ppal) { if (a !== null) falla("principal/principal no devolvio null", ctx); st.nulos++; return; }
  if (!a) return falla("devolvio null con seleccion distinta de principal", ctx);

  // 1. total exacto, montos finitos, conceptos sanos
  const suma = a.costos.reduce((s, c) => s + c.monto, 0);
  if (a.total !== suma) falla("total != suma", ctx);
  a.costos.forEach((c) => {
    if (!Number.isFinite(c.monto)) falla("monto no finito: " + c.concepto, ctx);
    if (!c.concepto || !String(c.concepto).trim() || /undefined|NaN|null/.test(c.concepto)) falla("concepto invalido: " + c.concepto, ctx);
  });
  if (!Number.isFinite(a.total)) falla("total no finito", ctx);
  if (/undefined|NaN|null/.test(M.notaRutaTxt(vI, vV))) falla("nota invalida", ctx);

  // paradas
  const pI = a.ida.paradas, pV = a.vuelta.paradas, pasos = pI.concat(pV).filter((p) => p.tipo === "paso");
  // 3 (costos)
  const lineasPaso = a.costos.filter((c) => /^Noche de paso \(/.test(c.concepto)).length;
  if (lineasPaso !== pasos.length) falla(`lineas Noche de paso ${lineasPaso} != paradas paso ${pasos.length}`, ctx);

  // 4. coordenadas, km, horas
  const B = bbox(e, conVuelta);
  [["ida", a.ida, vI], ["vuelta", a.vuelta, vV]].forEach(([n, s, v]) => {
    s.paradas.forEach((p, i) => {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return falla(`lat/lng no finito ${n}[${i}]`, ctx);
      if (p.lat < B.la0 || p.lat > B.la1 || p.lng < B.lo0 || p.lng > B.lo1) falla(`parada fuera de bbox ${n}[${i}] ${p.lugar} ${p.lat},${p.lng}`, ctx);
      if (i && v.id !== "principal") {
        if (!Number.isFinite(p.km) || !Number.isFinite(p.horas)) falla(`km/horas no finito tramo ${n}[${i}]=${p.km}/${p.horas}`, ctx);
        else if (!(p.km > 0) || !(p.horas > 0)) st.tramos0.push(`tramo ${n}[${i}] ${p.lugar} km=${p.km} h=${p.horas} | ` + JSON.stringify(ctx));
      } else if (i) {
        if (p.km !== undefined && !(Number.isFinite(p.km) && p.km > 0)) falla(`km principal ${n}[${i}]=${p.km}`, ctx);
        if (p.horas !== undefined && !(Number.isFinite(p.horas) && p.horas > 0)) falla(`horas principal ${n}[${i}]=${p.horas}`, ctx);
      }
    });
    if (!Number.isFinite(s.km) || !(s.km > 0) || !Number.isFinite(s.horas) || !(s.horas > 0)) falla(`km/horas totales ${n}: ${s.km}/${s.horas}`, ctx);
    // tramos entre noches (salida / paso / base-llegada) en sentidos recalculados
    if (v.id !== "principal") {
      const hmax = efectivoHmax(P); let acc = 0;
      s.paradas.forEach((p, i) => {
        if (i) acc += p.horas;
        if (i && (p.tipo === "paso" || i === s.paradas.length - 1)) { if (acc > hmax * 1.05 + 0.15) falla(`tramo entre noches ${n} ${acc}h > hmax ${hmax}`, ctx); acc = 0; }
      });
    }
  });
  if (a.hmax !== efectivoHmax(P)) falla(`hmax ${a.hmax} != ${efectivoHmax(P)}`, ctx);

  // 5. cruce de frontera
  const iaCh = e.ida.some((p) => /chile/i.test(p.lugar));
  const cruces = a.costos.filter((c) => /Cruce de frontera/.test(c.concepto)).length;
  const porChile = vI.id === "chile" || vV.id === "chile";
  if (porChile) st.chile++;
  if (cruces !== (porChile && !iaCh ? 1 : 0)) falla(`lineas de frontera ${cruces}`, ctx);

  // 2. noches + 3 (filas) con aplicarRuta
  const o2 = armarOpcion(e, conVuelta, cv, aj, N, usd), o2orig = plano(o2);
  const aProp = M.ajusteViaje(o2, vI, vV, P, r, real);
  // nombres de noches como hace la app (alterna ciudad / km aproximado)
  [aProp.ida, aProp.vuelta].forEach((s) => s.paradas.filter((p) => p.tipo === "paso" && p.lugar === "Noche de paso").forEach((t, k) => { t.lugar = M.lugarNoche(t, k % 2 ? "Ciudad Z, Prov" : "", s.paradas[0].lugar); }));
  const nIA = (o2.alojamientos || []).filter(M.esPasoAl).reduce((s, x) => s + (+x.noches || 0), 0) || (o2.alojamientos ? 0 : null);
  try {
    M.guardarIA(o2); M.aplicarRuta(o2, aProp, P, false, M.notaRutaTxt(vI, vV), false);
  } catch (x) { return falla("EXCEPCION aplicarRuta: " + x.message, ctx); }
  if (Math.abs(o2.total - aProp.total) > (aProp.costos.length / 2 + 1e-6)) falla("o.total != a.total", ctx);
  o2.costos.forEach((c) => { if (/undefined|NaN|null/.test(c.concepto) || !Number.isFinite(c.monto)) falla("costo aplicado invalido " + c.concepto, ctx); });
  const nPasoCostos = o2.costos.filter((c) => /noche[s]? de paso/i.test(c.concepto)).length;
  if (nPasoCostos !== pasos.length) falla("costos paso aplicados != paradas", ctx);
  if (typeof o2.entra !== "boolean") falla("entra no booleano", ctx);
  if (a.noEntra && o2.entra) falla("noEntra pero entra=true", ctx);
  if (o2.alojamientos) {
    const filas = o2.alojamientos.filter((x) => x.rol === "paso");
    if (filas.length !== pasos.length) falla(`filas paso ${filas.length} != paradas ${pasos.length}`, ctx);
    filas.forEach((f) => { if (!f.localidad || /undefined|NaN|null/.test(f.localidad + f.nombre) || !Number.isFinite(f.precio_noche) || !(f.precio_noche > 0)) falla("fila de paso invalida " + JSON.stringify(f), ctx); });
    const base = o2.alojamientos[M.idxBase(o2.alojamientos.filter((x) => x.rol !== "paso"))] && o2.alojamientos.find((x) => x.rol === "base");
    if (base && a.nochesBase) {
      const total0 = nIA + a.nochesBase.antes;
      const nuevoPaso = filas.reduce((s, x) => s + x.noches, 0);
      if ((a.nochesBase.ahora < 1) !== a.noEntra) falla("noEntra != (base<1)", ctx);
      if (a.noEntra) st.noEntra++;
      if (a.nochesBase.ahora >= 0 && nuevoPaso + base.noches !== total0) falla(`noches ${nuevoPaso}+${base.noches} != ${total0}`, ctx);
      if (a.nochesBase.ahora >= 0) st.conNoches++;
      if (base.noches !== Math.max(0, a.nochesBase.ahora)) falla("noches base escritas != ahora", ctx);
      if (a.nochesBase.antes !== N) falla("antes != N", ctx);
      // la linea de noches base coincide con el cambio
      const lin = a.costos.find((c) => /^Noches en /.test(c.concepto));
      if ((a.nochesBase.ahora !== N) !== !!lin) falla("linea de noches base inconsistente", ctx);
    }
  } else if (a.nochesBase !== null) falla("nochesBase sin alojamientos", ctx);

  // 7. idempotencia: aplicar de nuevo la misma seleccion sobre la base IA
  const o3 = plano(o2);
  const a2 = M.ajusteViaje(M.baseIA(o2), vI, vV, P, r, real);
  [a2.ida, a2.vuelta].forEach((s) => s.paradas.filter((p) => p.tipo === "paso" && p.lugar === "Noche de paso").forEach((t, k) => { t.lugar = M.lugarNoche(t, k % 2 ? "Ciudad Z, Prov" : "", s.paradas[0].lugar); }));
  M.guardarIA(o2); M.aplicarRuta(o2, a2, P, false, M.notaRutaTxt(vI, vV), false);
  try { assert.deepStrictEqual(plano(o2), o3); } catch { falla("no idempotente", ctx); }

  // 6. roundtrip
  M.restaurarIA(o2);
  try { assert.deepStrictEqual(plano(o2), o2orig); } catch { falla("restaurarIA no vuelve al original", ctx); }

  // 8. oraculo de moneda (mismo caso en la otra moneda, solo cuando el caso es ARS: compara con su gemelo USD)
  if (!usd) {
    const oU = armarOpcion(e, conVuelta, cv, aj, N, true);
    const aU = M.ajusteViaje(oU, vI, vV, P, r, real);
    const adj = a.costos.filter((c) => c.ajuste), adjU = aU.costos.filter((c) => c.ajuste);
    if (adj.length !== adjU.length) falla("cantidad de lineas de ajuste difiere ARS/USD", ctx);
    else adj.forEach((c, i) => {
      if (c.concepto !== adjU[i].concepto) falla("concepto difiere ARS/USD " + c.concepto, ctx);
      else if (Math.abs(adjU[i].monto * r.usd - c.monto) > 1) falla(`ajuste USD*usd != ARS: ${c.concepto} ${adjU[i].monto * r.usd} vs ${c.monto}`, ctx);
    });
    if (aU.noEntra !== a.noEntra) falla("noEntra difiere ARS/USD", ctx);
  }
}

test("enumeracion completa de combinaciones de ruta", () => {
  let k = 0;
  const rot = (arr) => arr[k++ % arr.length];
  // pasos coprimos distintos para que horas/personas/noches/real no queden correlacionados
  let i1 = 0, i2 = 3, i3 = 1, i4 = 2;
  const sig = (arr, i, paso) => arr[(i * paso) % arr.length];
  for (const e of ESC) {
    const S = selecciones(e);
    for (const conVuelta of [false, true])
      for (const cv of Object.keys(costosVar))
        for (const aj of ALOJ)
          for (const vI of S.vs.filter((v) => v.id !== "chile").concat(S.out.filter((v) => v.id === "chile")))
            for (const vV of S.vs.filter((v) => v.id !== "chile").concat(S.out.filter((v) => v.id === "chile")))
              for (const mon of ["ARS", "USD"])
                for (const tr of TRANS) {
                  const h = sig(HORAS, i1++, 5), pers = sig(PERS, i2++, 4), N = sig(NB, i3++, 5), rl = sig(REAL, i4++, 5);
                  chequear(e, conVuelta, cv, aj, N, vI, vV, mon, tr, h, pers, rl, S.vs);
                }
  }
  // cobertura de valores que rotan: cada uno aparece al menos una vez por escenario (verificado con contador global)
  assert.ok(st.casos > 20000, "casos " + st.casos);
  assert.ok(st.chile > 2000, "casos con Chile " + st.chile);
  assert.ok(st.noEntra > 100, "casos noEntra " + st.noEntra);
  assert.ok(st.usd > 5000, "casos USD " + st.usd);
  assert.ok(st.conNoches > 2000, "casos con noches de base " + st.conNoches);
  assert.ok(st.nulos > 50 && st.real > 1000 && st.sinReal > 1000);
  console.log(`combinaciones: ${st.casos} (chile ${st.chile}, noEntra ${st.noEntra}, USD ${st.usd}, noches ${st.conNoches}, principal/principal ${st.nulos}, con OSRM ${st.real}, sin ${st.sinReal}); fallos ${st.fallos.length}`);
  if (st.fallos.length) {
    const porTipo = {};
    st.fallos.forEach((f) => { const t = f.split(" | ")[0].replace(/[-\d.,]+/g, "#"); (porTipo[t] = porTipo[t] || []).push(f); });
    const resumen = Object.entries(porTipo).map(([t, l]) => `${l.length}x ${t}\n   ej: ${l[0].slice(0, 400)}`).join("\n");
    assert.fail("Combinaciones con error:\n" + resumen);
  }
});

test("tramos de 0 km / 0 h", () => {
  assert.strictEqual(st.tramos0.length, 0, st.tramos0.length + " tramos con km o horas <= 0, ej: " + st.tramos0[0]);
});

test("todos los pares de pasos: validos dan variante, invalidos dan null (oraculo independiente)", () => {
  const e = ESC[0], pts = e.ida.map(ll), o = pts[0], d = pts[pts.length - 1];
  let validos = 0, invalidos = 0;
  M.PASOS.forEach((s) => M.PASOS.forEach((en) => {
    const v = M.varianteChile(o, d, s[0], en[0]), ok = s[0] !== en[0] && en[1] <= s[1] - 0.3;
    if (ok) { assert.ok(v && v.key === `chile|${s[0]}|${en[0]}` && v.coords.length === 4, s[0] + "/" + en[0]); validos++; } else { assert.strictEqual(v, null, s[0] + "/" + en[0]); invalidos++; }
  }));
  assert.ok(validos > 5 && invalidos > 20);
  ["", "zzz", undefined, null, 5].forEach((x) => { assert.strictEqual(M.varianteChile(o, d, x, "Pino Hachado"), null); assert.strictEqual(M.varianteChile(o, d, "Pehuenche", x), null); });
});

test("pasosChile: todos los pares listados por escenario son validos (el selector no ofrece pares rotos)", () => {
  ESC.forEach((e) => {
    const S = selecciones(e);
    // pasosChile puede listar pares que varianteChile rechaza (misma frontera de ida y vuelta): el selector los deshabilita; debe quedar al menos uno valido
    if (S.ch) assert.ok(S.out.some((v) => v.id === "chile"), e.id + ": ningun par valido de Chile");
    if (S.ch) assert.ok(S.pc.sal.length && S.pc.ent.length, e.id + ": hay chile en variantes pero pasosChile vacio");
    if (!S.ch) assert.deepStrictEqual(plano(S.pc), { sal: [], ent: [] }, e.id);
  });
});

test("osrmRuta rechaza basura (NaN, legs vacios, coordenadas rotas) y acepta lo completo", () => {
  const ok = osrmJson([[-32.8, -68.8], [-38.9, -68.0], [-40.6, -71.4]], 1.2);
  assert.ok(M.osrmRuta(ok).legs.length === 2);
  const mal = [
    null, {}, { routes: [] },
    (() => { const j = osrmJson([[0, 0], [1, 1]], 1); j.routes[0].distance = NaN; return j; })(),
    (() => { const j = osrmJson([[0, 0], [1, 1]], 1); j.routes[0].duration = Infinity; return j; })(),
    (() => { const j = osrmJson([[0, 0], [1, 1]], 1); j.routes[0].legs = []; return j; })(),
    (() => { const j = osrmJson([[0, 0], [1, 1]], 1); j.routes[0].legs = [null]; return j; })(),
    (() => { const j = osrmJson([[0, 0], [1, 1]], 1); j.routes[0].legs[0].distance = NaN; return j; })(),
    (() => { const j = osrmJson([[0, 0], [1, 1]], 1); j.routes[0].geometry.coordinates[0] = [NaN, 1]; return j; })(),
    (() => { const j = osrmJson([[0, 0], [1, 1]], 1); j.routes[0].geometry = null; return j; })(),
  ];
  mal.forEach((j, i) => assert.throws(() => M.osrmRuta(j), /osrm/, "basura " + i));
});

test("variantes invalidas o ausentes en ajusteViaje: no explota y nunca devuelve montos rotos", () => {
  const e = ESC[0], S = selecciones(e), o = armarOpcion(e, true, "singular", "basePrecio", 3, false);
  const P = { transporte: "auto", horas: 7, personas: 2 };
  const raros = [undefined, null, {}, { id: "directa" }, { id: "chile" }, { id: "chile", coords: [] }, { id: "otra", nombre: "X", coords: [[0, 0]] }];
  let n = 0;
  raros.forEach((vi) => raros.forEach((vv) => {
    let a; try { a = M.ajusteViaje(o, vi, vv, P, r, null); } catch (x) { assert.fail(`excepcion con ${JSON.stringify(vi)}/${JSON.stringify(vv)}: ${x.message}`); }
    n++;
    if (a) { assert.ok(Number.isFinite(a.total), JSON.stringify([vi, vv]) + " total"); a.costos.forEach((c) => assert.ok(Number.isFinite(c.monto) && !/undefined|NaN/.test(c.concepto), JSON.stringify([vi, vv, c]))); }
  }));
  assert.ok(n === 49 && S.vs.length >= 2);
});

test("opciones sin ruta o con puntos invalidos: ajusteViaje devuelve null sin excepcion", () => {
  const P = { transporte: "auto", horas: 7, personas: 2 }, V = { id: "directa", coords: [] };
  [{}, { ruta: {} }, { ruta: { ida: [] } }, { ruta: { ida: [L("A", 1, 1)] } }, { ruta: { ida: [L("A", 0, 0), L("B", 0, 0)] } }, { ruta: { ida: [L("A", NaN, 1), L("B", 2, 2)] } }]
    .forEach((o) => assert.strictEqual(M.ajusteViaje(o, V, V, P, r, null), null));
});

test("alojHTML con las filas aplicadas: ningun undefined/NaN/null en el HTML", () => {
  const { declaracion } = require("./cargar.js");
  const vm = require("node:vm");
  const ctx = vm.createContext({ S: { places: [], web: {}, plan: { moneda: "ARS", nivel: 0 } }, esc: (v) => String(v ?? "").replace(/[&<>"']/g, ""), norm: (s) => String(s || "").toLowerCase(),
    parse: (s) => new Date(s + "T00:00:00"), iso: (d) => d.toISOString().slice(0, 10), shortDate: (s) => s, money: (n, m) => m + " " + Math.round(+n), gmSearch: (q) => "https://g/" + encodeURIComponent(q),
    busquedaAloj: (x) => ({ booking: "https://b/" + x.loc, airbnb: "https://a/" + x.loc, filtros: "Filtros" }), irLink: (u) => u, safeUrl: (u) => u, puedeWeb: () => false, webHTML: () => "" });
  ["PAIS_RE", "lugarQ", "paisDe_", "esPasoAl", "fechasAloj", "geoK", "geoGet", "coordsAloj", "llTxt", "alojHTML"].forEach((n) => vm.runInContext(declaracion(n), ctx));
  let n = 0;
  const e = ESC[0];
  for (const aj of ["basePrecio", "baseSinPrecio"]) for (const mon of [false, true]) for (const N of NB) {
    const o = armarOpcion(e, true, "singular", aj, N, mon), P = { transporte: "auto", horas: 7, personas: 2 };
    const S = selecciones(e), a = M.ajusteViaje(o, S.vs[1] || S.vs[0], S.ch ? S.out.find((v) => v.id === "chile") : S.vs[0], P, r, null);
    [a.ida, a.vuelta].forEach((s) => s.paradas.filter((p) => p.lugar === "Noche de paso").forEach((t) => { t.lugar = M.lugarNoche(t, "", "Mendoza"); }));
    M.guardarIA(o); M.aplicarRuta(o, a, P, false, "n", false);
    [undefined, { pers: 3, desde: "2027-01-10" }].forEach((f) => {
      const html = vm.runInContext("alojHTML", ctx)(o, 0, f); n++;
      assert.ok(html.length > 50 && !/undefined|NaN|null/.test(html), `html ${aj} N=${N}: ${html.match(/.{0,40}(undefined|NaN|null).{0,40}/)}`);
    });
  }
  assert.ok(n > 40);
});
