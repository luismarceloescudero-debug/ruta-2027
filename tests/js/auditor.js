// Auditor independiente (docs/specs/cuentas-reales.md, seccion 6): recalcula el costo de una base POR OTRO CAMINO que `evaluar`:
// una tabla de filas {rubro, cantidad, unidad, precio} sumadas en centavos enteros. No comparte codigo con index.html;
// solo recibe km y los parametros (PRM) y devuelve el total en ARS. Si `evaluar` y este auditor discrepan, uno de los dos tiene un error.
const aCentavos = (pesos) => Math.round(pesos * 100);

// caso = { transporte: "auto"|"micro"|"avion", km, noches, nochesDestino, nochesPaso, personas, pais: "Argentina"|"Chile"|..., cruzaFrontera,
//          precioNoche (ARS por noche para TODO el grupo, ya convertido) }
function filas(caso, prm) {
  const personas = Math.max(1, caso.personas), habitaciones = Math.max(1, Math.ceil(personas / 2));
  const dias = caso.noches + 1, f = [];
  if (!(caso.km >= 0)) { /* sin km no hay traslado */ }
  else if (caso.transporte === "auto") {
    const kmTotal = 2 * caso.km + 40 * Math.max(0, caso.noches - 1);
    f.push({ rubro: "nafta", cantidad: kmTotal / 100 * prm.consumo, unidad: "litro", precio: prm.nafta });
    f.push({ rubro: "peajes", cantidad: kmTotal / 100, unidad: "100 km", precio: prm.peaje });
  } else if (caso.transporte === "micro") {
    f.push({ rubro: "micro", cantidad: 2 * caso.km * personas, unidad: "km y persona", precio: prm.micro });
  } else {
    f.push({ rubro: "avion", cantidad: personas, unidad: "persona", precio: prm.avionFijo + caso.km * prm.avionKm });
  }
  if (caso.cruzaFrontera) f.push({ rubro: "frontera", cantidad: 1, unidad: "viaje", precio: prm.frontera });
  if (caso.precioNoche > 0) f.push({ rubro: "alojamiento", cantidad: Math.max(0, caso.nochesDestino), unidad: "noche (todo el grupo)", precio: caso.precioNoche });
  if (caso.nochesPaso) f.push({ rubro: "noches de paso", cantidad: 2 * caso.nochesPaso * habitaciones, unidad: "noche (habitacion)", precio: prm.aloj0 });
  const comida = caso.pais === "Argentina" ? prm.comAR : caso.pais === "Chile" ? prm.comCL : prm.comOT;
  f.push({ rubro: "comida", cantidad: personas * dias, unidad: "persona y dia", precio: comida });
  if (caso.actividades > 0) f.push({ rubro: "actividades", cantidad: 1, unidad: "grupo", precio: caso.actividades });
  return f;
}
// Devuelve el total en pesos (con 2 decimales) y el desglose.
function totalARS(caso, prm) {
  const f = filas(caso, prm);
  const centavos = f.reduce((a, x) => a + aCentavos(x.cantidad * x.precio), 0);
  return { total: centavos / 100, filas: f };
}
module.exports = { totalARS, filas, aCentavos };
