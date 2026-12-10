//! Cuentas de plata: monedas como enum (el `match` obliga a cubrir cada una), centavos i64, fracciones exactas.
use crate::frac::{dato, Error, Frac, R};
use std::cmp::Ordering::Greater;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Moneda { Ars, Usd, Clp, Brl, Uyu }
impl Moneda {
    pub fn parse(s: &str) -> R<Moneda> {
        match s {
            "ARS" => Ok(Moneda::Ars), "USD" => Ok(Moneda::Usd), "CLP" => Ok(Moneda::Clp), "BRL" => Ok(Moneda::Brl), "UYU" => Ok(Moneda::Uyu),
            _ => dato(format!("moneda desconocida: {s}")),
        }
    }
}

/// Parametros del plan (`r` en JS). Todo exacto.
#[derive(Debug, Clone)]
pub struct Prm {
    pub usd: Frac, pub clp: Frac, pub brl: Frac, pub uyu: Frac, pub nafta: Frac, pub consumo_ruta: Frac, pub consumo_ciudad: Frac,
    pub frontera: Frac, pub micro: Frac, pub avion_fijo: Frac, pub avion_km: Frac, pub aloj0: Frac, pub com_ar: Frac, pub com_cl: Frac, pub com_ot: Frac,
}
impl Prm {
    /// Arma los parametros desde pares clave=valor; falta una clave y es un error (no hay valor por defecto escondido).
    pub fn de_pares(p: &[(String, String)]) -> R<Prm> {
        let g = |k: &str| -> R<Frac> {
            match p.iter().find(|(a, _)| a == k) { Some((_, v)) => Frac::parse(v), None => dato(format!("falta el parametro {k}")) }
        };
        Ok(Prm { usd: g("usd")?, clp: g("clp")?, brl: g("brl")?, uyu: g("uyu")?, nafta: g("nafta")?, consumo_ruta: g("consumoRuta")?, consumo_ciudad: g("consumoCiudad")?,
            frontera: g("frontera")?, micro: g("micro")?, avion_fijo: g("avionFijo")?, avion_km: g("avionKm")?, aloj0: g("aloj0")?, com_ar: g("comAR")?, com_cl: g("comCL")?, com_ot: g("comOT")? })
    }
    fn tasa(&self, m: Moneda) -> Frac {
        match m { Moneda::Ars => Frac::ent(1), Moneda::Usd => self.usd, Moneda::Clp => self.clp, Moneda::Brl => self.brl, Moneda::Uyu => self.uyu }
    }
}

pub fn a_ars(v: Frac, cur: Moneda, r: &Prm) -> R<Frac> { v.mul(r.tasa(cur)) }
/// De una moneda (o la del plan si no se dice) a la del plan, pasando una sola vez por pesos. Devuelve centavos.
pub fn a_moneda(v: Frac, de: Option<Moneda>, a: Moneda, r: &Prm) -> R<i64> {
    a_ars(v, de.unwrap_or(a), r)?.div(r.tasa(a))?.centavos()
}
/// Litros de nafta: ida y vuelta en ruta + 40 km por dia de destino en ciudad.
pub fn litros_viaje(km: Frac, n: i64, r: &Prm) -> R<Frac> {
    let ruta = Frac::ent(2).mul(km)?.mul(r.consumo_ruta)?;
    let ciudad = Frac::ent(40 * (n - 1).max(0) as i128).mul(r.consumo_ciudad)?;
    ruta.add(ciudad)?.div(Frac::ent(100))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Transporte { Auto, Micro, Avion }
impl Transporte {
    pub fn parse(s: &str) -> R<Transporte> {
        match s { "auto" => Ok(Transporte::Auto), "micro" => Ok(Transporte::Micro), "avion" => Ok(Transporte::Avion), _ => dato(format!("transporte desconocido: {s}")) }
    }
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Pais { Argentina, Chile, Otro }
#[derive(Debug, Clone, Copy)]
pub struct Plan { pub transporte: Transporte, pub pers: i64, pub noches: i64 }
#[derive(Debug, Clone, Copy)]
pub struct Destino {
    pub km: Option<Frac>, pub pais: Pais, pub cruza: bool, pub noches_dest: i64, pub noches_paso: i64,
    pub precio_noche: Option<Frac>, pub acts: Option<Frac>, pub peajes: Option<Frac>,
}
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Costo { pub total: i64, pub filas: Vec<i64> }

/// Presupuesto de un viaje. Una fila entra solo con cantidad y precio positivos: sin dato no hay fila, nunca un 0 inventado.
pub fn costo_viaje(plan: &Plan, d: &Destino, r: &Prm) -> R<Costo> {
    let pers = plan.pers.max(1) as i128;
    let cuartos = (pers + 1) / 2;
    let n = plan.noches.max(0);
    let mut filas: Vec<i64> = Vec::new();
    let mut fila = |cant: Frac, precio: Option<Frac>| -> R<()> {
        if let Some(p) = precio {
            if cant.n > 0 && p.n > 0 { filas.push(cant.mul(p)?.centavos()?); }
        }
        Ok(())
    };
    if let Some(km) = d.km.filter(|k| k.n >= 0) {
        match plan.transporte {
            Transporte::Auto => fila(litros_viaje(km, n, r)?, Some(r.nafta))?,
            Transporte::Micro => fila(Frac::ent(2).mul(km)?.mul(Frac::ent(pers))?, Some(r.micro))?,
            Transporte::Avion => fila(Frac::ent(pers), Some(r.avion_fijo.add(km.mul(r.avion_km)?)?))?,
        }
    }
    fila(Frac::ent(1), d.peajes)?;
    if d.cruza { fila(Frac::ent(1), Some(r.frontera))?; }
    fila(Frac::ent(d.noches_dest.max(0) as i128), d.precio_noche)?;
    fila(Frac::ent(2 * d.noches_paso as i128 * cuartos), Some(r.aloj0))?;
    let comida = match d.pais { Pais::Argentina => r.com_ar, Pais::Chile => r.com_cl, Pais::Otro => r.com_ot };
    fila(Frac::ent(pers * (n as i128 + 1)), Some(comida))?;
    fila(Frac::ent(1), d.acts)?;
    let total = filas.iter().try_fold(0i64, |a, x| a.checked_add(*x)).ok_or(Error::Desborde)?;
    Ok(Costo { total, filas })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Rubro { Nafta, Peajes, Frontera, Micro, Avion, Alojamiento, NochesPaso, Comida, Actividades, Otro }
impl Rubro {
    pub fn parse(s: &str) -> Rubro {
        match s {
            "nafta" => Rubro::Nafta, "peajes" => Rubro::Peajes, "cruce de frontera" => Rubro::Frontera, "micro" => Rubro::Micro, "avion" => Rubro::Avion,
            "alojamiento" => Rubro::Alojamiento, "noches de paso" => Rubro::NochesPaso, "comida" => Rubro::Comida, "actividades" => Rubro::Actividades, _ => Rubro::Otro,
        }
    }
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Origen { Supuesto, Oficial, Web, Manual, Guardado, Ia, Cotizacion }
impl Origen {
    pub fn parse(s: &str) -> R<Origen> {
        match s {
            "supuesto" => Ok(Origen::Supuesto), "oficial" => Ok(Origen::Oficial), "web" => Ok(Origen::Web), "manual" => Ok(Origen::Manual),
            "guardado" => Ok(Origen::Guardado), "ia" => Ok(Origen::Ia), "cotizacion" => Ok(Origen::Cotizacion), _ => dato(format!("origen desconocido: {s}")),
        }
    }
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Sem { Rojo, Amarillo, Verde }
impl Sem {
    pub fn parse(s: &str) -> R<Sem> {
        match s { "rojo" => Ok(Sem::Rojo), "amarillo" => Ok(Sem::Amarillo), "verde" => Ok(Sem::Verde), _ => dato(format!("semaforo desconocido: {s}")) }
    }
}
#[derive(Debug, Clone, Copy)]
pub struct Fila { pub rubro: Rubro, pub origen: Origen, pub sem: Sem, pub centavos: i64 }
/// Minimo, probable y maximo del total, en pesos exactos.
#[derive(Debug, Clone, Copy)]
pub struct Rango { pub min: Frac, pub prob: Frac, pub max: Frac }

/// Incertidumbre en por ciento, segun el rubro y de donde sale el dato (la tabla INCERT de JS; sin entrada, 30).
fn incert(f: &Fila) -> i128 {
    use Origen::*; use Rubro::*;
    let p = match (f.rubro, f.origen) {
        (Nafta, Supuesto) => 20, (Nafta, Oficial) => 5, (Nafta, Web) => 10, (Peajes, Manual) => 10, (Frontera, Supuesto) => 20, (Micro, Supuesto) => 25,
        (Avion, Supuesto) => 35, (Alojamiento, Cotizacion) => 5, (Alojamiento, Web) => 15, (Alojamiento, Guardado) | (Alojamiento, Ia) => 25,
        (Alojamiento, Supuesto) | (NochesPaso, Supuesto) => 40, (Comida, Supuesto) => 25, (Actividades, Guardado) => 20, (Actividades, Web) => 15,
        (Actividades, Supuesto) => 30, _ => 30,
    };
    if f.origen == Guardado && f.sem == Sem::Rojo { p.max(40) } else { p }
}
/// El rango del total es la suma de los extremos de cada fila (la cuenta mas conservadora). Un monto negativo es un dato malo.
pub fn rango_de_filas(filas: &[Fila]) -> R<Rango> {
    let (mut mn, mut pr, mut mx) = (Frac::ent(0), Frac::ent(0), Frac::ent(0));
    for f in filas {
        if f.centavos < 0 { return dato("monto negativo"); }
        let (v, p) = (Frac::new(f.centavos as i128, 100)?, incert(f));
        mn = mn.add(v.mul(Frac::new(100 - p, 100)?)?)?;
        pr = pr.add(v)?;
        mx = mx.add(v.mul(Frac::new(100 + p, 100)?)?)?;
    }
    Ok(Rango { min: mn, prob: pr, max: mx })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Veredicto { Entra, TalVez, SePasa }
/// Conservador: «entra» solo si entra el MAXIMO; «tal vez» si entra el probable. Sin rango o sin tope es `None`, no un veredicto inventado.
pub fn veredicto_de(r: Option<&Rango>, tope: Option<Frac>) -> R<Option<Veredicto>> {
    let (Some(r), Some(t)) = (r, tope) else { return Ok(None) };
    Ok(Some(if r.max.cmp(t)? != Greater { Veredicto::Entra } else if r.prob.cmp(t)? != Greater { Veredicto::TalVez } else { Veredicto::SePasa }))
}
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Modo { Exacto, Aprox }
/// Con presupuesto aproximado el tope sube 15 %.
pub fn tope_de(modo: Modo, monto: Frac) -> R<Frac> {
    match modo { Modo::Aprox => monto.mul(Frac::new(115, 100)?), Modo::Exacto => Ok(monto) }
}

/// Un mes del indice de precios (IPC) de la referencia.
#[derive(Debug, Clone)]
pub struct Ipc { pub mes: String, pub indice: Frac }
fn mes_ok(m: &str) -> bool {
    let b = m.as_bytes();
    b.len() == 7 && b[4] == b'-' && b.iter().enumerate().all(|(i, c)| i == 4 || c.is_ascii_digit())
}
/// Precio de hoy = precio de entonces x IPC(ultimo mes) / IPC(mes del precio). Sin indice de ese mes: `None`, nunca se inventa.
pub fn ipc_factor(ipc: &[Ipc], mes: &str) -> R<Option<Frac>> {
    let (Some(ult), true) = (ipc.last(), mes_ok(mes)) else { return Ok(None) };
    if mes >= ult.mes.as_str() { return Ok(Some(Frac::ent(1))); }
    match ipc.iter().find(|m| m.mes == mes) {
        Some(x) if x.indice.cmp(Frac::ent(0))? == Greater && ult.indice.cmp(Frac::ent(0))? == Greater => Ok(Some(ult.indice.div(x.indice)?)),
        _ => Ok(None),
    }
}
