#!/usr/bin/env python3
"""Recorrido e2e de botones y funciones de Ruta 2027 (Playwright + Chrome).

Uso:  python3 tests/e2e/botones.py [--real] [--solo celular|compu] [--tag etiqueta]
Ver tests/e2e/README.md. No toca index.html: solo lo sirve por HTTP y lo maneja con el navegador.
"""
import argparse, json, math, os, re, socket, subprocess, sys, tempfile, time
from collections import OrderedDict
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OSRM_JSON = os.environ.get("OSRM_JSON", os.path.join(os.path.dirname(__file__), "fixtures", "osrm.json"))  # respuestas reales guardadas en el repo
CHROME = os.environ.get("CHROME")  # si no hay, el Chromium de Playwright (igual que acciones.py)
VPS = {"celular": {"width": 390, "height": 844}, "compu": {"width": 1440, "height": 900}}
MALOS = ["undefined", "NaN", "null", "Infinity", "[object", "Noche de paso (cerca"]

# ---------------------------------------------------------------- resultados
FALLAS = OrderedDict()   # (check, detalle corto) -> dict
from collections import Counter
STATS = {"clicks": 0, "verificaciones": 0, "combinaciones": set(), "escenarios": 0, "badges": Counter(), "disabled_noop": 0, "con_aviso_noches": 0, "max_redondeo": 0}
INFO = []                # observaciones no bloqueantes (redondeo, etc.)


def falla(check, msg, ctx, trail, grave="media"):
    k = (check, re.sub(r"\d[\d.,]*", "#", msg)[:90])
    f = FALLAS.get(k)
    if f:
        f["n"] += 1
        f["ctxs"].add(ctx.split(" / ")[0])
        return
    FALLAS[k] = {"check": check, "msg": msg, "ctx": ctx, "trail": list(trail), "grave": grave, "n": 1, "ctxs": {ctx.split(" / ")[0]}}


# ---------------------------------------------------------------- OSRM simulado
R = json.load(open(OSRM_JSON))
PL = [-32.8895, -68.8458]
PLANTILLAS = {  # coordenadas (lat,lng) con las que se guardó cada respuesta real (Mendoza -> Villa Traful)
    "principal": [PL, [-38.9516, -68.0591], [-40.6486, -71.4]],
    "directa": [PL, [-40.6486, -71.4]],
    "chile": [PL, [-32.82, -70.07], [-40.71, -71.94], [-40.6486, -71.4]],
    "pehuenche": [PL, [-35.98, -70.39], [-39.58, -71.47], [-40.6486, -71.4]],
}


def hav(a, b):
    r = math.radians
    dl, dn = r(b[0] - a[0]), r(b[1] - a[1])
    h = math.sin(dl / 2) ** 2 + math.cos(r(a[0])) * math.cos(r(b[0])) * math.sin(dn / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def osrm_respuesta(url):
    """Devuelve (json, origen). Si el pedido coincide con una respuesta real guardada se usa tal cual;
    si es otro par de pasos u otra ruta, se escala la respuesta real mas parecida (por cantidad de puntos y por si sale
    por Pehuenche -70.39), tramo a tramo, con la razon entre las distancias en linea recta, y la geometria se
    reemplaza por una poligonal interpolada. Es una aproximacion plausible, no ruteo real."""
    c = url.split("/driving/")[1].split("?")[0]
    pts = [(float(p.split(",")[1]), float(p.split(",")[0])) for p in c.split(";")]
    n = len(pts)
    k = {2: "directa", 3: "principal", 4: "chile"}.get(n)
    if k is None:
        return {"code": "NoRoute"}, "sin-plantilla"
    if n == 4 and "-70.39" in c:
        k = "pehuenche"
    tm = PLANTILLAS[k]
    if all(abs(a[0] - b[0]) < 0.02 and abs(a[1] - b[1]) < 0.02 for a, b in zip(pts, tm)):
        return R[k], "real"
    base = R[k]["routes"][0]
    legs = []
    for i, l in enumerate(base["legs"]):
        f = max(0.05, hav(pts[i], pts[i + 1])) / max(1, hav(tm[i], tm[i + 1]))
        legs.append({"distance": l["distance"] * f, "duration": l["duration"] * f, "steps": [], "summary": "", "weight": l["duration"] * f})
    geom = []
    for i in range(n - 1):
        for j in range(8):
            u = j / 8
            geom.append([pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u, pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u])
    geom.append([pts[-1][1], pts[-1][0]])
    rt = {"distance": sum(l["distance"] for l in legs), "duration": sum(l["duration"] for l in legs), "legs": legs,
          "geometry": {"type": "LineString", "coordinates": geom}, "weight": 0, "weight_name": "routability"}
    return {"code": "Ok", "routes": [rt], "waypoints": []}, "escalada"


# ---------------------------------------------------------------- plan de prueba
def costos(dic, f):
    return [{"concepto": k, "monto": round(v * f)} for k, v in dic]


def plan_prueba(moneda="ARS", modo="max", personas=2, monto=None):
    f = 1 if moneda == "ARS" else 1 / 1570
    r = lambda x: round(x * f)
    ida0 = [{"lugar": "Mendoza, Mendoza", "lat": -32.8895, "lng": -68.8458, "tipo": "salida"},
            {"lugar": "Neuquén capital, Neuquén", "lat": -38.9516, "lng": -68.0591, "tipo": "paso", "km": 750, "horas": 8.5},
            {"lugar": "Villa Traful, Neuquén", "lat": -40.6486, "lng": -71.4, "tipo": "base", "km": 220, "horas": 3.1}]
    o0 = {"titulo": "Villa Traful entre lagos", "destino": "Villa Traful, Neuquén", "resumen": "Base en Villa Traful con noche de paso en Neuquén.",
          "moneda": moneda, "entra": True,
          "costos": costos([("Nafta y peajes (ida y vuelta)", 330000), ("Noche de paso ida en Neuquén", 70000), ("Noche de paso vuelta en Neuquén", 70000),
                            ("Alojamiento en Villa Traful, 3 noches", 540000), ("Comidas", 30000), ("Actividades", 80000)], f),
          "ruta": {"ida": ida0},
          "alojamientos": [{"rol": "Noche de paso ida", "nombre": "Hotel de paso", "localidad": "Neuquén capital, Neuquén", "noches": 1, "precio_noche": r(70000)},
                           {"rol": "Base", "nombre": "Cabañas del lago", "localidad": "Villa Traful, Neuquén", "noches": 3, "precio_noche": r(180000)},
                           {"rol": "Noche de paso vuelta", "nombre": "Hotel de paso", "localidad": "Neuquén capital, Neuquén", "noches": 1, "precio_noche": r(70000)}],
          "lugares": [], "reservas": ["Cabañas"], "itinerario": "Día 1: viaje.", "ahorro": "Cocinar.", "_t": 0}
    ida1 = [{"lugar": "Mendoza, Mendoza", "lat": -32.8895, "lng": -68.8458, "tipo": "salida"},
            {"lugar": "San Carlos de Bariloche, Río Negro", "lat": -41.1335, "lng": -71.3103, "tipo": "base", "km": 1350, "horas": 15}]
    vue1 = [{"lugar": "San Carlos de Bariloche, Río Negro", "lat": -41.1335, "lng": -71.3103, "tipo": "base"},
            {"lugar": "Mendoza, Mendoza", "lat": -32.8895, "lng": -68.8458, "tipo": "llegada", "km": 1350, "horas": 15}]
    o1 = {"titulo": "Bariloche clásico", "destino": "San Carlos de Bariloche, Río Negro", "resumen": "Base en Bariloche.", "moneda": moneda, "entra": True,
          "costos": costos([("Nafta y peajes (ida y vuelta)", 520000), ("Noche de paso ida en Zapala", 80000), ("Noche de paso vuelta en Zapala", 80000),
                            ("Alojamiento en Bariloche, 3 noches", 570000), ("Comidas", 60000), ("Actividades", 160000)], f),
          "ruta": {"ida": ida1, "vuelta": vue1},
          "alojamientos": [{"rol": "Noche de paso ida", "nombre": "Hotel", "localidad": "Zapala, Neuquén", "noches": 1, "precio_noche": r(80000)},
                           {"rol": "Base", "nombre": "Apart", "localidad": "San Carlos de Bariloche, Río Negro", "noches": 3, "precio_noche": r(190000)},
                           {"rol": "Noche de paso vuelta", "nombre": "Hotel", "localidad": "Zapala, Neuquén", "noches": 1, "precio_noche": r(80000)}],
          "lugares": [], "reservas": [], "itinerario": "", "ahorro": "", "_t": 0}
    ida2 = [{"lugar": "Mendoza, Mendoza", "lat": -32.8895, "lng": -68.8458, "tipo": "salida"},
            {"lugar": "Uspallata, Mendoza", "lat": -32.5936, "lng": -69.3485, "tipo": "base", "km": 100, "horas": 1.6}]
    o2 = {"titulo": "Uspallata cerca", "destino": "Uspallata, Mendoza", "resumen": "Escapada corta.", "moneda": moneda, "entra": True,
          "costos": costos([("Nafta y peajes (ida y vuelta)", 60000), ("Alojamiento en Uspallata, 5 noches", 800000), ("Comidas", 150000), ("Actividades", 150000)], f),
          "ruta": {"ida": ida2},
          "alojamientos": [{"rol": "Base", "nombre": "Posada", "localidad": "Uspallata, Mendoza", "noches": 5, "precio_noche": r(160000)}],
          "lugares": [], "reservas": [], "itinerario": "", "ahorro": "", "_t": 0}
    for o in (o0, o1, o2):
        o["total"] = sum(c["monto"] for c in o["costos"])
    mt = monto or (1500000 if moneda == "ARS" else 950)
    plan = {"monto": str(mt), "moneda": moneda, "personas": personas, "salida": "Mendoza", "transporte": "auto", "horas": 7,
            "desde": "2027-02-05", "hasta": "2027-02-10", "mes": 1, "modo": modo, "paises": ["Argentina"], "zonas": [],
            "ops": [o0, o1, o2], "nivel": 0}
    return plan


# ---------------------------------------------------------------- servidor
def puerto_libre():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


# ---------------------------------------------------------------- mock IA (modo "con IA")
OPCION_IA = {"titulo": "San Martín de los Andes", "destino": "San Martín de los Andes, Neuquén", "fechas": "5 al 10 feb", "resumen": "Base lacustre.",
             "lugares": [], "costos": [{"concepto": "Nafta y peajes (ida y vuelta)", "monto": 400000}, {"concepto": "Noche de paso ida en Neuquén", "monto": 70000},
                                       {"concepto": "Noche de paso vuelta en Neuquén", "monto": 70000}, {"concepto": "Alojamiento, 3 noches", "monto": 450000},
                                       {"concepto": "Comidas", "monto": 100000}, {"concepto": "Actividades", "monto": 100000}],
             "total": 1190000, "moneda": "ARS", "entra": True,
             "alojamientos": [{"rol": "Noche de paso ida", "nombre": "Hotel", "localidad": "Neuquén capital, Neuquén", "noches": 1, "precio_noche": 70000},
                              {"rol": "Base", "nombre": "Cabañas", "localidad": "San Martín de los Andes, Neuquén", "noches": 3, "precio_noche": 150000},
                              {"rol": "Noche de paso vuelta", "nombre": "Hotel", "localidad": "Neuquén capital, Neuquén", "noches": 1, "precio_noche": 70000}],
             "ruta": {"ida": [{"lugar": "Mendoza, Mendoza", "lat": -32.8895, "lng": -68.8458, "tipo": "salida"},
                              {"lugar": "Neuquén capital, Neuquén", "lat": -38.9516, "lng": -68.0591, "tipo": "paso", "km": 750, "horas": 8.5},
                              {"lugar": "San Martín de los Andes, Neuquén", "lat": -40.1573, "lng": -71.3532, "tipo": "base", "km": 440, "horas": 5}]},
             "itinerario": "Día 1.", "reservas": [], "ahorro": ""}


class Ctx:
    """Un contexto de navegador con todas las redes externas simuladas."""

    def __init__(self, b, vp, plan, port, etiqueta, osrm="ok", nom="ok", real=False, ia=None, tema=None, clave=False):
        self.b, self.etiqueta, self.port, self.osrm, self.nom, self.ia = b, etiqueta, port, osrm, nom, ia
        self.errs, self.trail, self.plan, self.nres = [], [], plan, 0
        self.docs = {}
        self.ctx = b.new_context(viewport=VPS[vp], accept_downloads=True, permissions=["clipboard-read", "clipboard-write"])
        init = ""
        if plan is not None:
            init += f"if(!sessionStorage.getItem('e2e_ini')){{localStorage.setItem('ruta2027_plan',{json.dumps(json.dumps(plan))});sessionStorage.setItem('e2e_ini','1');}}"
        if clave:
            init += "localStorage.setItem('ruta2027_clave','ABCDEFGHIJKLMNOPQRSTUVWXYZ');"
        if tema:
            init += f"localStorage.setItem('ruta2027_theme','{tema}');"
        if not real:  # acelera la espera de >=1,1 s entre consultas a Nominatim (solo ese rango)
            init += "{const st=window.setTimeout;window.setTimeout=(f,d,...a)=>st(f,(d>=1000&&d<=1200)?d/40:d,...a);}"
        self.ctx.add_init_script(init)
        self.ctx.route("https://router.project-osrm.org/**", self.h_osrm)
        self.ctx.route("https://nominatim.openstreetmap.org/**", self.h_nom)
        self.ctx.route("https://maps.google.com/**", lambda r: r.fulfill(status=200, body="<body></body>", headers={"content-type": "text/html"}))
        self.ctx.route(re.compile(rf"http://127\.0\.0\.1:{port}/api/.*"), self.h_api)
        # el servidor de prueba no es el Worker: /auth/sesion devolveria 404 y ensuciaria la consola; se simula «sin sesion»
        self.ctx.route(re.compile(rf"http://127\.0\.0\.1:{port}/auth/.*"), lambda r: r.fulfill(status=200, headers={"content-type": "application/json"}, body='{"ok":false}'))
        # tipografías de Google: respuesta vacía (sin red no cargan; la app usa su tipografía de respaldo)
        self.ctx.route(re.compile(r"https://fonts\.(googleapis|gstatic)\.com/.*"), lambda r: r.fulfill(status=200, body="", headers={"content-type": "text/css"}))
        self.pg = self.ctx.new_page()
        self.pg.on("pageerror", lambda e: self.errs.append("pageerror: " + str(e)[:200]))
        self.pg.on("console", lambda m: m.type == "error" and self.errs.append("console: " + m.text[:200]))

    # --- handlers
    def h_osrm(self, route):
        self.nres += 1
        if self.osrm == "500":
            return route.fulfill(status=500, body="boom")
        if self.osrm == "abort":
            return route.abort("failed")
        j, _ = osrm_respuesta(route.request.url)
        route.fulfill(status=200, headers={"content-type": "application/json", "access-control-allow-origin": "*"}, body=json.dumps(j))

    def h_nom(self, route):
        if self.nom == "500":
            return route.fulfill(status=500, body="boom")
        if self.nom == "abort":
            return route.abort("failed")
        q = parse_qs(urlparse(route.request.url).query)
        lat = float(q["lat"][0])
        c = f"Ciudad {lat:.1f}"
        route.fulfill(status=200, headers={"content-type": "application/json", "access-control-allow-origin": "*"},
                      body=json.dumps({"name": c, "address": {"town": c, "state": "Provincia"}}))

    def h_api(self, route):
        req = route.request
        path = urlparse(req.url).path
        hd = {"content-type": "application/json"}
        if self.ia is None:
            return route.fulfill(status=200, headers=hd, body='{"ia":false}')
        if path == "/api/estado":
            return route.fulfill(status=200, headers=hd, body='{"ia":true,"id":"abc123"}')
        if path == "/api/datos" and req.method == "GET":
            return route.fulfill(status=200, headers=hd, body=json.dumps({"docs": list(self.docs.values())}))
        if path.startswith("/api/datos/"):
            i = path.split("/")[-1]
            if req.method == "PUT":
                self.docs[i] = json.loads(req.post_data)
            elif req.method == "DELETE":
                self.docs.pop(i, None)
            return route.fulfill(status=200, headers=hd, body="{}")
        if path == "/api/ia":
            modo = self.ia if isinstance(self.ia, str) else self.ia.get("modo", "ok")
            pr = (json.loads(req.post_data or "{}").get("prompt") or "")
            if modo == "429":
                return route.fulfill(status=429, headers=hd, body='{"code":"rate_limited"}')
            if modo == "tope":
                return route.fulfill(status=429, headers=hd, body='{"code":"tope_diario"}')
            if "devolvé información de ruta" in pr:
                if modo == "raro":
                    res = {"puntos": "x", "servicios": [None, "texto", {"tramo": None, "combustible": "una estación", "paradores": [None, 3], "gomerias": None, "aviso": 5}], "consejos": None}
                else:
                    res = {"puntos": [], "servicios": [{"tramo": "Mendoza → Neuquén", "horas": 8.5, "combustible": ["San Rafael"], "paradores": ["Parador X"], "gomerias": [], "aviso": "Tramo largo sin combustible."}], "consejos": "Cargá nafta."}
                return route.fulfill(status=200, headers=hd, body=json.dumps({"result": res}))
            if "Planificá UNA escapada" in pr:
                return route.fulfill(status=200, headers=hd, body=json.dumps({"result": OPCION_IA}))
            return route.fulfill(status=200, headers=hd, body=json.dumps({"result": {}}))
        route.fulfill(status=200, headers=hd, body="{}")

    # --- helpers
    def ir(self, tab=None):
        self.trail = [f"abrir index.html ({self.etiqueta})"]
        self.pg.goto(f"http://127.0.0.1:{self.port}/index.html")
        self.pg.wait_for_selector("#view")
        self.pg.wait_for_timeout(500)
        if self.pg.query_selector(".plan-out .result") is None and self.plan is not None:
            self.settle()

    def settle(self, t=60000):
        try:
            self.pg.wait_for_function("!document.body.innerText.includes('Calculando') && !document.querySelector('.plan-out .spin')", timeout=t)
        except Exception:
            falla("calculando-colgado", "'Calculando…' no desaparece en %ds" % (t // 1000), self.etiqueta, self.trail, "alta")
        self.pg.wait_for_timeout(60)

    def click(self, sel, desc, settle=True, force_js=False):
        self.trail.append(desc)
        STATS["clicks"] += 1
        try:
            if force_js:
                self.pg.locator(sel).first.evaluate("e=>e.click()")
            else:
                self.pg.locator(sel).first.click(timeout=8000)
        except Exception as e:
            falla("click-imposible", f"no se pudo hacer click en «{desc}»: {str(e).splitlines()[0][:110]}", self.etiqueta, self.trail, "alta")
            return False
        if settle:
            self.settle()
        return True

    def snap(self):
        return self.pg.evaluate(SNAP_JS)

    def errores(self, esperado_red=False):
        e, self.errs = self.errs, []
        if esperado_red:
            e = [x for x in e if "Failed to load resource" not in x]
        return e


SNAP_JS = r"""() => {
 const q=s=>document.querySelector(s), qa=s=>[...document.querySelectorAll(s)];
 const t=e=>e?e.innerText.replace(/\s+/g,' ').trim():'';
 const res=q('.plan-out .result');
 const out={calc:document.body.innerText.includes('Calculando'),spin:!!q('.plan-out .spin'),hayRes:!!res,
   cards:qa('.plan-out .cmpcard').map(c=>({on:c.classList.contains('on'),total:t(c.querySelector('b')),badge:t(c.querySelector('.badge')),txt:t(c)})),
   status:t(q('#pSt')),plan:null};
 try{out.plan=JSON.parse(localStorage.getItem('ruta2027_plan')||'null');}catch(e){}
 if(!res)return out;
 out.rows=qa('.plan-out .result .costs tr').map(tr=>({cls:tr.className,c:[...tr.children].map(td=>t(td))}));
 out.kpis=qa('.plan-out .result .kpis > div').map(d=>({b:t(d.querySelector('b')),txt:t(d)}));
 out.checks=qa('.plan-out .result p.check, .plan-out .result .check').map(t);
 out.hints=qa('.plan-out .result p.hint').map(t);
 out.stops=qa('.plan-out .result .stops .stop').map(li=>({cls:li.className,txt:t(li)}));
 out.aloj=qa('.plan-out .result .aloj').map(a=>({rol:t(a.querySelector('.rol')),nombre:t(a.querySelector('.aloj-h b')),meta:t(a.querySelector('.aloj-h .meta')),
    hrefs:[...a.querySelectorAll('a')].map(x=>x.getAttribute('href'))}));
 let dir=null;out.groups=qa('.plan-out .result .mapa .mchips').map(g=>{const l=g.getAttribute('aria-label')||'';if(l==='Ruta de ida')dir='ida';if(l==='Ruta de vuelta')dir='vuelta';
   return {dir:dir,label:l,btns:[...g.querySelectorAll('button')].map(b=>({t:b.textContent.trim(),p:b.getAttribute('aria-pressed')==='true',d:b.disabled,r:b.dataset.rsel}))};});
 out.titulo=t(res.querySelector('h2'));
 out.text=t(res)+' '+qa('.plan-out .cmpcard').map(t).join(' ');
 out.det=!!res.querySelector('[data-det]');out.detDis=res.querySelector('[data-det]')?res.querySelector('[data-det]').disabled:null;
 out.iframe=qa('.plan-out .result .mapa iframe').map(i=>i.getAttribute('src'));
 return out;}"""


def num(s):
    neg = s.strip().startswith(("−", "-")) or "−" in s[:6]
    d = re.sub(r"\D", "", s)
    v = int(d) if d else 0
    return -v if neg else v


def chips_activos(s):
    r = {}
    for g in s.get("groups", []):
        if g["label"] in ("Ruta de ida", "Ruta de vuelta"):
            for b in g["btns"]:
                if b["p"]:
                    r[g["dir"]] = b["r"].split("|")[1]
    return r


def verificar(T, motivo, plan_p=None, esperado_red=False, fuera_de_plan=False):
    """Todas las invariantes de la pantalla de presupuestos. Devuelve la foto."""
    STATS["verificaciones"] += 1
    P = plan_p or T.plan
    s = T.snap()
    ctx = f"{T.etiqueta} / {motivo}"
    tr = T.trail
    for e in T.errores(esperado_red):
        falla("error-consola", e, ctx, tr, "alta")
    if s["calc"] or s["spin"]:
        falla("calculando-colgado", "queda 'Calculando…'/spinner en pantalla", ctx, tr, "alta")
    if not s["hayRes"]:
        falla("sin-resultado", "no hay tarjeta de resultado: " + s["status"][:80], ctx, tr, "alta")
        return s
    txt = s["text"]
    for m in MALOS:
        if re.search(r"(?<![A-Za-zñáéíóú])" + re.escape(m), txt):
            i = txt.find(m)
            falla("texto-malo", f"aparece «{m}» en: …{txt[max(0, i-40):i+40]}…", ctx, tr, "alta")
    rows = [r for r in s["rows"] if "tot" not in r["cls"].split()]
    tot = [r for r in s["rows"] if "tot" in r["cls"].split()]
    ntot = num(tot[0]["c"][1]) if tot else None
    suma = sum(num(r["c"][1]) for r in rows)
    if ntot is None:
        falla("sin-total", "no hay fila 'Total estimado'", ctx, tr, "alta")
        return s
    d = suma - ntot
    if abs(d) > max(1, math.ceil(len(rows) / 2)):
        falla("suma-filas", f"filas suman {suma} y el total muestra {ntot} (dif {d})", ctx, tr, "alta")
    elif d:
        STATS["max_redondeo"] = max(STATS["max_redondeo"], abs(d))
        INFO.append(("redondeo", f"{ctx}: filas {suma} vs total {ntot} (dif {d} por redondear cada fila)"))
    on = [c for c in s["cards"] if c["on"]]
    if len(on) != 1:
        falla("tarjeta-activa", f"{len(on)} tarjetas activas", ctx, tr)
    else:
        if num(on[0]["total"]) != ntot:
            falla("total-tarjeta", f"tarjeta {on[0]['total']} vs tabla {tot[0]['c'][1]}", ctx, tr, "alta")
    pl = s.get("plan") or {}
    try:
        niv = pl.get("nivel", 0)
        lt = math.floor(float(pl["ops"][niv]["total"]) + 0.5)  # Math.round de JS
        if lt != ntot and not fuera_de_plan:
            falla("persistencia-total", f"lo guardado (localStorage) dice {lt} y la pantalla {ntot}", ctx, tr, "alta")
    except Exception:
        pass
    # badge Entra / Se pasa
    mon, modo = float(P["monto"]), P["modo"]
    if on:
        bad = on[0]["badge"]
        sin_noches = any("no quedan noches" in c for c in s["checks"])
        STATS["badges"][bad] += 1
        STATS["con_aviso_noches"] += 1 if sin_noches else 0
        if bad == "Entra":
            if modo == "max" and ntot > mon:
                falla("badge", f"dice 'Entra' pero total {ntot} > tope {int(mon)}", ctx, tr, "alta")
            if modo == "aprox" and ntot > mon * 1.15:
                falla("badge", f"dice 'Entra' pero total {ntot} > 115% de {int(mon)}", ctx, tr, "alta")
            if sin_noches:
                falla("badge", "dice 'Entra' pero avisa que no quedan noches en el destino", ctx, tr, "alta")
        elif bad == "Se pasa":
            lim = mon if modo == "max" else mon * 1.15
            if ntot <= lim and not sin_noches:
                falla("badge", f"dice 'Se pasa' pero total {ntot} <= límite {int(lim)} y no hay aviso de noches", ctx, tr, "media")
        else:
            falla("badge", f"badge raro «{bad}»", ctx, tr)
    # KPIs
    nn = 5
    kp = s["kpis"]
    if len(kp) == 3:
        if abs(num(kp[0]["b"]) - round(ntot / P["personas"])) > 1:
            falla("kpi", f"por persona {kp[0]['b']} vs total/{P['personas']}={ntot/P['personas']:.0f}", ctx, tr)
        if abs(num(kp[1]["b"]) - round(ntot / nn)) > 1:
            falla("kpi", f"por noche {kp[1]['b']} vs total/{nn}={ntot/nn:.0f}", ctx, tr)
        dif = mon - ntot
        if abs(num(kp[2]["b"]) - abs(round(dif))) > 1 or (("sobran" in kp[2]["txt"]) != (dif >= 0)):
            falla("kpi", f"sobra/falta «{kp[2]['txt']}» con tope {int(mon)} y total {ntot}", ctx, tr)
    # dónde dormir
    A = s["aloj"]
    sin_noches = any("no quedan noches" in c for c in s["checks"])
    nchs = []
    for a in A:
        m = re.search(r"(\d+) noches?", a["meta"])
        nchs.append(int(m.group(1)) if m else None)
    if None in nchs:
        falla("aloj", "una fila de «Dónde dormir» sin noches: " + str([a["meta"] for a in A]), ctx, tr)
    elif sum(nchs) != nn and not sin_noches:
        falla("aloj-noches", f"«Dónde dormir» suma {sum(nchs)} noches y el viaje tiene {nn}: " + "; ".join(f"{a['rol']}/{a['meta'][:40]}" for a in A), ctx, tr, "alta")
    # filas de paso
    cp = [r for r in rows if re.match(r"Noche de paso", r["c"][0])]
    ap = [a for a in A if re.search(r"paso", a["rol"], re.I)]
    if len(cp) != len(ap):
        falla("noches-paso", f"{len(cp)} filas de costo de noche de paso y {len(ap)} filas de alojamiento de paso", ctx, tr, "alta")
    act = chips_activos(s)
    mod = any(v != "principal" for v in act.values())
    nota = [c for c in s["checks"] if c.startswith("Ruta elegida:")]
    if act:
        if mod and not nota:
            falla("nota-ruta", f"hay ruta elegida {act} pero falta la nota «Ruta elegida:»", ctx, tr, "alta")
        if not mod and nota:
            falla("nota-ruta", "ruta principal/principal pero sigue la nota «Ruta elegida:»", ctx, tr)
        if mod and not any("Kilómetros y horas" in h for h in s["hints"]):
            falla("nota-ruta", "ruta elegida sin la nota de kilómetros/horas (real o aproximada)", ctx, tr, "alta")
        if not mod and any(r["cls"] == "adj" for r in s["rows"]):
            falla("ajuste-sobrante", "ruta principal/principal pero quedan filas «por la ruta elegida»", ctx, tr, "alta")
        if mod:
            hn = [h for h in s["hints"] if "Noches de paso:" in h]
            if hn:
                m = re.search(r"Noches de paso: (\d+) a la ida y (\d+) a la vuelta", hn[0])
                ci = len([r for r in rows if r["c"][0].startswith("Noche de paso (ida)")])
                cv = len([r for r in rows if r["c"][0].startswith("Noche de paso (vuelta)")])
                if m and (int(m.group(1)), int(m.group(2))) != (ci, cv):
                    falla("noches-paso", f"nota dice {m.group(1)}+{m.group(2)} noches de paso y la tabla tiene {ci}+{cv}", ctx, tr, "alta")
            ch = "chile" in act.values()
            tf = any("Cruce de frontera" in r["c"][0] for r in rows)
            if ch != tf:
                falla("frontera", f"Chile {'elegido' if ch else 'no elegido'} y fila 'Cruce de frontera' {'presente' if tf else 'ausente'}", ctx, tr, "alta")
            nb = [r for r in rows if r["c"][0].startswith("Noches en ")]
            base = [a for a in A if not re.search(r"paso", a["rol"], re.I)]
            if nb and base:
                m = re.search(r"→ (\d+)", nb[0]["c"][0])
                mb = re.search(r"(\d+) noches?", base[0]["meta"])
                if m and mb and int(m.group(1)) != int(mb.group(1)):
                    falla("noches-base", f"fila de costo dice base {m.group(1)} noches y «Dónde dormir» {mb.group(1)}", ctx, tr, "alta")
            # pasos de Chile coherentes con la nota
            if nota:
                pe = {}
                for g in s["groups"]:
                    if g["label"] in ("Cruce a Chile", "Regreso a Argentina"):
                        pr = [b["t"] for b in g["btns"] if b["p"]]
                        if pr:
                            pe[(g["dir"], g["label"])] = pr[0]
                for dr in ("ida", "vuelta"):
                    if act.get(dr) == "chile" and (dr, "Cruce a Chile") in pe:
                        esp = f"{dr} por Chile (cruce {pe[(dr, 'Cruce a Chile')]}, regreso {pe[(dr, 'Regreso a Argentina')]})"
                        if esp not in nota[0]:
                            falla("nota-pasos", f"la nota no dice «{esp}»: {nota[0][:150]}", ctx, tr, "alta")
    # chips: los pasos deshabilitados
    for g in s.get("groups", []):
        for b in g["btns"]:
            if b["d"] and b["p"]:
                falla("chip", f"chip «{b['t']}» está deshabilitado y seleccionado a la vez", ctx, tr)
    if act:
        STATS["combinaciones"].add((s["titulo"], json.dumps(act, sort_keys=True), tuple(sorted(
            (g["dir"], g["label"], b["t"]) for g in s["groups"] if g["label"] in ("Cruce a Chile", "Regreso a Argentina") for b in g["btns"] if b["p"]))))
    return s


def chip_sel(r):
    return f'[data-rsel="{r}"]'


def noop_si_disabled(T, r, desc):
    """Click (por JS, el botón disabled no debe reaccionar) y comprobar que no cambia nada."""
    antes = T.snap()
    T.trail.append("(forzado) " + desc)
    STATS["clicks"] += 1
    try:
        T.pg.locator(chip_sel(r)).first.evaluate("e=>e.click()")
    except Exception as e:
        falla("click-imposible", f"{desc}: {str(e)[:80]}", T.etiqueta, T.trail)
    T.pg.wait_for_timeout(250)
    STATS["disabled_noop"] += 1
    desp = T.snap()
    if desp["calc"] or json.dumps(antes.get("rows")) != json.dumps(desp.get("rows")) or chips_activos(antes) != chips_activos(desp):
        falla("disabled-reacciona", f"el botón deshabilitado «{desc}» cambió el estado", T.etiqueta, T.trail, "alta")


def recorrer_opcion(T, i, etiq):
    """1) todas las combinaciones Ida x Vuelta; 2) todos los pasos de Chile de cada sentido; 3) disabled sin efecto."""
    T.click(f'.cmpsel[data-nivel="{i}"]', f"tarjeta {etiq}")
    verificar(T, f"nivel {etiq} sin ruta")
    s = T.snap()
    g = {x["label"]: x for x in s["groups"]}
    if "Ruta de ida" not in g:
        if T.snap()["groups"]:
            falla("chips", "hay chips raros", T.etiqueta, T.trail)
        verificar(T, f"{etiq} sin chips (ruta corta)")
        return
    ids_i = [b["r"] for b in g["Ruta de ida"]["btns"]]
    ids_v = [b["r"] for b in g["Ruta de vuelta"]["btns"]]
    for a in ids_i:
        for v in ids_v:
            T.click(chip_sel(a), f"{etiq}: chip {a}")
            verificar(T, f"{etiq} ida={a}")
            T.click(chip_sel(v), f"{etiq}: chip {v}")
            verificar(T, f"{etiq} ida={a} vuelta={v}")
    # pasos de Chile
    for dr_ida, dr_vue in (("ida|chile", "vuelta|principal"), ("ida|principal", "vuelta|chile"), ("ida|chile", "vuelta|chile")):
        if dr_ida not in ids_i or dr_vue not in ids_v:
            continue
        T.click(chip_sel(dr_ida), f"{etiq}: chip {dr_ida}")
        T.click(chip_sel(dr_vue), f"{etiq}: chip {dr_vue}")
        for dr in ("ida", "vuelta"):
            if dr not in (dr_ida.split("|")[0] if dr_ida.endswith("chile") else "", dr_vue.split("|")[0] if dr_vue.endswith("chile") else ""):
                continue
            s = T.snap()
            grp = [x for x in s["groups"] if x["dir"] == dr and x["label"] in ("Cruce a Chile", "Regreso a Argentina")]
            if len(grp) != 2:
                falla("chips-pasos", f"{etiq}: no hay filas de pasos para {dr}", T.etiqueta, T.trail, "alta")
                continue
            rs_a = [b["r"] for b in grp[0]["btns"]]
            rs_b = [b["r"] for b in grp[1]["btns"]]
            for ra in rs_a + rs_b:  # cada botón solo
                b = [x for x in grp[0]["btns"] + grp[1]["btns"] if x["r"] == ra][0]
                cur = [x for x in T.snap()["groups"] for x in x["btns"] if x["r"] == ra][0]
                if cur["d"]:
                    noop_si_disabled(T, ra, f"{etiq} {dr}: paso deshabilitado «{b['t']}»")
                else:
                    T.click(chip_sel(ra), f"{etiq} {dr}: paso «{b['t']}»")
                    verificar(T, f"{etiq} {dr} paso {b['t']}")
            for ra in rs_a:  # pares (cruce, regreso)
                for rb in rs_b:
                    for r_ in (ra, rb):
                        cur = [x for x in T.snap()["groups"] for x in x["btns"] if x["r"] == r_]
                        if not cur or cur[0]["d"]:
                            continue
                        T.click(chip_sel(r_), f"{etiq} {dr}: par paso {cur[0]['t']}")
                    verificar(T, f"{etiq} {dr} par {ra.split('|')[2]}/{rb.split('|')[3]}")
    T.click(chip_sel("ida|principal"), f"{etiq}: vuelta a principal ida")
    T.click(chip_sel("vuelta|principal"), f"{etiq}: vuelta a principal vuelta")
    verificar(T, f"{etiq} restaurada")


def clicks_rapidos(T, etiq):
    """Clicks sin esperar entre sí: el estado final debe ser coherente con lo último que se tocó."""
    T.click(chip_sel("ida|principal"), "ida principal", True)
    T.click(chip_sel("vuelta|principal"), "vuelta principal", True)
    s = T.snap()
    ids = [b["r"] for g in s["groups"] if g["label"] == "Ruta de ida" for b in g["btns"]]
    if "ida|chile" not in ids:
        return
    T.click(chip_sel("ida|chile"), "RÁPIDO ida chile", False)
    T.click(chip_sel("vuelta|chile"), "RÁPIDO vuelta chile", False)
    T.click(chip_sel("ida|directa") if "ida|directa" in ids else chip_sel("ida|principal"), "RÁPIDO ida directa/principal", False)
    T.settle()
    s = verificar(T, f"{etiq} clicks rápidos")
    a = chips_activos(s)
    exp = "directa" if "ida|directa" in ids else "principal"
    if a.get("ida") != exp or a.get("vuelta") != "chile":
        falla("rapidos", f"tras clics rápidos el estado es {a} y se esperaba ida={exp} vuelta=chile", T.etiqueta, T.trail)
    T.click(chip_sel("ida|principal"), "restaurar")
    T.click(chip_sel("vuelta|principal"), "restaurar")


# ---------------------------------------------------------------- escenarios
def esc_combinaciones(b, port, vp, real, plan=None, etiq_extra="", solo_opcion0=False):
    T = Ctx(b, vp, plan or plan_prueba(), port, f"{vp}{etiq_extra}", real=real)
    T.plan = plan or T.plan
    T.ir()
    verificar(T, "carga inicial")
    for i, n in enumerate(["Económico", "Equilibrado", "Confort"]):
        if solo_opcion0 and i:
            break
        recorrer_opcion(T, i, n)
    if not solo_opcion0:
        T.click('.cmpsel[data-nivel="0"]', "tarjeta Económico")
        clicks_rapidos(T, "Económico")
    T.ctx.close()
    STATS["escenarios"] += 1


def rutas_por_nivel(T):
    """Devuelve {nivel: (ida, vuelta)} leyendo los chips de cada tarjeta."""
    r = {}
    for i in range(3):
        T.click(f'.cmpsel[data-nivel="{i}"]', f"tarjeta {i}", False)
        T.pg.wait_for_timeout(80)
        r[i] = chips_activos(T.snap())
    return r


def esc_niveles(b, port, vp, real):
    T = Ctx(b, vp, plan_prueba(), port, f"{vp} niveles", real=real)
    T.ir()
    elegido = {0: ("chile", "directa"), 1: ("chile", "principal"), 2: None}
    tot = {}
    for i, v in elegido.items():
        T.click(f'.cmpsel[data-nivel="{i}"]', f"tarjeta {i}")
        if v:
            T.click(chip_sel(f"ida|{v[0]}"), f"nivel {i} ida {v[0]}")
            if v[1] != "principal" and chip_sel(f"vuelta|{v[1]}") and T.pg.query_selector(chip_sel(f"vuelta|{v[1]}")):
                T.click(chip_sel(f"vuelta|{v[1]}"), f"nivel {i} vuelta {v[1]}")
        s = verificar(T, f"nivel {i} armado")
        tot[i] = (chips_activos(s), s["cards"][i]["total"])
    for vuelta in range(2):
        for i in (1, 2, 0, 2, 1, 0):
            T.click(f'.cmpsel[data-nivel="{i}"]', f"cambiar a tarjeta {i}", False)
            T.pg.wait_for_timeout(120)
            s = verificar(T, f"vuelve a nivel {i}")
            if chips_activos(s) != tot[i][0] and (tot[i][0] or chips_activos(s)):
                falla("nivel-ruta", f"nivel {i}: chips {chips_activos(s)} y se había elegido {tot[i][0]}", T.etiqueta, T.trail, "alta")
            if s["cards"][i]["total"] != tot[i][1]:
                falla("nivel-total", f"nivel {i}: total de tarjeta {s['cards'][i]['total']} y antes {tot[i][1]}", T.etiqueta, T.trail, "alta")
    # cambiar de nivel DURANTE el cálculo
    T.click('.cmpsel[data-nivel="2"]', "tarjeta 2", True)
    T.click('.cmpsel[data-nivel="0"]', "tarjeta 0")
    T.click(chip_sel("ida|principal"), "ida principal")
    T.click(chip_sel("vuelta|principal"), "vuelta principal")
    T.click(chip_sel("ida|chile"), "ida chile (sin esperar)", False)
    T.click('.cmpsel[data-nivel="1"]', "cambiar de nivel mientras calcula", False)
    T.settle()
    verificar(T, "nivel cambiado durante el cálculo")
    T.click('.cmpsel[data-nivel="0"]', "volver al nivel 0")
    s = verificar(T, "nivel 0 después de calcular en segundo plano")
    if chips_activos(s).get("ida") != "chile":
        falla("nivel-ruta", f"cálculo en segundo plano perdió la ruta del nivel 0: {chips_activos(s)}", T.etiqueta, T.trail, "alta")
    T.ctx.close()
    STATS["escenarios"] += 1


def esc_recarga(b, port, vp):
    # tiempos reales (sin acelerar Nominatim) para que haya ventana de "Calculando"
    for demora in (0, 120, 500, 1500):
        for variante in ("recargar", "cambiar-nivel-y-recargar"):
            T = Ctx(b, vp, plan_prueba(), port, f"{vp} recarga {demora}ms {variante}", real=True)
            T.ir()
            T.click(chip_sel("ida|chile"), "ida chile", False)
            T.pg.wait_for_timeout(demora)
            if variante != "recargar":
                T.click('.cmpsel[data-nivel="1"]', "cambiar de nivel mientras calcula", False)
                T.click('.cmpsel[data-nivel="0"]', "volver al nivel 0", False)
            T.trail.append("RECARGAR la página")
            T.pg.reload()
            T.pg.wait_for_selector("#view")
            T.pg.wait_for_timeout(1500)
            s = T.snap()
            if s["calc"] or s["spin"]:
                falla("calculando-colgado", "después de recargar mitad de cálculo queda 'Calculando…'", T.etiqueta, T.trail, "alta")
            T.settle(8000)
            verificar(T, "tras recargar", fuera_de_plan=False)
            T.errs = []
            T.ctx.close()
            STATS["escenarios"] += 1
    # persistencia tras cálculo completo
    T = Ctx(b, vp, plan_prueba(), port, f"{vp} persistencia", real=False)
    T.ir()
    T.click(chip_sel("ida|chile"), "ida chile")
    T.click(chip_sel("vuelta|directa") if T.pg.query_selector(chip_sel("vuelta|directa")) else chip_sel("vuelta|chile"), "vuelta")
    a = verificar(T, "antes de recargar")
    T.trail.append("RECARGAR")
    T.pg.reload()
    T.pg.wait_for_selector("#view")
    T.pg.wait_for_timeout(1200)
    d = verificar(T, "después de recargar")
    if a.get("rows") != d.get("rows") or chips_activos(a) != chips_activos(d) or [c["total"] for c in a["cards"]] != [c["total"] for c in d["cards"]]:
        falla("persistencia", "después de recargar cambian filas/chips/totales", T.etiqueta, T.trail, "alta")
    if (a.get("checks") or [])[:1] != (d.get("checks") or [])[:1]:
        falla("persistencia", "se pierde la nota de ruta al recargar", T.etiqueta, T.trail)
    T.ctx.close()
    STATS["escenarios"] += 1


def leer_md(md):
    md = md.replace(chr(13) + chr(10), chr(10))  # el portapapeles de Windows devuelve CRLF
    ops = []
    for blk in re.split(r"\n## ", md)[1:]:
        if blk.startswith("Resultados de búsqueda") or blk.startswith("Datos del viaje"):
            continue
        h = blk.split("\n", 1)[0]
        m = re.search(r"\*\*Total declarado\*\* \| \*\*\w+ (-?[\d.]+)\*\*", blk)
        sm = re.search(r"Suma de los costos listados: \w+ (-?[\d.]+)(.*)\.", blk)
        filas = re.findall(r"^\| (?!Concepto|---|\*\*)(.+?) \| \w+ (-?[\d.]+) \|$", blk, re.M)
        ops.append({"h": h, "total": num(m.group(1)) if m else None, "suma": num(sm.group(1)) if sm else None, "nocoincide": "NO coincide" in blk,
                    "filas": [(a, num(b_)) for a, b_ in filas], "nota": "Ruta elegida:" in blk, "entra": re.search(r"Entra en el presupuesto: (sí|no)", blk).group(1) if re.search(r"Entra en el presupuesto: (sí|no)", blk) else None,
                    "txt": blk})
    return ops


def esc_botones(b, port, vp):
    T = Ctx(b, vp, plan_prueba(), port, f"{vp} botones", real=False)
    T.ir()
    # armar las 3 opciones con rutas distintas
    plan_rutas = {0: ("chile", "chile"), 1: ("chile", "principal"), 2: None}
    for i, v in plan_rutas.items():
        T.click(f'.cmpsel[data-nivel="{i}"]', f"tarjeta {i}")
        if v:
            T.click(chip_sel(f"ida|{v[0]}"), f"nivel {i} ida {v[0]}")
            if v[1] != "principal":
                T.click(chip_sel(f"vuelta|{v[1]}"), f"nivel {i} vuelta {v[1]}")
    T.click('.cmpsel[data-nivel="0"]', "tarjeta 0")
    s0 = verificar(T, "antes de exportar")
    cards = [c["total"] for c in s0["cards"]]
    badges = [c["badge"] for c in s0["cards"]]
    # --- copiar
    T.click("#expCopy", "Copiar las 3 opciones", False)
    T.pg.wait_for_timeout(400)
    st = T.pg.inner_text("#expSt")
    if "Copiado" not in st:
        falla("exportar", f"«Copiar las 3 opciones» no confirma: «{st}»", T.etiqueta, T.trail, "alta")
    md = T.pg.evaluate("navigator.clipboard.readText()")
    ops = leer_md(md)
    if len(ops) != 3:
        falla("exportar", f"el texto copiado tiene {len(ops)} opciones (esperaba 3)", T.etiqueta, T.trail, "alta")
    if os.environ.get("DEPURAR"):
        print("MD:", md[:1800], flush=True)
    for i, o in enumerate(ops[:3]):
        if o["total"] != num(cards[i]):
            falla("exportar-total", f"opción {i}: el texto exportado dice total {o['total']} y la tarjeta {cards[i]}", T.etiqueta, T.trail, "alta")
        if o["nocoincide"] or o["suma"] != o["total"]:
            falla("exportar-suma", f"opción {i}: «NO coincide» (suma {o['suma']} total {o['total']})", T.etiqueta, T.trail, "alta")
        if sum(m for _, m in o["filas"]) != o["total"] and abs(sum(m for _, m in o["filas"]) - o["total"]) > len(o["filas"]):
            falla("exportar-suma", f"opción {i}: filas de la tabla exportada suman {sum(m for _, m in o['filas'])} y el total {o['total']}", T.etiqueta, T.trail, "alta")
        if (i in (0, 1)) != o["nota"]:
            falla("exportar-nota", f"opción {i}: nota de ruta {'presente' if o['nota'] else 'ausente'} en el texto exportado", T.etiqueta, T.trail, "alta")
        if (o["entra"] == "sí") != (badges[i] == "Entra"):
            falla("exportar-entra", f"opción {i}: texto exportado «Entra: {o['entra']}» y tarjeta «{badges[i]}»", T.etiqueta, T.trail, "alta")
        for m in MALOS:
            if re.search(r"(?<![A-Za-zñáéíóú])" + re.escape(m), o["txt"]):
                falla("exportar-texto-malo", f"opción {i}: aparece «{m}» en el texto exportado", T.etiqueta, T.trail, "alta")
        aloj = re.findall(r"^- .*?, (\d+) noches", o["txt"], re.M)
        if sum(int(x) for x in aloj) != 5:
            falla("exportar-noches", f"opción {i}: alojamientos exportados suman {sum(int(x) for x in aloj)} noches (viaje 5)", T.etiqueta, T.trail, "alta")
    # --- descargar JSON
    try:
        with T.pg.expect_download(timeout=8000) as dl:
            T.click("#expJson", "Descargar archivo", False)
        j = json.load(open(dl.value.path()))
        for i, o in enumerate(j["opciones"]):
            if round(o["total"]) != num(cards[i]):
                falla("exportar-json", f"opción {i}: JSON total {o['total']} vs tarjeta {cards[i]}", T.etiqueta, T.trail, "alta")
            if abs(sum(c["monto"] for c in o["costos"]) - o["total"]) > len(o["costos"]):
                falla("exportar-json", f"opción {i}: JSON costos no suman el total", T.etiqueta, T.trail, "alta")
            if (i in (0, 1)) != bool(o.get("notaRuta")):
                falla("exportar-json", f"opción {i}: JSON notaRuta {'presente' if o.get('notaRuta') else 'ausente'}", T.etiqueta, T.trail, "alta")
            if sum(a["noches"] for a in o["alojamientos"]) != 5:
                falla("exportar-json", f"opción {i}: JSON alojamientos suman {sum(a['noches'] for a in o['alojamientos'])} noches", T.etiqueta, T.trail, "alta")
    except Exception as e:
        falla("exportar-json", f"Descargar archivo falló: {str(e)[:100]}", T.etiqueta, T.trail, "alta")
    verificar(T, "después de exportar")
    # --- Ver estaciones (sin IA)
    if T.snap()["det"]:
        T.click("[data-det]", "Ver estaciones y paradores (sin IA)", False)
        T.pg.wait_for_timeout(800)
        s = T.snap()
        verificar(T, "después de Ver estaciones sin IA")
        if s["detDis"]:
            falla("ver-estaciones", "el botón «Ver estaciones» queda deshabilitado/colgado en «Buscando…»", T.etiqueta, T.trail, "alta")
        st = s["status"]
        if "Activá" not in st and "no está activa" not in st:
            falla("ver-estaciones-aviso", f"sin IA el botón «Ver estaciones…» se ofrece igual y el aviso es engañoso: «{st}» (debería decir que la IA no está activa / activarla en Cuentas, o no mostrar el botón)", T.etiqueta, T.trail, "media")
    # --- Guardar como viaje (opción 0 con Chile/Chile)
    tot0 = num(cards[0])
    T.click("#saveProp", "Guardar como viaje", False)
    T.pg.wait_for_timeout(500)
    if T.errs:
        for e in T.errores():
            falla("error-consola", e, T.etiqueta + " / guardar", T.trail, "alta")
    trips = T.pg.evaluate("[...document.querySelectorAll('.trip')].map(t=>t.innerText.replace(/\\s+/g,' '))")
    if len(trips) != 1:
        falla("guardar-viaje", f"después de Guardar como viaje hay {len(trips)} viajes", T.etiqueta, T.trail, "alta")
    else:
        if num(re.search(r"total estimado \w+ ([\d.]+)", trips[0]).group(1)) != tot0:
            falla("guardar-viaje", f"tarjeta de viaje «{trips[0]}» vs total {cards[0]}", T.etiqueta, T.trail, "alta")
        T.click(".trip", "abrir el viaje", False)
        T.pg.wait_for_timeout(500)
        d = T.pg.evaluate(r"""()=>{const s=document.querySelector('#sheet');const t=e=>e?e.innerText.replace(/\s+/g,' ').trim():'';
          return {open:document.querySelector('#dlg').open,text:s.innerText,chips:s.querySelectorAll('.mchip').length,iframes:[...s.querySelectorAll('iframe')].map(i=>i.getAttribute('src')),lf:s.querySelectorAll('.lf-mapa.leaflet-container').length,
          checks:[...s.querySelectorAll('.check')].map(t),stops:s.querySelectorAll('.stops .stop').length,aloj:[...s.querySelectorAll('.aloj .aloj-h .meta')].map(t),
          itin:(s.querySelector('#itin')||{}).innerText||'',mapas:s.querySelectorAll('.mapa').length,links:[...s.querySelectorAll('a')].map(a=>a.getAttribute('href'))}}""")
        if not d["open"]:
            falla("abrir-viaje", "el viaje no abre", T.etiqueta, T.trail, "alta")
        else:
            if d["chips"]:
                falla("viaje-chips", f"el viaje guardado muestra {d['chips']} chips de ruta (no debería)", T.etiqueta, T.trail, "alta")
            if not any(c.startswith("Ruta elegida:") for c in d["checks"]):
                falla("viaje-nota", "el viaje guardado no muestra la nota de ruta elegida", T.etiqueta, T.trail, "alta")
            # M4a: el mapa propio (Leaflet) reemplaza al iframe de Google; si Leaflet no carga queda el iframe, que tiene que ser valido.
            if not d["lf"] and (not d["iframes"] or not all(u and "maps.google.com" in u and "undefined" not in u and "NaN" not in u for u in d["iframes"])):
                falla("viaje-mapa", f"mapa del viaje sin mapa propio ni iframe válido: lf={d['lf']} iframes={d['iframes']}", T.etiqueta, T.trail, "alta")
            if d["stops"] < 2:
                falla("viaje-ruta", "el viaje no lista las paradas de la ruta", T.etiqueta, T.trail, "alta")
            nn = sum(int(m) for a in d["aloj"] for m in re.findall(r"(\d+) noches?", a))
            if nn != 5:
                falla("viaje-noches", f"«Dónde dormir» del viaje suma {nn} noches (viaje 5)", T.etiqueta, T.trail, "alta")
            tt = re.search(r"Total: \w+ (-?[\d.]+)", d["itin"])
            if not tt or num(tt.group(1)) != tot0:
                falla("viaje-total", f"itinerario del viaje: «Total» {tt and tt.group(1)} vs {tot0}", T.etiqueta, T.trail, "alta")
            ls = re.findall(r"^(.+?): \w+ (-?[\d.]+)$", d["itin"].split("Costos estimados", 1)[-1], re.M)
            ls = [x for x in ls if not x[0].startswith("Total")]
            if ls and abs(sum(num(x[1]) for x in ls) - tot0) > len(ls):
                falla("viaje-total", f"costos del viaje suman {sum(num(x[1]) for x in ls)} y el total es {tot0}", T.etiqueta, T.trail, "alta")
            for m in MALOS:
                if re.search(r"(?<![A-Za-zñáéíóú])" + re.escape(m), d["text"]):
                    falla("viaje-texto-malo", f"viaje: aparece «{m}»", T.etiqueta, T.trail, "alta")
            if any(u and ("undefined" in u or "NaN" in u) for u in d["links"]):
                falla("viaje-links", "link con undefined/NaN en el viaje", T.etiqueta, T.trail, "alta")
        T.click("#cancel", "cerrar viaje", False)
    for e in T.errores():
        falla("error-consola", e, T.etiqueta + " / viaje", T.trail, "alta")
    # --- pestañas
    for tab in ("planear", "lugares", "viajes", "tips", "cuentas", "planear"):
        T.click(f'nav.tabs button[data-tab="{tab}"]', f"pestaña {tab}", False)
        T.pg.wait_for_timeout(250)
        txt = T.pg.inner_text("#view")
        if len(txt) < 20:
            falla("pestaña", f"pestaña {tab} vacía", T.etiqueta, T.trail)
        for m in MALOS:
            if re.search(r"(?<![A-Za-zñáéíóú])" + re.escape(m), txt):
                falla("pestaña-texto-malo", f"pestaña {tab}: aparece «{m}»", T.etiqueta, T.trail, "alta")
        for e in T.errores():
            falla("error-consola", e, T.etiqueta + f" / pestaña {tab}", T.trail, "alta")
    s = verificar(T, "volver a Planear")
    # --- tema
    seq = []
    for k in range(4):
        T.click("#themeBtn", "tema", False)
        T.pg.wait_for_timeout(150)
        seq.append(T.pg.evaluate("document.documentElement.dataset.theme||'auto'"))
        verificar(T, f"tema {seq[-1]}")
    if seq != ["light", "dark", "auto", "light"]:
        falla("tema", f"el botón de tema recorre {seq}", T.etiqueta, T.trail)
    # --- descartar opción ✕ (sin IA: ¿se pierde la opción?)
    ant = [c["total"] for c in T.snap()["cards"]]
    T.click('[data-drop="1"]', "✕ descartar opción equilibrada (sin IA)", False)
    T.pg.wait_for_timeout(900)
    s = T.snap()
    for e in T.errores():
        falla("error-consola", e, T.etiqueta + " / ✕", T.trail, "alta")
    if "Sin opción" in " ".join(c["txt"] for c in s["cards"]) or s["cards"][1]["total"] == "":
        falla("descartar-sin-ia", f"✕ sin IA borra la opción y no se puede rehacer (tarjetas: {[c['txt'][:30] for c in s['cards']]}); antes {ant}", T.etiqueta, T.trail, "media")
    # --- Limpiar todo
    T.click("#pClear", "Limpiar todo", False)
    T.pg.wait_for_timeout(300)
    for e in T.errores():
        falla("error-consola", e, T.etiqueta + " / limpiar", T.trail, "alta")
    if not T.pg.query_selector(".plan-empty"):
        falla("limpiar", "después de «Limpiar todo» no vuelve la pantalla vacía", T.etiqueta, T.trail, "alta")
    pl = T.pg.evaluate("JSON.parse(localStorage.getItem('ruta2027_plan')||'null')")
    if pl and pl.get("ops"):
        falla("limpiar", "«Limpiar todo» deja las opciones guardadas en localStorage", T.etiqueta, T.trail, "alta")
    T.pg.reload()
    T.pg.wait_for_timeout(600)
    if T.pg.query_selector(".plan-out .result"):
        falla("limpiar", "las opciones reaparecen después de recargar", T.etiqueta, T.trail, "alta")
    T.ctx.close()
    STATS["escenarios"] += 1


def esc_offline(b, port, vp):
    for osrm, nom in (("500", "500"), ("500", "ok"), ("ok", "500"), ("abort", "abort")):
        T = Ctx(b, vp, plan_prueba(), port, f"{vp} offline osrm={osrm} nominatim={nom}", osrm=osrm, nom=nom)
        T.ir()
        for i in (0, 1):
            T.click(f'.cmpsel[data-nivel="{i}"]', f"tarjeta {i}")
            ids_i = [x["r"] for g in T.snap()["groups"] if g["label"] == "Ruta de ida" for x in g["btns"]]
            ids_v = [x["r"] for g in T.snap()["groups"] if g["label"] == "Ruta de vuelta" for x in g["btns"]]
            for a in ids_i:
                for v in ids_v:
                    T.click(chip_sel(a), f"{a}")
                    T.click(chip_sel(v), f"{v}")
                    s = verificar(T, f"nivel {i} {a} {v}", esperado_red=True)
                    act = chips_activos(s)
                    if any(x != "principal" for x in act.values()):
                        h = " ".join(s["hints"])
                        if osrm != "ok" and "aproximados" not in h:
                            falla("offline-aviso", f"OSRM caído pero no dice «aproximados»: «{h[:120]}»", T.etiqueta, T.trail, "alta")
                        if osrm == "ok" and "Kilómetros y horas por caminos reales" not in h:
                            falla("offline-aviso", f"OSRM ok pero no dice «caminos reales»: «{h[:120]}»", T.etiqueta, T.trail, "alta")
                        con_paso = any(r["c"][0].startswith("Noche de paso (") for r in s["rows"])
                        if nom != "ok" and con_paso and "No pude obtener el nombre" not in h:
                            falla("offline-aviso", f"Nominatim caído pero no dice «No pude obtener el nombre»: «{h[:160]}»", T.etiqueta, T.trail, "alta")
                        if nom == "ok" and "No pude obtener el nombre" in h:
                            falla("offline-aviso", "dice «No pude obtener el nombre» con Nominatim ok", T.etiqueta, T.trail)
                    T.errs = [e for e in T.errs if "Failed to load resource" not in e]
            T.click(chip_sel("ida|principal"), "restaurar")
            T.click(chip_sel("vuelta|principal"), "restaurar")
        T.ctx.close()
        STATS["escenarios"] += 1


def esc_personas(b, port, vp):
    """Con 3 personas, los enlaces de alojamiento del viaje guardado deben usar 3 (no un 2 fijo)."""
    T = Ctx(b, vp, plan_prueba("ARS", "max", 3), port, f"{vp} 3 personas", real=False)
    T.ir()
    a = T.snap()["aloj"]
    ad = lambda hs: sorted({m for h in hs if h for m in re.findall(r"group_adults=(\d+)", h)})
    en_plan = ad([h for x in a for h in x["hrefs"]])
    T.click("#saveProp", "Guardar como viaje", False)
    T.pg.wait_for_timeout(400)
    T.click(".trip", "abrir viaje", False)
    T.pg.wait_for_timeout(400)
    hs = T.pg.evaluate("[...document.querySelectorAll('#sheet .aloj a')].map(a=>a.getAttribute('href'))")
    en_viaje = ad(hs)
    if en_plan != ["3"] or en_viaje != ["3"]:
        falla("personas-viaje", f"con 3 personas los links de Booking usan group_adults={en_plan} en Planear y {en_viaje} en el viaje guardado (el viaje no guarda la cantidad de personas)", T.etiqueta, T.trail, "baja")
    T.ctx.close()
    STATS["escenarios"] += 1


def esc_ia(b, port, vp):
    """Modo con IA simulada (código de sincronización guardado): Ver estaciones, ✕ y «Otra opción»."""
    for modo in ("ok", "raro", "429", "tope"):
        T = Ctx(b, vp, plan_prueba(), port, f"{vp} con IA modo={modo}", ia={"modo": modo}, clave=True)
        T.ir()
        T.pg.wait_for_timeout(500)
        T.click(chip_sel("ida|chile"), "ida chile")
        verificar(T, "con IA: ida chile")
        if not T.snap()["det"]:
            falla("ver-estaciones", "no aparece el botón «Ver estaciones»", T.etiqueta, T.trail)
        else:
            T.click("[data-det]", "Ver estaciones y paradores (con IA)", False)
            T.pg.wait_for_timeout(modo in ("429",) and 9000 or 1200)
            s = T.snap()
            for e in T.errores(True):
                falla("error-consola", e, T.etiqueta + " / ver estaciones", T.trail, "alta")
            body = T.pg.inner_text("body")
            if modo == "ok" and "Servicios en la ruta" not in body:
                falla("ver-estaciones", "con IA ok no se muestran los «Servicios en la ruta»", T.etiqueta, T.trail, "alta")
            if modo == "raro":
                vive = T.pg.evaluate("document.querySelectorAll('.card.result').length")
                if not vive or "Servicios en la ruta" not in body:
                    falla("ver-estaciones-robustez", "con una respuesta rara de la IA (listas con null/strings) la pantalla se rompe o no muestra nada", T.etiqueta, T.trail, "alta")
                for m in MALOS:
                    if re.search(r"(?<![A-Za-zñáéíóú])" + re.escape(m), body):
                        falla("ver-estaciones-robustez", f"con respuesta rara aparece «{m}»", T.etiqueta, T.trail, "media")
            if modo == "raro":
                T.trail.append("RECARGAR la página")
                T.errs = []
                T.pg.reload()
                T.pg.wait_for_timeout(1200)
                T.pg.wait_for_selector("#view")
                T.pg.wait_for_timeout(600)
                er = T.errores(True)
                if er or not T.pg.query_selector(".plan-out .result"):
                    falla("ver-estaciones-roto-persistente", f"con la respuesta rara guardada, al recargar la pantalla de Planear no vuelve a dibujarse ({(er or ['sin tarjeta'])[0][:90]})", T.etiqueta, T.trail, "alta")
            if modo in ("429", "tope"):
                if "Buscando servicios" in body:
                    falla("ver-estaciones", "queda «Buscando servicios en ruta…» colgado", T.etiqueta, T.trail, "alta")
                if not any(t in body for t in ("ocupad", "No pude traer", "tope de consultas")):
                    falla("ver-estaciones", f"sin aviso cuando la IA falla ({modo}): «{s['status']}»", T.etiqueta, T.trail)
                elif modo == "tope" and "tope" not in body.lower():
                    falla("ver-estaciones-aviso", "con tope diario el aviso es genérico («No pude traer los servicios en ruta»), no dice que llegó al tope", T.etiqueta, T.trail, "baja")
        # ✕ y otra opción: ¿se pierde la ruta elegida / la opción si la IA falla?
        T.click(".cmpsel[data-nivel='0']", "tarjeta 0", False)
        T.click('[data-drop="0"]', "✕ descartar económica", False)
        T.pg.wait_for_timeout(modo == "ok" and 2500 or 10000)
        s = T.snap()
        for e in T.errores(True):
            falla("error-consola", e, T.etiqueta + " / ✕", T.trail, "alta")
        if modo == "ok":
            s = verificar(T, "después de ✕ con IA")
            if s["titulo"] != "San Martín de los Andes":
                falla("descartar", f"✕ con IA no trajo la nueva opción (título «{s['titulo']}»)", T.etiqueta, T.trail, "alta")
            if chips_activos(s) and any(v != "principal" for v in chips_activos(s).values()):
                falla("descartar", "la opción nueva hereda la ruta elegida de la anterior", T.etiqueta, T.trail, "alta")
            T.click(chip_sel("ida|chile"), "ida chile en la nueva opción")
            verificar(T, "nueva opción con ruta Chile")
        else:
            if not s["hayRes"] or "Sin opción" in s["cards"][0]["txt"] or s["cards"][0]["total"] == "":
                falla("descartar-sin-ia", f"✕ con la IA caída ({modo}) deja la opción borrada (la económica con ruta elegida se pierde)", T.etiqueta, T.trail, "media")
        T.ctx.close()
        STATS["escenarios"] += 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--real", action="store_true", help="no acelerar la espera de 1,1 s entre consultas de nombres")
    ap.add_argument("--solo", choices=list(VPS))
    ap.add_argument("--paso", help="corre solo el escenario con ese nombre (botones, ia, niveles...)")
    ap.add_argument("--rapido", action="store_true", help="omite recarga y modo con IA (más corto)")
    a = ap.parse_args()
    port = puerto_libre()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    t0 = time.time()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=["--no-sandbox"], **({"executable_path": CHROME} if CHROME else {"channel": "chromium"}))
            for vp in ([a.solo] if a.solo else list(VPS)):
                print(f"== {vp} ==", flush=True)
                pasos = [("combinaciones", lambda: esc_combinaciones(b, port, vp, a.real)),
                         ("niveles", lambda: esc_niveles(b, port, vp, a.real)),
                         ("botones", lambda: esc_botones(b, port, vp)),
                         ("offline", lambda: esc_offline(b, port, vp))]
                if not a.rapido:
                    pasos += [("recarga", lambda: esc_recarga(b, port, vp)), ("ia", lambda: esc_ia(b, port, vp))]
                if vp == "compu":
                    pasos += [("personas", lambda: esc_personas(b, port, vp)),
                              ("usd-aprox-3pers", lambda: esc_combinaciones(b, port, vp, a.real, plan_prueba("USD", "aprox", 3), " USD aprox 3 pers", True)),
                              ("ars-aprox", lambda: esc_combinaciones(b, port, vp, a.real, plan_prueba("ARS", "aprox", 2, 1100000), " ARS aprox 1.1M", True)),
                              ("ars-max-justo", lambda: esc_combinaciones(b, port, vp, a.real, plan_prueba("ARS", "max", 2, 1350000), " ARS max 1.35M", True))]
                for nom, f in pasos:
                    if a.paso and a.paso != nom:
                        continue
                    t1 = time.time()
                    try:
                        f()
                    except Exception as e:
                        falla("script", f"el escenario «{nom}» se cortó: {type(e).__name__}: {str(e)[:150]}", vp, [nom], "alta")
                    print(f"  {nom}: {time.time()-t1:.0f}s  clicks={STATS['clicks']} verif={STATS['verificaciones']} fallas={len(FALLAS)}", flush=True)
            b.close()
    finally:
        srv.terminate()
    print(f"\nTOTAL: {STATS['clicks']} clicks, {STATS['verificaciones']} verificaciones, {len(STATS['combinaciones'])} combinaciones distintas de ruta/pasos, "
          f"{STATS['escenarios']} escenarios, {time.time()-t0:.0f}s")
    print(f"Cobertura: badges={dict(STATS['badges'])}, con aviso 'no quedan noches'={STATS['con_aviso_noches']}, clicks forzados sobre chips deshabilitados={STATS['disabled_noop']}, mayor dif. de redondeo fila-vs-total={STATS['max_redondeo']} ARS/USD")
    if INFO:
        print(f"Observaciones (no bloquean): {dict(Counter(k for k, _ in INFO))} ej: {INFO[0][1]}")
    if not FALLAS:
        print("SIN FALLAS")
    for k, f in FALLAS.items():
        print(f"\nFALLA [{f['grave']}] {f['check']} x{f['n']} ({', '.join(sorted(f['ctxs']))})\n  {f['msg']}\n  en: {f['ctx']}\n  pasos: " + " > ".join(f["trail"][-9:]))
    sys.exit(1 if FALLAS else 0)


if __name__ == "__main__":
    main()
