use crate::dinero::*;
use crate::frac::Frac;

fn f(s: &str) -> Frac { Frac::parse(s).unwrap() }
fn prm() -> Prm {
    let p = [("usd", "1570"), ("clp", "1.65"), ("brl", "285"), ("uyu", "39"), ("nafta", "2150"), ("consumoRuta", "7"), ("consumoCiudad", "10"), ("frontera", "90000"),
        ("micro", "85"), ("avionFijo", "120000"), ("avionKm", "80"), ("aloj0", "60000"), ("comAR", "45000"), ("comCL", "60000"), ("comOT", "70000")];
    Prm::de_pares(&p.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect::<Vec<_>>()).unwrap()
}
fn fila(rubro: &str, origen: &str, sem: &str, centavos: i64) -> Fila {
    Fila { rubro: Rubro::parse(rubro), origen: Origen::parse(origen).unwrap(), sem: Sem::parse(sem).unwrap(), centavos }
}
/// Generador pseudoaleatorio propio y fijo (xorshift64*): mismas corridas siempre, sin crates.
struct Azar(u64);
impl Azar {
    fn sig(&mut self) -> u64 { self.0 ^= self.0 >> 12; self.0 ^= self.0 << 25; self.0 ^= self.0 >> 27; self.0.wrapping_mul(0x2545F4914F6CDD1D) }
    fn entre(&mut self, a: i64, b: i64) -> i64 { a + (self.sig() % (b - a + 1) as u64) as i64 }
}

#[test]
fn decimales_exactos() {
    assert_eq!(f("1.65"), Frac::new(33, 20).unwrap());
    assert_eq!(f("1e-7"), Frac::new(1, 10_000_000).unwrap());
    assert!(Frac::parse("abc").is_err() && Frac::parse("").is_err());
    assert_eq!(f("0.005").centavos().unwrap(), 1); // la mitad sube, como Math.round
    assert_eq!(f("-0.005").centavos().unwrap(), 0);
}
#[test]
fn monedas() {
    let r = prm();
    assert_eq!(a_moneda(f("10"), Some(Moneda::Usd), Moneda::Ars, &r).unwrap(), 1_570_000);
    assert_eq!(a_moneda(f("157000"), None, Moneda::Usd, &r).unwrap(), 15_700_000);
    assert!(Moneda::parse("EUR").is_err()); // moneda desconocida: error, no pesos en silencio
}
#[test]
fn litros_y_costo() {
    let r = prm();
    assert_eq!(litros_viaje(f("234"), 3, &r).unwrap(), f("40.76")); // (2x234x7 + 40x2x10) / 100
    let plan = Plan { transporte: Transporte::Auto, pers: 2, noches: 2 };
    let d = Destino { km: Some(f("234")), pais: Pais::Argentina, cruza: false, noches_dest: 2, noches_paso: 0, precio_noche: Some(f("100000")), acts: None, peajes: None };
    let c = costo_viaje(&plan, &d, &r).unwrap();
    assert_eq!(c.filas, vec![7_903_400, 20_000_000, 27_000_000]); // nafta 36,76 l x 2150; 2 noches; comida 2 x 3 x 45000
    assert_eq!(c.total, c.filas.iter().sum::<i64>());
    let sin_km = costo_viaje(&plan, &Destino { km: None, ..d }, &r).unwrap();
    assert_eq!(sin_km.filas.len(), 2); // sin km no hay traslado (ni un viaje de 0 km)
}
#[test]
fn cifras_de_control_de_las_3_escapadas() {
    // Entradas inventadas con la misma forma que las lineas reales (nafta, peajes, alojamiento, comida, actividades, frontera o noches de paso).
    let casos: [(&[Fila], i64); 3] = [
        (&[fila("nafta", "oficial", "verde", 21_500_000), fila("peajes", "manual", "verde", 3_600_000), fila("alojamiento", "web", "amarillo", 120_000_000),
           fila("comida", "supuesto", "rojo", 70_800_000), fila("actividades", "guardado", "amarillo", 18_000_000), fila("cruce de frontera", "supuesto", "rojo", 17_164_600)], 2_510_646),
        (&[fila("nafta", "oficial", "verde", 34_000_000), fila("peajes", "manual", "verde", 5_200_000), fila("alojamiento", "ia", "amarillo", 150_000_000),
           fila("comida", "supuesto", "rojo", 90_000_000), fila("actividades", "web", "verde", 12_000_000), fila("cruce de frontera", "supuesto", "rojo", 12_639_100)], 3_038_391),
        (&[fila("nafta", "supuesto", "rojo", 25_000_000), fila("alojamiento", "cotizacion", "verde", 100_000_000), fila("comida", "supuesto", "rojo", 48_000_000),
           fila("actividades", "guardado", "rojo", 15_000_000), fila("noches de paso", "supuesto", "rojo", 16_583_200)], 2_045_832),
    ];
    for (filas, pesos) in casos {
        let r = rango_de_filas(filas).unwrap();
        assert_eq!(r.prob, Frac::ent(pesos as i128));
    }
}
#[test]
fn veredicto_tope_ipc() {
    let r = rango_de_filas(&[fila("comida", "supuesto", "rojo", 10_000_000)]).unwrap(); // 100.000: min 75.000, max 125.000
    let v = |t: &str| veredicto_de(Some(&r), Some(f(t))).unwrap();
    assert_eq!((v("125000"), v("100000"), v("99999")), (Some(Veredicto::Entra), Some(Veredicto::TalVez), Some(Veredicto::SePasa)));
    assert_eq!(veredicto_de(None, Some(f("1"))).unwrap(), None);
    assert_eq!(veredicto_de(Some(&r), None).unwrap(), None);
    assert_eq!(tope_de(Modo::Aprox, f("200000")).unwrap(), f("230000"));
    assert_eq!(tope_de(Modo::Exacto, f("200000")).unwrap(), f("200000"));
    let ipc = vec![Ipc { mes: "2026-01".into(), indice: f("100") }, Ipc { mes: "2026-03".into(), indice: f("150") }];
    assert_eq!(ipc_factor(&ipc, "2026-01").unwrap(), Some(f("1.5")));
    assert_eq!(ipc_factor(&ipc, "2026-04").unwrap(), Some(Frac::ent(1)));
    assert_eq!(ipc_factor(&ipc, "2026-02").unwrap(), None); // sin indice de ese mes no se ajusta
    assert_eq!(ipc_factor(&ipc, "26-1").unwrap(), None);
    assert_eq!(ipc_factor(&[], "2026-01").unwrap(), None);
}
#[test]
fn propiedades_con_semilla_fija() {
    let (mut z, r) = (Azar(0x9E3779B97F4A7C15), prm());
    let rubros = ["nafta", "peajes", "alojamiento", "comida", "actividades", "micro", "avion", "otro"];
    let origenes = ["supuesto", "guardado", "web", "ia", "manual", "oficial", "cotizacion"];
    let sems = ["rojo", "amarillo", "verde"];
    for _ in 0..2000 {
        let filas: Vec<Fila> = (0..z.entre(1, 9)).map(|_| fila(rubros[z.entre(0, 7) as usize], origenes[z.entre(0, 6) as usize], sems[z.entre(0, 2) as usize], z.entre(1, 500_000_000))).collect();
        let g = rango_de_filas(&filas).unwrap();
        let suma: i128 = filas.iter().map(|x| x.centavos as i128).sum();
        assert_eq!(g.prob, Frac::new(suma, 100).unwrap()); // total = suma de filas
        assert!(g.min.cmp(g.prob).unwrap().is_le() && g.prob.cmp(g.max).unwrap().is_le()); // minimo <= probable <= maximo
        assert!(g.min.n >= 0); // sin negativos
        let plan = Plan { transporte: [Transporte::Auto, Transporte::Micro, Transporte::Avion][z.entre(0, 2) as usize], pers: z.entre(1, 8), noches: z.entre(0, 20) };
        let d = Destino { km: if z.entre(0, 3) == 0 { None } else { Some(Frac::new(z.entre(0, 400_000) as i128, 100).unwrap()) }, pais: [Pais::Argentina, Pais::Chile, Pais::Otro][z.entre(0, 2) as usize],
            cruza: z.entre(0, 1) == 1, noches_dest: z.entre(0, 20), noches_paso: z.entre(0, 3), precio_noche: Some(Frac::ent(z.entre(8000, 3_000_000) as i128)), acts: None, peajes: None };
        let c = costo_viaje(&plan, &d, &r).unwrap();
        assert_eq!(c.total, c.filas.iter().sum::<i64>());
        assert!(c.filas.iter().all(|x| *x >= 0));
    }
    assert!(rango_de_filas(&[fila("nafta", "oficial", "verde", -1)]).is_err()); // un monto negativo no se acepta callado
}

use crate::texto::{leer_monto_txt, precio_noche};
fn pn(p: &str, pers: i64) -> Option<i64> { precio_noche("alojamiento", p, "Cuyo", &prm(), pers).unwrap() }
#[test]
fn leer_monto_como_js() {
    assert_eq!(leer_monto_txt("2 noches a $90.000").unwrap(), Some(90_000));
    assert_eq!(leer_monto_txt("abre 9 a 18, $15.000").unwrap(), Some(15_000));
    assert_eq!(leer_monto_txt("desde 120.000 por noche").unwrap(), Some(120_000));
    assert_eq!(leer_monto_txt("USD 150,50 por noche").unwrap(), Some(150));
    assert_eq!(leer_monto_txt("sin plata").unwrap(), None);
}
#[test]
fn precio_noche_como_js() { // los mismos ejemplos de tests/js/precio-noches.test.js
    assert_eq!(pn("$240.000 (2 personas, 4 noches)", 2), Some(6_000_000));
    assert_eq!(pn("$90.000 por 3 noches", 2), Some(3_000_000));
    assert_eq!(pn("USD 300 (2 personas, 5 noches)", 2), Some(300 * 157_000 / 5));
    assert_eq!(pn("2 noches a $90.000", 2), Some(9_000_000));
    assert_eq!(pn("$80.000 la noche, minimo 3 noches", 2), Some(8_000_000));
    assert_eq!(pn("USD 150 por noche, 4 noches", 2), Some(150 * 157_000));
    assert_eq!(pn("$70.000 (1 noche)", 2), Some(7_000_000));
    assert_eq!(pn("$25.000 cabaña para 2", 2), Some(2_500_000));
    assert_eq!(pn("$35.000 por persona", 2), Some(7_000_000));
    assert_eq!(pn("$100.000 cabaña para 4", 6), Some(20_000_000)); // 6 personas, 2 cabañas
    assert_eq!(pn("$210.000 por semana", 2), Some(3_000_000));
    assert_eq!(pn("$210.000 fin de semana", 2), Some(21_000_000));
    assert_eq!(pn("$500", 2), None); // fuera de lo creible
    assert_eq!(precio_noche("comida", "$50.000", "Cuyo", &prm(), 2).unwrap(), None);
}

use crate::protocolo::linea;
const R_TXT: &str = "usd=1570\tclp=1.65\tbrl=285\tuyu=39\tnafta=2150\tconsumoRuta=7\tconsumoCiudad=10\tfrontera=90000\tmicro=85\tavionFijo=120000\tavionKm=80\taloj0=60000\tcomAR=45000\tcomCL=60000\tcomOT=70000";
#[test]
fn protocolo_de_lineas() {
    assert_eq!(linea(&format!("1\tprecioNoche\talojamiento\t$240.000 (2 personas, 4 noches)\tCuyo\t2\t{R_TXT}")), "1\tOK\t6000000");
    assert_eq!(linea(&format!("2\tprecioNoche\tcomida\t$1\tCuyo\t2\t{R_TXT}")), "2\tOK\tnull");
    assert_eq!(linea(&format!("3\taMoneda\t10\tUSD\tARS\t{R_TXT}")), "3\tOK\t1570000");
    assert_eq!(linea(&format!("4\tcostoViaje\tauto\t2\t2\t234\tArgentina\t0\t2\t0\t100000\t-\t-\t{R_TXT}")), "4\tOK\t54903400;7903400,20000000,27000000");
    assert_eq!(linea("5\trangoDeFilas\t1\tcomida\tsupuesto\trojo\t10000000"), "5\tOK\t7500000,10000000,12500000");
    assert!(linea("6\tcostoViaje\tcohete\t2\t2\t-").starts_with("6\tERR\t")); // un dato malo es ERR, no un 0
    assert!(linea("7\taMoneda\t10\tEUR\tARS").starts_with("7\tERR\t"));
    assert!(linea("8\tnada").starts_with("8\tERR\t"));
}

/// Medida (no es un test): `cargo test --release -- --ignored --nocapture medir_costo`. Solo la cuenta, sin leer ni escribir lineas.
#[test]
#[ignore]
fn medir_costo() {
    let r = prm();
    let plan = Plan { transporte: Transporte::Auto, pers: 2, noches: 2 };
    let d = Destino { km: Some(f("234")), pais: Pais::Argentina, cruza: false, noches_dest: 2, noches_paso: 0, precio_noche: Some(f("100000")), acts: None, peajes: None };
    let (k, t) = (200_000, std::time::Instant::now());
    let suma: i64 = (0..k).map(|_| costo_viaje(&plan, &d, &r).unwrap().total).sum();
    println!("costo_viaje: {:.3} us por cuenta ({suma})", t.elapsed().as_secs_f64() * 1e6 / k as f64);
}
