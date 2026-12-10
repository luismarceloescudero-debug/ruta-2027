//! Lector de textos de precio sin regex: `leerMonto` y `precioNoche` como en `src/nucleo.js`.
//! Trabaja en unidades UTF-16 (como JS) para que las ventanas de 12 caracteres coincidan.
use crate::dinero::{a_ars, Moneda, Prm};
use crate::frac::{dato, Error, Frac, R};
use std::cmp::Ordering::{Greater, Less};

type U = [u16];
fn lc(c: u16) -> u16 { if (65..=90).contains(&c) { c + 32 } else { c } }
fn dig(c: u16) -> bool { (48..=57).contains(&c) }
fn esp(c: u16) -> bool { matches!(c, 9..=13 | 32 | 0xa0 | 0x1680 | 0x2000..=0x200a | 0x2028 | 0x2029 | 0x202f | 0x205f | 0x3000 | 0xfeff) }
fn pal(c: u16) -> bool { dig(c) || (65..=90).contains(&c) || (97..=122).contains(&c) || c == 95 }
/// `s` desde `i` empieza con `p` (ASCII en minuscula), sin distinguir mayusculas.
fn emp(s: &U, i: usize, p: &str) -> bool { s.len() >= i + p.len() && p.bytes().enumerate().all(|(k, x)| lc(s[i + k]) == x as u16) }
fn alguna(s: &U, i: usize, ps: &[&str]) -> Option<usize> { ps.iter().find(|p| emp(s, i, p)).map(|p| p.len()) }
fn saltar(s: &U, mut i: usize) -> usize { while i < s.len() && esp(s[i]) { i += 1; } i }
/// `\b` en la posicion `i`.
fn limite(s: &U, i: usize) -> bool { (i > 0 && pal(s[i - 1])) != (i < s.len() && pal(s[i])) }
fn hay(s: &U, p: &str) -> bool { (0..s.len()).any(|i| emp(s, i, p)) }
fn entero(d: &U) -> R<i128> {
    d.iter().try_fold(0i128, |a, c| a.checked_mul(10)?.checked_add((*c - 48) as i128)).ok_or(Error::Desborde)
}

/// Numero con puntos de miles o sin ellos, y decimales con coma, desde `j`. Devuelve (fin, valor entero).
fn numero(s: &U, j: usize) -> R<Option<(usize, i128)>> {
    let mut k = j;
    while k < s.len() && dig(s[k]) && k - j < 3 { k += 1; }
    let (mut e, mut grupos) = (k, 0);
    if k > j {
        while e + 4 <= s.len() && (s[e] == 46 || esp(s[e])) && s[e + 1..e + 4].iter().all(|c| dig(*c)) { e += 4; grupos += 1; }
    }
    let fin = if grupos > 0 { e } else {
        let mut f = j;
        while f < s.len() && dig(s[f]) { f += 1; }
        if f == j { return Ok(None); }
        f
    };
    let v = entero(&s[j..fin].iter().copied().filter(|c| dig(*c)).collect::<Vec<_>>())?;
    let mut f = fin;
    if f + 1 < s.len() && s[f] == 44 && dig(s[f + 1]) {
        f += 1;
        while f < s.len() && dig(s[f]) { f += 1; }
    }
    Ok(Some((f, v)))
}
/// El monto que empieza en `i` (con marca de moneda o sin ella): (fin, valor, lleva marca).
fn monto_en(s: &U, i: usize) -> R<Option<(usize, i128, bool)>> {
    if let Some(l) = alguna(s, i, &["us$", "usd", "u$s", "r$", "clp", "uyu", "ars", "brl", "$"]) {
        if let Some((f, v)) = numero(s, saltar(s, i + l))? { return Ok(Some((f, v, true))); }
    }
    Ok(numero(s, saltar(s, i))?.map(|(f, v)| (f, v, false)))
}
/// Lo que sigue al numero (12 unidades): noches, personas, dias, horas, «a 18», am/pm o «:» lo vuelven una cantidad, no un precio.
fn no_es_precio(t: &U) -> bool {
    let i = saltar(t, 0);
    let a = |k: usize| t.get(i + k).map(|c| lc(*c));
    emp(t, i, "noche") || emp(t, i, "persona") || (emp(t, i, "pers") && limite(t, i + 4)) || emp(t, i, "hora") || (emp(t, i, "am") && limite(t, i + 2)) || (emp(t, i, "pm") && limite(t, i + 2))
        || a(0) == Some(58) || (a(0) == Some(100) && matches!(t.get(i + 1), Some(105 | 73 | 0xed | 0xcd)) && a(2) == Some(97))
        || (emp(t, i, "h") && (limite(t, i + 1) || (emp(t, i + 1, "s") && limite(t, i + 2))))
        || (a(0) == Some(97) && t.get(i + 1).is_some_and(|c| esp(*c)) && t.get(saltar(t, i + 1)).is_some_and(|c| dig(*c)))
}
/// Manda el monto con marca de moneda; sin marca, el mayor que no sea una cantidad. `None` si no hay ninguno.
pub fn leer_monto(s: &U) -> R<Option<i128>> {
    let (mut marcado, mut suelto, mut i) = (None, None, 0);
    while i < s.len() {
        match monto_en(s, i)? {
            Some((f, v, true)) => { marcado = marcado.or(Some(v)); i = f; }
            Some((f, v, false)) => { if !no_es_precio(&s[f..(f + 12).min(s.len())]) && suelto.is_none_or(|x| v > x) { suelto = Some(v); } i = f; }
            None => i += 1,
        }
    }
    Ok(marcado.or(suelto))
}

/// «N noches» con N entero: (donde empieza, N).
fn noches(s: &U) -> R<Option<(usize, i128)>> {
    for i in 0..s.len() {
        let mut k = i;
        while k < s.len() && dig(s[k]) { k += 1; }
        if k > i && emp(s, saltar(s, k), "noches") { return Ok(Some((i, entero(&s[i..k])?))); }
    }
    Ok(None)
}
fn por_noche(s: &U) -> bool {
    (0..s.len()).any(|i| alguna(s, i, &["por", "la", "x", "/", "cada"]).is_some_and(|l| { let k = saltar(s, i + l); emp(s, k, "noche") && limite(s, k + 5) }))
}
fn primera_marca(s: &U) -> Option<usize> {
    (0..s.len()).find(|&i| dig(s[i]) || s[i] == 36 || alguna(s, i, &["usd", "us$", "u$s", "clp", "r$", "uyu"]).is_some())
}
fn capacidad(s: &U) -> R<i128> {
    for i in 0..s.len() {
        if !emp(s, i, "para") { continue; }
        let k = saltar(s, i + 4);
        let mut f = k;
        while f < s.len() && dig(s[f]) { f += 1; }
        if f > k { return entero(&s[k..f]); }
    }
    Ok(0)
}
fn por_persona(s: &U) -> bool {
    (0..s.len()).any(|i| {
        let conj = |ps: &[&str]| alguna(s, i, ps).is_some_and(|l| emp(s, saltar(s, i + l), "persona"));
        conj(&["por", "x", "p/", "cada", "/"]) || (emp(s, i, "c/u") && limite(s, i + 3)) || (emp(s, i, "por") && i + 3 < s.len() && esp(s[i + 3]) && emp(s, saltar(s, i + 3), "pax"))
    })
}
fn por_semana(s: &U) -> bool {
    (0..s.len()).any(|i| emp(s, i, "semanal") || alguna(s, i, &["por", "la", "x", "/"]).is_some_and(|l| emp(s, saltar(s, i + l), "semana")))
}
fn fin_de_semana(s: &U) -> bool {
    (0..s.len()).any(|i| {
        let k = saltar(s, i + 3);
        emp(s, i, "finde") || (emp(s, i, "fin") && (emp(s, k, "semana") || (emp(s, k, "de") && emp(s, saltar(s, k + 2), "semana"))))
    })
}
fn moneda_de(s: &U, region: &str) -> Moneda {
    if hay(s, "usd") || hay(s, "us$") || hay(s, "u$s") { Moneda::Usd }
    else if hay(s, "clp") || region == "Chile" { Moneda::Clp }
    else if hay(s, "r$") || hay(s, "brl") || region == "Brasil" { Moneda::Brl }
    else if hay(s, "uyu") { Moneda::Uyu }
    else { Moneda::Ars }
}

/// Precio por noche de un alojamiento, en centavos (todo el grupo). `None` si no es alojamiento, no hay monto o no es creible (8.000 a 3.000.000).
pub fn precio_noche(tipo: &str, precio: &str, region: &str, r: &Prm, pers: i64) -> R<Option<i64>> {
    let s: Vec<u16> = precio.encode_utf16().collect();
    if s.is_empty() || tipo != "alojamiento" { return Ok(None); }
    let Some(m) = leer_monto(&s)?.filter(|m| *m != 0) else { return Ok(None) };
    let mut v = a_ars(Frac::ent(m), moneda_de(&s, region), r)?;
    // «$X (2 personas, N noches)»: el monto es de TODA la estadia (N >= 2, sin «la/por/x noche», monto antes que las noches).
    if let Some((idx, n)) = noches(&s)? {
        if n >= 2 && !por_noche(&s) && primera_marca(&s).is_some_and(|q| q < idx) { v = v.div(Frac::ent(n))?; }
    }
    let cap = capacidad(&s)?;
    let pers = pers as i128;
    v = if por_persona(&s) { v.mul(Frac::ent(pers))? } else { v.mul(Frac::ent(1.max((pers + (if cap > 0 { cap } else { 2 }) - 1).div_euclid(if cap > 0 { cap } else { 2 }))))? };
    if por_semana(&s) && !fin_de_semana(&s) { v = v.div(Frac::ent(7))?; }
    if v.cmp(Frac::ent(8000))? == Less || v.cmp(Frac::ent(3_000_000))? == Greater { return Ok(None); }
    v.centavos().map(Some)
}
/// Para los mensajes de error del binario.
pub fn leer_monto_txt(t: &str) -> R<Option<i128>> {
    if t.is_empty() { return dato("texto vacio"); }
    leer_monto(&t.encode_utf16().collect::<Vec<_>>())
}
