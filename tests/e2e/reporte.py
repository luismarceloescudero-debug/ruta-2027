#!/usr/bin/env python3
"""Pruebas reales (clic) de los arreglos del reporte del dueño del 3/12/2026. Playwright de Python.

Reusa de acciones.py el host ruta.test, el GUARDIA (ningun protocolo no http(s) sale: el correo de Windows NUNCA se abre),
los datos simulados y los viewports. Toda salida a otro host se aborta; /api/* del propio host se simula y se cuenta.
Cada caso imprime `OK <caso> [390|1366]` o `FALLA ...`. Codigo 1 si falla algo o hay errores de consola.
Uso:  python tests/e2e/reporte.py [--solo 390|1366] [--caso m2]
"""
import argparse, json, os, subprocess, sys, time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from acciones import GUARDIA, DOCS, PLAN, HOST, VPS, RAIZ, puerto_libre  # noqa: E402

OP_MIN = {"titulo": "Opcion", "destino": "Mendoza", "fechas": "24 al 28", "resumen": "r", "moneda": "ARS", "total": 1000, "entra": True,
          "lugares": [], "costos": [], "alojamientos": [], "ruta": {"ida": [], "vuelta": []}, "_t": 0}


class Caso:
    def __init__(self, b, port, vp, plan=None, clave=True):
        self.b, self.port, self.vp = b, port, vp
        self.plan = dict(PLAN, ops=None, **(plan or {}))
        self.api, self.errores, self.fallos, self.lineas = [], [], [], []
        self.ctx = b.new_context(viewport=VPS[vp], service_workers="block")
        self.ctx.route("**/*", self._ruta)
        self.ctx.add_init_script(GUARDIA)
        sem = ("localStorage.setItem('ruta2027_clave','ABCDEFGHIJKLMNOPQRSTUVWXYZ');" if clave else "")
        self.ctx.add_init_script("try{if(!sessionStorage.getItem('sembrado')){localStorage.setItem('ruta2027_theme','light');" + sem +
            "localStorage.setItem('ruta2027'," + json.dumps(json.dumps(DOCS)) + ");localStorage.setItem('ruta2027_plan'," +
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
    c.ok("Actualizar precios" not in txt and "Armar otras 3 opciones" not in txt, "m2 sin presupuestos: sin Actualizar precios ni Armar otras 3 opciones")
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


CASOS = {"m2": caso_m2}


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
