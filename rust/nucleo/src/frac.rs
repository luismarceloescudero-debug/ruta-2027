//! Fracciones exactas con i128: la plata nunca pasa por f64. Un dato malo es un `Error`, nunca un 0 callado.
use std::cmp::Ordering;

#[derive(Debug, Clone, PartialEq)]
pub enum Error {
    Desborde,
    Dato(String),
}
pub type R<T> = Result<T, Error>;
pub fn dato<T>(m: impl Into<String>) -> R<T> {
    Err(Error::Dato(m.into()))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Frac {
    pub n: i128,
    pub d: i128,
}

fn mcd(a: i128, b: i128) -> i128 {
    if b == 0 { a.abs() } else { mcd(b, a % b) }
}
fn ck(x: Option<i128>) -> R<i128> {
    x.ok_or(Error::Desborde)
}

impl Frac {
    pub fn new(n: i128, d: i128) -> R<Frac> {
        if d == 0 {
            return dato("denominador cero");
        }
        let g = mcd(n, d).max(1);
        let s = if d < 0 { -1 } else { 1 };
        Ok(Frac { n: s * (n / g), d: s * (d / g) })
    }
    pub fn ent(n: i128) -> Frac {
        Frac { n, d: 1 }
    }
    /// Lee un decimal como lo escribe JS (`12.5`, `-3`, `1e-7`): exacto, sin pasar por f64.
    pub fn parse(s: &str) -> R<Frac> {
        let t = s.trim().to_ascii_lowercase();
        let (man, exp) = match t.split_once('e') {
            Some((m, e)) => (m.to_string(), e.parse::<i32>().map_err(|_| Error::Dato(format!("exponente malo: {s}")))?),
            None => (t.clone(), 0),
        };
        let (neg, man) = match man.strip_prefix('-') {
            Some(m) => (true, m.to_string()),
            None => (false, man.strip_prefix('+').unwrap_or(&man).to_string()),
        };
        let (ent, dec) = man.split_once('.').unwrap_or((&man, ""));
        let todo = format!("{ent}{dec}");
        if todo.is_empty() || !todo.bytes().all(|b| b.is_ascii_digit()) || exp.abs() > 30 {
            return dato(format!("numero malo: {s}"));
        }
        let m: i128 = todo.parse().map_err(|_| Error::Desborde)?;
        let k = exp - dec.len() as i32;
        let p = ck(10i128.checked_pow(k.unsigned_abs()))?;
        let m = if neg { -m } else { m };
        if k >= 0 { Ok(Frac::ent(ck(m.checked_mul(p))?)) } else { Frac::new(m, p) }
    }
    pub fn add(self, o: Frac) -> R<Frac> {
        Frac::new(ck(ck(self.n.checked_mul(o.d))?.checked_add(ck(o.n.checked_mul(self.d))?))?, ck(self.d.checked_mul(o.d))?)
    }
    pub fn mul(self, o: Frac) -> R<Frac> {
        Frac::new(ck(self.n.checked_mul(o.n))?, ck(self.d.checked_mul(o.d))?)
    }
    pub fn div(self, o: Frac) -> R<Frac> {
        if o.n == 0 {
            return dato("division por cero");
        }
        self.mul(Frac { n: o.d, d: o.n })
    }
    pub fn cmp(self, o: Frac) -> R<Ordering> {
        Ok(ck(self.n.checked_mul(o.d))?.cmp(&ck(o.n.checked_mul(self.d))?))
    }
    /// Centavos redondeados como `Math.round(x * 100)`: la mitad sube.
    pub fn centavos(self) -> R<i64> {
        let q = ck(ck(self.n.checked_mul(200))?.checked_add(self.d))?.div_euclid(ck(self.d.checked_mul(2))?);
        i64::try_from(q).map_err(|_| Error::Desborde)
    }
}
