"""Oraculo de plata exacta para src/nucleo.js: las mismas cuentas con fracciones (sin coma flotante).
Uso: python tools/oraculo.py casos.json resultados.json   (solo libreria estandar)
Cada caso: {"id", "fn", "args"}. Devuelve {"id", "v"} con la plata en CENTAVOS enteros (redondeo: .5 hacia arriba, como Math.round).
Lo que DEBE dar la cuenta: si JS difiere, el comparador clasifica la diferencia."""
import json, math, re, sys
from fractions import Fraction as F

def num(x): return F(str(x)) if x is not None else F(0)
def cent(x): return int((F(x) * 100 + F(1, 2)) // 1)  # Math.round: .5 hacia +inf
def r_de(r): return {k: num(v) for k, v in r.items()}
def a_ars(v, cur, r): return v * r[{"USD": "usd", "CLP": "clp", "BRL": "brl", "UYU": "uyu"}[cur]] if cur in ("USD", "CLP", "BRL", "UYU") else v

RE_MONTO = re.compile(r"(US\$|USD|u\$s|R\$|CLP|UYU|ARS|BRL|\$)?\s*(\d{1,3}(?:[.\s]\d{3})+|\d+)(?:,\d+)?", re.I)
RE_NO_MONTO = re.compile(r"^\s*(noches?|personas?|pers\b|d[ií]as?|hs?\b|horas?|a\s+\d|am\b|pm\b|:)", re.I)
def leer_monto(s):
    marcado = suelto = None
    for m in RE_MONTO.finditer(s):
        v = int(re.sub(r"[.\s]", "", m.group(2)))
        if m.group(1):
            marcado = v if marcado is None else marcado; continue
        if RE_NO_MONTO.match(s[m.end():m.end() + 12]): continue
        if suelto is None or v > suelto: suelto = v
    return marcado if marcado is not None else suelto

def precio_noche(p, r, pers):
    s = str(p.get("precio") or "")
    if not s or p.get("tipo") != "alojamiento": return None
    v = leer_monto(s)
    if not v: return None
    cur = "USD" if re.search(r"USD|US\$|u\$s", s, re.I) else "CLP" if re.search("CLP", s, re.I) or p.get("region") == "Chile" else \
          "BRL" if re.search(r"R\$|BRL", s, re.I) or p.get("region") == "Brasil" else "UYU" if re.search("UYU", s, re.I) else "ARS"
    v = a_ars(F(v), cur, r)
    n = re.search(r"(\d+)\s*noches", s, re.I)  # «$150.000 (2 personas, 3 noches)»: el monto es de TODA la estadia
    if n and int(n.group(1)) >= 2 and not re.search(r"(por|la|x|/|cada)\s*noche\b", s, re.I):
        pos = re.search(r"\$|USD|US\$|u\$s|CLP|R\$|UYU|\d", s, re.I)
        if pos and pos.start() < n.start(): v /= int(n.group(1))
    cap = re.search(r"para\s*(\d+)", s, re.I); cap = int(cap.group(1)) if cap else 0
    if re.search(r"(por|x|p/|cada)\s*persona|/\s*persona|c/u\b|por\s+pax", s, re.I): v *= pers
    else: v *= max(1, -(-pers // (cap if cap > 0 else 2)))
    if re.search(r"(por|la|x|/)\s*semana|semanal", s, re.I) and not re.search(r"fin\s*(de\s*)?semana|finde", s, re.I): v /= 7
    return cent(v) if 8000 <= v <= 3000000 else None

def a_moneda(v, de, a, r):
    ars = a_ars(num(v), de or a, r)
    return cent(ars / r[{"USD": "usd", "CLP": "clp", "BRL": "brl", "UYU": "uyu"}[a]] if a in ("USD", "CLP", "BRL", "UYU") else ars)

def costo_viaje(plan, d, r):
    pers = max(1, int(plan.get("pers") or 1)); rooms = max(1, -(-pers // 2)); n = max(0, int(plan.get("noches") or 0)); D = n + 1
    filas = []
    def fila(rubro, cant, precio):
        cant, precio = num(cant), num(precio)
        if cant > 0 and precio > 0: filas.append({"rubro": rubro, "centavos": cent(cant * precio)})
    km = d.get("km")
    if isinstance(km, (int, float)) and km >= 0:
        km = num(km)
        if plan.get("transporte") == "auto": fila("nafta", (2 * km * r["consumoRuta"] + 40 * max(0, n - 1) * r["consumoCiudad"]) / 100, r["nafta"])
        elif plan.get("transporte") == "micro": fila("micro", 2 * km * pers, r["micro"])
        else: fila("avion", pers, r["avionFijo"] + km * r["avionKm"])
    pj = d.get("peajes")
    if pj and num(pj.get("valor")) > 0: fila("peajes", 1, pj["valor"])
    if d.get("cruza"): fila("cruce de frontera", 1, r["frontera"])
    fila("alojamiento", max(0, int(d.get("nochesDest") or 0)), d.get("precioNoche"))
    fila("noches de paso", 2 * int(d.get("nochesPaso") or 0) * rooms, r["aloj0"])
    fila("comida", pers * D, r["comAR"] if d.get("pais") == "Argentina" else r["comCL"] if d.get("pais") == "Chile" else r["comOT"])
    fila("actividades", 1, d.get("acts"))
    return {"total": sum(f["centavos"] for f in filas), "filas": [f["centavos"] for f in filas]}

INCERT = {"nafta": {"supuesto": ".2", "oficial": ".05", "web": ".1"}, "peajes": {"manual": ".1"}, "cruce de frontera": {"supuesto": ".2"}, "micro": {"supuesto": ".25"},
          "avion": {"supuesto": ".35"}, "alojamiento": {"cotizacion": ".05", "web": ".15", "guardado": ".25", "ia": ".25", "supuesto": ".4"},
          "noches de paso": {"supuesto": ".4"}, "comida": {"supuesto": ".25"}, "actividades": {"guardado": ".2", "web": ".15", "supuesto": ".3"}}
def rango(filas):
    mn = pr = mx = F(0)
    for f in filas:
        p = F(INCERT.get(f["rubro"], {}).get(f["origen"], ".3"))
        if f["origen"] == "guardado" and f.get("sem") == "rojo": p = max(p, F(".4"))
        v = F(f["centavos"], 100); mn += v * (1 - p); pr += v; mx += v * (1 + p)
    return {"min": cent(mn), "prob": cent(pr), "max": cent(mx)}

# ---- Ruta y estaciones (hito 5). Reglas de la app, con otra formula para los km: cuerda 3D en vez de haversine ----
def r1(x): return math.floor(x * 10 + 0.5) / 10
def km_cuerda(a, b):
    def v(p): la, lo = math.radians(p[0]), math.radians(p[1]); return (math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la))
    return 2 * 6371 * math.asin(math.dist(v(a), v(b)) / 2)
def acum(geom):
    g = [(float(p[0]), float(p[1])) for p in geom if abs(float(p[0])) <= 90 and abs(float(p[1])) <= 180 and not (float(p[0]) == 0 and float(p[1]) == 0)]
    c = [0.0]
    for i in range(1, len(g)): c.append(c[-1] + km_cuerda(g[i - 1], g[i]))
    return g, c
def estaciones_cerca(geom, estaciones, lim):
    g, c = acum(geom); out = []
    if len(g) < 2: return out
    for e in estaciones:
        la, lo = float(e[0]), float(e[1]); k = math.cos(la * math.pi / 180) * 111.195; mejor = None
        for i in range(1, len(g)):
            ax, ay, bx, by = (g[i-1][1] - lo) * k, (g[i-1][0] - la) * 111.195, (g[i][1] - lo) * k, (g[i][0] - la) * 111.195
            dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy
            t = min(1, max(0, -(ax * dx + ay * dy) / L)) if L > 0 else 0
            d = math.hypot(ax + dx * t, ay + dy * t)
            if mejor is None or d < mejor[0]: mejor = (d, c[i-1] + t * (c[i] - c[i-1]))
        if mejor and mejor[0] <= lim: out.append([la, lo, r1(mejor[1]), math.floor(mejor[0] * 100 + 0.5) / 100])
    return sorted(out, key=lambda x: x[2])
def huecos(geom, cercanas, lim):
    g, c = acum(geom); tot = c[-1]
    if len(g) < 2 or not tot > 0: return []
    marcas = [0] + sorted(float(x["km"]) for x in cercanas if 0 < float(x["km"]) < tot) + [tot]
    return [[r1(a), r1(b), r1(b - a)] for a, b in zip(marcas, marcas[1:]) if b - a > lim]

def correr(c):
    a = c["args"]
    if c["fn"] == "precioNoche": return precio_noche(a[0], r_de(a[1]), a[2])
    if c["fn"] == "aMoneda": return a_moneda(a[0], a[1], a[2], r_de(a[3]))
    if c["fn"] == "costoViaje": return costo_viaje(a[0], a[1], r_de(a[2]))
    if c["fn"] == "rangoDeFilas": return rango(a[0])
    if c["fn"] == "estacionesCerca": return estaciones_cerca(a[0], a[1], a[2])
    if c["fn"] == "huecosSinEstacion": return huecos(a[0], a[1], a[2])
    raise ValueError(c["fn"])

if __name__ == "__main__":
    casos = json.load(open(sys.argv[1], encoding="utf-8"))
    json.dump([{"id": c["id"], "v": correr(c)} for c in casos], open(sys.argv[2], "w", encoding="utf-8"))
