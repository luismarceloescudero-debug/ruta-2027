//! Protocolo de lineas entre el comparador de Node y el binario. Una linea por caso, campos separados por TAB
//! (en el texto, `\t` `\n` `\` van escapados). Entrada: `id fn arg...`. Salida: `id OK valor` o `id ERR mensaje`.
//! `-` en un campo numerico es «sin dato». Los parametros `r` van al final como `clave=valor`.
use crate::dinero::*;
use crate::frac::{dato, Error, Frac, R};
use crate::texto::precio_noche;

fn desescapar(s: &str) -> String {
    let (mut o, mut it) = (String::new(), s.chars());
    while let Some(c) = it.next() {
        if c != '\\' { o.push(c); continue; }
        match it.next() { Some('t') => o.push('\t'), Some('n') => o.push('\n'), Some(x) => o.push(x), None => o.push('\\') }
    }
    o
}
fn entero(s: &str) -> R<i64> { s.parse::<i64>().or_else(|_| dato(format!("entero malo: {s}"))) }
fn opcional(s: &str) -> R<Option<Frac>> { if s == "-" { Ok(None) } else { Frac::parse(s).map(Some) } }
fn prm(c: &[&str]) -> R<Prm> {
    Prm::de_pares(&c.iter().filter_map(|x| x.split_once('=')).map(|(k, v)| (k.to_string(), v.to_string())).collect::<Vec<_>>())
}
fn arg<'a>(c: &[&'a str], i: usize) -> R<&'a str> { c.get(i).copied().map_or_else(|| dato(format!("falta el campo {i}")), Ok) }

fn calcular(fun: &str, c: &[&str]) -> R<String> {
    match fun {
        "precioNoche" => Ok(match precio_noche(arg(c, 0)?, arg(c, 1)?, arg(c, 2)?, &prm(&c[4..])?, entero(arg(c, 3)?)?)? { Some(v) => v.to_string(), None => "null".into() }),
        "aMoneda" => {
            let de = if arg(c, 1)?.is_empty() { None } else { Some(Moneda::parse(c[1])?) };
            Ok(a_moneda(Frac::parse(arg(c, 0)?)?, de, Moneda::parse(arg(c, 2)?)?, &prm(&c[3..])?)?.to_string())
        }
        "costoViaje" => {
            let pais = match arg(c, 4)? { "Argentina" => Pais::Argentina, "Chile" => Pais::Chile, _ => Pais::Otro };
            let plan = Plan { transporte: Transporte::parse(arg(c, 0)?)?, pers: entero(arg(c, 1)?)?, noches: entero(arg(c, 2)?)? };
            let d = Destino { km: opcional(arg(c, 3)?)?, pais, cruza: arg(c, 5)? == "1", noches_dest: entero(arg(c, 6)?)?, noches_paso: entero(arg(c, 7)?)?,
                precio_noche: opcional(arg(c, 8)?)?, acts: opcional(arg(c, 9)?)?, peajes: opcional(arg(c, 10)?)? };
            let k = costo_viaje(&plan, &d, &prm(&c[11..])?)?;
            Ok(format!("{};{}", k.total, k.filas.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(",")))
        }
        "rangoDeFilas" => {
            let n = entero(arg(c, 0)?)? as usize;
            let filas = (0..n).map(|i| Ok(Fila { rubro: Rubro::parse(arg(c, 1 + 4 * i)?), origen: Origen::parse(arg(c, 2 + 4 * i)?)?, sem: Sem::parse(arg(c, 3 + 4 * i)?)?, centavos: entero(arg(c, 4 + 4 * i)?)? })).collect::<R<Vec<_>>>()?;
            let r = rango_de_filas(&filas)?;
            Ok(format!("{},{},{}", r.min.centavos()?, r.prob.centavos()?, r.max.centavos()?))
        }
        _ => dato(format!("funcion desconocida: {fun}")),
    }
}
/// Una linea de entrada a una linea de salida. Un error NUNCA se vuelve 0: sale como `ERR`.
pub fn linea(l: &str) -> String {
    let campos: Vec<String> = l.split('\t').map(desescapar).collect();
    let c: Vec<&str> = campos.iter().map(|x| x.as_str()).collect();
    let id = c.first().copied().unwrap_or("");
    match c.get(1).map_or_else(|| dato("falta la funcion"), |f| calcular(f, &c[2..])) {
        Ok(v) => format!("{id}\tOK\t{v}"),
        Err(Error::Desborde) => format!("{id}\tERR\tdesborde"),
        Err(Error::Dato(m)) => format!("{id}\tERR\t{}", m.replace(['\t', '\n'], " ")),
    }
}
