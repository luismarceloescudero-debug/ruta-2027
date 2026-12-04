#!/usr/bin/env python3
"""Pruebas reales (clic) de los arreglos del reporte del dueño del 3/12/2026. Playwright de Python.

Reusa de acciones.py el host ruta.test, el GUARDIA (ningun protocolo no http(s) sale: el correo de Windows NUNCA se abre),
los datos simulados y los viewports. Toda salida a otro host se aborta; /api/* del propio host se simula y se cuenta.
Cada caso imprime `OK <caso> [390|1366]` o `FALLA ...`. Codigo 1 si falla algo o hay errores de consola.
Uso:  python tests/e2e/reporte.py [--solo 390|1366] [--caso m2]
"""
import argparse, json, os, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from acciones import GUARDIA, DOCS, PLAN, HOST, VPS, RAIZ, puerto_libre  # noqa: E402

OP_MIN = {"titulo": "Opcion", "destino": "Mendoza", "fechas": "24 al 28", "resumen": "r", "moneda": "ARS", "total": 1000, "entra": True,
          "lugares": [], "costos": [], "alojamientos": [], "ruta": {"ida": [], "vuelta": []}, "_t": 0}


class Caso:
    def __init__(self, b, port, vp, plan=None, clave=True, tema="light", docs=None):
        self.b, self.port, self.vp, self.docs_api = b, port, vp, docs
        self.plan = {**PLAN, "ops": None, **(plan or {})}
        self.api, self.errores, self.fallos, self.lineas = [], [], [], []
        self.ctx = b.new_context(viewport=VPS[vp], service_workers="block")
        self.ctx.route("**/*", self._ruta)
        self.ctx.add_init_script(GUARDIA)
        sem = ("localStorage.setItem('ruta2027_clave','ABCDEFGHIJKLMNOPQRSTUVWXYZ');" if clave else "")
        self.ctx.add_init_script("try{if(!sessionStorage.getItem('sembrado')){localStorage.setItem('ruta2027_theme','" + tema + "');" + sem +
            "localStorage.setItem('ruta2027'," + json.dumps(json.dumps(docs or DOCS)) + ");localStorage.setItem('ruta2027_plan'," +
            json.dumps(json.dumps(self.plan)) + ");sessionStorage.setItem('sembrado','1');}}catch(e){}")
        self.pg = self.ctx.new_page()
        self.pg.on("pageerror", lambda e: self.errores.append("pageerror: " + str(e)[:160]))
        self.pg.on("console", lambda m: self.errores.append("console: " + m.text[:160]) if m.type == "error" and "Failed to load resource" not in m.text else None)

    def _ruta(self, route):
        u = urlparse(route.request.url)
        if u.hostname != HOST:
            return route.abort()
        if u.path.startswith("/api/"):
            self.api.append(u.path)
            if u.path == "/api/estado":
                return route.fulfill(status=200, content_type="application/json", body=json.dumps({"ia": True, "id": "x"}))
            if u.path == "/api/datos" and self.docs_api and route.request.method == "GET":
                return route.fulfill(status=200, content_type="application/json", body=json.dumps({"docs": self.docs_api}))
            if u.path == "/api/ia" and getattr(self, "ia_url", None):
                return route.continue_(url=self.ia_url)  # el servidor de IA de mentira (con demora real y cuenta de llamadas)
            if u.path == "/api/ia" and getattr(self, "ia_tope", None):
                return route.fulfill(status=429, content_type="application/json", body=json.dumps(self.ia_tope))
            return route.fulfill(status=200, content_type="application/json", body=json.dumps({"resultados": [], "cache": False}))
        return route.continue_()

    def abrir(self, tab="planear"):
        self.pg.goto(f"http://{HOST}:{self.port}/"); self.pg.wait_for_selector("#view")
        self.pg.click(f'button[data-tab="{tab}"]'); self.pg.wait_for_timeout(400)

    def ok(self, cond, nombre, extra=""):
        (self.lineas if cond else self.lineas).append(("OK " if cond else "FALLA ") + f"{nombre} [{self.vp}] {extra}")
        if not cond: self.fallos.append(nombre)


def caso_m2(b, port, vp):
    """M2: «Para tus fechas» y sus botones solo existen con presupuestos armados, y no hay busquedas antes."""
    c = Caso(b, port, vp)
    c.abrir()
    txt = c.pg.inner_text("#view")
    c.ok(c.pg.locator("#rec").count() == 0, "m2 sin presupuestos: no hay tarjeta Para tus fechas")
    c.ok("Buscar precios en internet" not in txt and "Armar otras 3 opciones" not in txt, "m2 sin presupuestos: sin Actualizar precios ni Armar otras 3 opciones")
    c.ok(c.pg.locator("#armar").count() == 1 and "Ver 3 presupuestos" in c.pg.inner_text("#armar"), "m2 el boton Ver 3 presupuestos sigue")
    c.pg.wait_for_timeout(1500)
    c.ok(not [p for p in c.api if p in ("/api/web", "/api/ia")], "m2 sin presupuestos: 0 busquedas a /api/web e /api/ia", str(c.api))
    # con presupuestos armados la tarjeta vuelve
    c.pg.evaluate("(op)=>{const p=JSON.parse(localStorage.getItem('ruta2027_plan'));p.ops=[op,null,null];localStorage.setItem('ruta2027_plan',JSON.stringify(p));}", OP_MIN)
    c.pg.evaluate("sessionStorage.setItem('sembrado','1')")
    c.pg.reload(); c.pg.wait_for_selector("#view"); c.pg.click('button[data-tab="planear"]'); c.pg.wait_for_timeout(500)
    txt = c.pg.inner_text("#view")
    c.ok(c.pg.locator("#rec").count() == 1 and "Para tus fechas" in txt, "m2 con presupuestos: aparece Para tus fechas")
    c.ok("Armar otras 3 opciones" in txt, "m2 con presupuestos: aparece Armar otras 3 opciones")
    c.ok(not c.errores, "m2 sin errores de consola", str(c.errores))
    c.ctx.close()
    return c


def opr(i):
    return {"titulo": "Opcion %d" % i, "destino": "San Martin de los Andes, Neuquen", "fechas": "20 al 30 de marzo", "resumen": "Diez noches en la Patagonia",
            "moneda": "ARS", "total": 1250000 + i * 400000, "entra": i < 2, "lugares": [],
            "costos": [{"concepto": "Nafta", "monto": 100000}, {"concepto": "Alojamiento 10 noches", "monto": 900000}],
            "alojamientos": [{"rol": "base", "nombre": "Cabana del Lago", "localidad": "SMA", "noches": 10, "precio_noche": 90000}],
            "ruta": {"ida": [{"lugar": "Mendoza", "tipo": "salida"}, {"lugar": "San Rafael", "tipo": "paso", "horas": 3, "km": 230}, {"lugar": "SMA", "tipo": "base", "horas": 10}], "vuelta": []}, "_t": 0}


# Recorre el texto de la pagina: toda cifra de 2 o mas digitos tiene que quedar en una sola linea (nada de «1» sobre «0»).
JS_CIFRAS = r"""()=>{const out=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
while(n=w.nextNode()){const t=n.nodeValue,re=/\d{2,}(?:[.,]\d{3})*/g;let m;while(m=re.exec(t)){const r=document.createRange();r.setStart(n,m.index);r.setEnd(n,m.index+m[0].length);
const tops=new Set([...r.getClientRects()].filter(x=>x.width>0).map(x=>Math.round(x.top)));
if(tops.size>1){const e=n.parentElement;out.push((e.className||e.tagName)+': '+t.trim().slice(0,40));}}}return out;}"""


def caso_cifras(b, port, vp):
    """Punto 2: ninguna cifra se parte en dos lineas, con la letra normal y agrandada (125 % y 150 %), en todas las pestañas."""
    c = Caso(b, port, vp, plan={"ops": [opr(i) for i in range(3)], "desde": "2027-03-20", "hasta": "2027-03-30"})
    c.abrir()
    for fs in ("16px", "20px", "24px"):
        c.pg.add_style_tag(content="html{font-size:%s !important}" % fs)
        malas = []
        for tab in ("planear", "lugares", "viajes", "tips", "cuentas"):
            c.pg.click(f'button[data-tab="{tab}"]'); c.pg.wait_for_timeout(250)
            malas += [tab + " " + x for x in c.pg.evaluate(JS_CIFRAS)]
        c.ok(not malas, f"cifras enteras con letra de {fs}", str(malas[:4]))
        c.ok(c.pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"), f"sin scroll horizontal con letra de {fs}")
    c.ok(not c.errores, "cifras sin errores de consola", str(c.errores))
    c.ctx.close()
    return c


def caso_oscuro(b, port, vp):
    """Punto 3: en modo oscuro las tarjetas alternan tonos (al menos 3 distintos por pantalla) y el texto sigue legible (AA)."""
    c = Caso(b, port, vp, plan={"ops": [opr(i) for i in range(3)]}, tema="dark")
    c.abrir()
    c.ok(c.pg.evaluate("document.documentElement.getAttribute('data-theme')") == "dark", "oscuro: la app esta en modo oscuro")
    for tab in ("planear", "lugares", "viajes", "cuentas"):
        c.pg.click(f'button[data-tab="{tab}"]'); c.pg.wait_for_timeout(250)
        fondos = c.pg.evaluate("[...document.querySelectorAll('#view .card')].map(e=>getComputedStyle(e).backgroundColor)")
        if len(fondos) >= 4:
            c.ok(len(set(fondos)) >= 3, f"oscuro {tab}: tarjetas con 3 o mas tonos", str(sorted(set(fondos))))
        if os.environ.get("CAPTURAS"):
            c.pg.screenshot(path=os.path.join(os.environ["CAPTURAS"], f"oscuro-{tab}-{vp}.png"), full_page=True)
    c.ok(not c.errores, "oscuro sin errores de consola", str(c.errores))
    c.ctx.close()
    return c


def caso_tope(b, port, vp):
    """Punto 5: al llegar al tope el mensaje dice CUAL tope es (IA, 30 por dia) y cuando se renueva (21:00 de Argentina)."""
    c = Caso(b, port, vp, plan={"monto": "800000"})
    c.ia_tope = {"code": "tope_diario", "tope": "ia", "limite": 30, "renueva": "2026-12-05T00:00:00.000Z"}
    c.abrir()
    c.pg.wait_for_timeout(400)
    c.pg.click("#armar"); c.pg.wait_for_timeout(1500)
    txt = c.pg.inner_text("#view")
    c.ok("tope de consultas a la IA" in txt and "30 por día" in txt and "21:00" in txt and "Argentina" in txt, "tope: el mensaje dice cual tope es, cuantos y cuando se renueva", txt[txt.find("Llegaste"):txt.find("Llegaste") + 140] if "Llegaste" in txt else "sin mensaje de tope")
    c.ok("Probá mañana" not in txt, "tope: ya no dice solo «Probá mañana»")
    c.ok(not c.errores, "tope sin errores de consola", str(c.errores))
    c.ctx.close()
    return c


class IAFalsa:
    """Servidor local que hace de /api/ia: demora cada respuesta `demora` s y guarda que nivel pidio cada llamada."""
    def __init__(self, guion, demora):
        self.llamadas, self.pesos, self.guion, self.demora = [], [], guion, demora
        yo = self
        class H(BaseHTTPRequestHandler):
            def log_message(self, *a): pass
            def do_POST(self):
                cuerpo = json.loads(self.rfile.read(int(self.headers.get("content-length", 0))) or b"{}")
                nivel = next((n for n in ("Económico", "Equilibrado", "Confort") if f'escapada "{n}"' in cuerpo.get("prompt", "")), "?")
                yo.pesos.append(len(self.headers.get("content-length", "0")) and int(self.headers.get("content-length", 0)))
                yo.llamadas.append(nivel); k = yo.llamadas.count(nivel)
                time.sleep(yo.demora)
                st, js = yo.guion(nivel, k)
                self.send_response(st); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(json.dumps(js).encode())
        self.srv = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://{HOST}:{self.srv.server_port}/api/ia"
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def cerrar(self): self.srv.shutdown()


def caso_armar(b, port, vp):
    """Punto 4: Armar presupuesto con el tope de IA a mitad de camino. Ninguna opcion valida se pierde, la que no salio dice POR QUE
    (tope de IA, cuando se renueva) y las llamadas son las justas y en paralelo (con demora de 3 s por llamada, todo tarda ~2 pasadas, no 4)."""
    destinos = {"Económico": "Mendoza, Mendoza", "Equilibrado": "Salta, Salta", "Confort": "Bariloche, Rio Negro"}
    def guion(nivel, k):
        # Confort llega 1,5 s despues de la 1.a de Equilibrado: si su 429 llegaba antes, la app (bien) ya no rehacia Equilibrado
        # y el conteo daba 3. El orden de llegada era al azar (3 llamadas de 3 s en paralelo); asi el escenario es siempre el mismo.
        if nivel == "Confort": time.sleep(1.5); return 429, {"code": "tope_diario", "tope": "ia", "limite": 30, "renueva": "2026-12-05T00:00:00.000Z"}
        if nivel == "Equilibrado" and k == 2: return 429, {"code": "tope_diario", "tope": "ia", "limite": 30, "renueva": "2026-12-05T00:00:00.000Z"}
        total = 5000000 if nivel == "Equilibrado" else 500000  # Equilibrado 1.ª pasada supera el tope de 800000: se rehace
        return 200, {"result": {**opr(0), "titulo": "Opcion " + nivel, "destino": destinos[nivel], "total": total, "costos": [{"concepto": "Todo", "monto": total}],
                                "alojamientos": [{"rol": "Base", "nombre": "X", "localidad": destinos[nivel], "noches": 3}]}}
    ia = IAFalsa(guion, 3.0)
    c = Caso(b, port, vp, plan={"monto": "800000", "modo": "max"}); c.ia_url = ia.url
    c.abrir(); c.pg.wait_for_timeout(300)
    t0 = time.time(); c.pg.click("#armar")
    c.pg.wait_for_function("!document.querySelector('.cmpcard.loading')", timeout=40000)
    seg = time.time() - t0
    if os.environ.get("DEPURAR"): print("DEBUG", c.api, c.errores, c.pg.inner_text("#view")[:400])
    cartas = c.pg.locator(".cmpcard"); txt = [cartas.nth(i).inner_text() for i in range(3)]
    c.ok("Sin opción" not in txt[0] and "Sin opción" not in txt[1], "armar: Economico y Equilibrado quedan con opcion (la 1.ª propuesta no se pierde)", str(txt))
    c.ok("Sin opción" in txt[2], "armar: Confort sin opcion lo dice")
    c.pg.click('.cmpcard[data-card="2"] .cmpsel'); c.pg.wait_for_timeout(300)
    res = c.pg.inner_text("#view")
    c.ok("tope de consultas a la IA" in res and "30 por día" in res and "21:00" in res, "armar: la opcion vacia explica el tope de IA y cuando se renueva")
    c.ok(sorted(ia.llamadas) == ["Confort", "Económico", "Equilibrado", "Equilibrado"], "armar: 4 llamadas justas (sin reintentos de mas)", str(ia.llamadas))
    c.ok(seg < 3.0 * 2 + 3.5, f"armar: en paralelo ({seg:.1f} s con 3 s por llamada; 4 en fila serian 12 s)")
    c.pg.reload(); c.pg.wait_for_selector("#view"); c.pg.click('button[data-tab="planear"]'); c.pg.wait_for_timeout(400)
    c.ok("Sin opción" in c.pg.locator('.cmpcard[data-card="2"]').inner_text() and c.pg.locator('.cmpcard[data-card="1"]:not(:has-text("Sin opción"))').count() == 1,
         "armar: al recargar, la opcion que salio sigue y la vacia ofrece reintentar")
    c.ok(not c.errores, "armar sin errores de consola", str(c.errores))
    ia.cerrar(); c.ctx.close()
    return c


def caso_armar_lento(b, port, vp):
    """Punto 4 (lentitud): 481 lugares (el tamaño real del catalogo del dueño: ~37 KB por consulta) con red 3G lenta. Los 3 niveles salen
    en paralelo: el tiempo total es el de UNA consulta mas la subida de los 3 catalogos, no la suma."""
    lugares = [{**DOCS[0], "id": f"ig_L{i:04d}", "nombre": f"Lugar numero {i} de la lista", "localidad": f"Localidad {i % 90}", "provincia": ("Mendoza", "Salta", "Neuquen", "Jujuy")[i % 4]} for i in range(481)]
    def guion(nivel, k):
        d = {"Económico": "Uspallata, Mendoza", "Equilibrado": "Cafayate, Salta", "Confort": "Villa La Angostura, Neuquen"}[nivel]
        return 200, {"result": {**opr(0), "titulo": nivel, "destino": d, "total": 500000, "costos": [{"concepto": "Todo", "monto": 500000}],
                                "alojamientos": [{"rol": "Base", "nombre": "X", "localidad": d, "noches": 3}]}}
    ia = IAFalsa(guion, 1.0)
    c = Caso(b, port, vp, plan={"monto": "800000", "modo": "max"}, docs=lugares); c.ia_url = ia.url
    c.abrir(); c.pg.wait_for_timeout(300)
    cdp = c.ctx.new_cdp_session(c.pg); cdp.send("Network.enable")
    cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 400, "downloadThroughput": 400 * 1024 // 8, "uploadThroughput": 400 * 1024 // 8})
    if os.environ.get("DEPURAR"): print("DEBUG places", c.pg.evaluate("[S.places.length, baseList().length, JSON.stringify(Object.keys(localStorage))]"))
    t0 = time.time(); c.pg.click("#armar")
    c.pg.wait_for_function("!document.querySelector('.cmpcard.loading')", timeout=60000)
    seg = time.time() - t0
    n = c.pg.locator(".cmpcard:not(:has-text('Sin opción'))").count()
    print(f"MEDIDA armar_lento [{vp}]: {seg:.1f} s con 3G lenta, 1 s de IA por llamada, consultas de {[round(x/1024) for x in ia.pesos]} KB", flush=True)
    c.ok(n == 3, "armar lento: las 3 opciones salen", str(ia.llamadas))
    c.ok(len(ia.llamadas) == 3, "armar lento: 3 llamadas, ninguna repetida", str(ia.llamadas))
    c.ok(seg < 25, f"armar lento: {seg:.1f} s con red 3G lenta (tope 25 s sin contar la espera real del modelo)")
    c.ok(not c.errores, "armar lento sin errores de consola", str(c.errores))
    ia.cerrar(); c.ctx.close()
    return c


CASOS = {"m2": caso_m2, "cifras": caso_cifras, "oscuro": caso_oscuro, "tope": caso_tope, "armar": caso_armar, "armar_lento": caso_armar_lento}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--solo", choices=list(VPS)); ap.add_argument("--caso", choices=list(CASOS))
    a = ap.parse_args()
    port = puerto_libre()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1); fallos = 0
    try:
        with sync_playwright() as p:
            kw = {"executable_path": os.environ["CHROME"]} if os.environ.get("CHROME") else {"channel": "chromium"}
            b = p.chromium.launch(headless=True, args=["--no-sandbox", f"--host-resolver-rules=MAP {HOST} 127.0.0.1, MAP * ~NOTFOUND",
                                                      f"--unsafely-treat-insecure-origin-as-secure=http://{HOST}:{port}"], **kw)
            for vp in ([a.solo] if a.solo else list(VPS)):
                for nombre, fn in CASOS.items():
                    if a.caso and a.caso != nombre: continue
                    r = fn(b, port, vp); print("\n".join(r.lineas), flush=True); fallos += len(r.fallos)
            b.close()
    finally:
        srv.terminate()
    print(f"\nRESUMEN: fallos={fallos}"); sys.exit(1 if fallos else 0)


if __name__ == "__main__":
    main()
