#!/usr/bin/env python3
"""Humo de Ruta 2027 en los TRES motores: Chromium, Firefox y WebKit (M5). Playwright de Python.

La app es un solo index.html sin dependencias: lo minimo que tiene que andar en cualquier navegador
moderno es cargar, pintar las 5 pestanas, abrir una ficha y no tirar errores. Eso es lo que se prueba
aca, en celular (390x844) y compu (1366x768), con todos los datos sembrados en localStorage.

No sale a internet: toda salida a otro host se aborta y se cuenta. /api/* se simula. No toca index.html.
Imprime una linea `OK <caso> [motor][vp]` por caso y sale con 1 si algo falla.

Uso:  python tests/e2e/humo.py [--motor chromium|firefox|webkit] [--vp 390|1366] [--casos N]
"""
import argparse, json, os, subprocess, sys, time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
from acciones import DOCS, PLAN, HOST, RAIZ, VPS, puerto_libre  # noqa: E402

MOTORES = ("chromium", "firefox", "webkit")
TABS = ("planear", "lugares", "viajes", "tips", "cuentas")


class Humo:
    """Un contexto: un motor, un viewport. Chromium usa el host ruta.test; Firefox y WebKit, 127.0.0.1."""

    def __init__(self, b, motor, port, vp, tema="light"):
        self.b, self.motor, self.port, self.vp, self.tema = b, motor, port, vp, tema
        self.host = HOST if motor == "chromium" else "127.0.0.1"
        self.etq = f"[{motor}][{vp}][{tema}]"
        self.errores, self.lineas, self.fallos, self.ajenos = [], [], [], 0

    def _ruta(self, route):
        u = urlparse(route.request.url)
        if u.hostname in (self.host, "127.0.0.1", "localhost"):
            if u.path.startswith("/api/"):
                return route.fulfill(status=200, content_type="application/json", body='{"resultados":[],"cache":false,"ia":false}')
            return route.continue_()
        self.ajenos += 1
        # tipografias y demas recursos de terceros: respuesta vacia del tipo correcto, sin red
        tipo = "text/css" if u.path.endswith(".css") or "fonts" in (u.hostname or "") else "application/json"
        return route.fulfill(status=200, content_type=tipo, body="{}" if tipo == "application/json" else "")

    def ok(self, cond, nombre, detalle=""):
        self.lineas.append(("OK " if cond else "FALLA ") + f"{nombre} {self.etq}" + ("" if cond else f" -> {detalle}"))
        if not cond:
            self.fallos.append(f"{nombre} {self.etq}: {detalle}")

    def correr(self):
        kw = {"channel": "chromium"} if self.motor == "chromium" else {}
        args = []
        if self.motor == "chromium":  # el resto de los motores no tiene este flag: se usa 127.0.0.1
            args = [f"--host-resolver-rules=MAP {HOST} 127.0.0.1, MAP * ~NOTFOUND",
                    f"--unsafely-treat-insecure-origin-as-secure=http://{HOST}:{self.port}"]
        navegador = getattr(self.b, self.motor)
        n = navegador.launch(headless=True, args=args, **kw) if self.motor == "chromium" else navegador.launch(headless=True)
        ctx = n.new_context(viewport=VPS[self.vp], service_workers="block", color_scheme=self.tema)
        try:
            ctx.route("**/*", self._ruta)
            ctx.add_init_script(
                "try{localStorage.setItem('ruta2027_theme','" + self.tema + "');"
                "localStorage.setItem('ruta2027'," + json.dumps(json.dumps(DOCS)) + ");"
                "localStorage.setItem('ruta2027_plan'," + json.dumps(json.dumps(PLAN)) + ");}catch(e){}")
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: self.errores.append("pageerror: " + str(e)[:200]))
            pg.on("console", lambda m: self.errores.append("console: " + m.text[:200])
                  if m.type == "error" and "Failed to load resource" not in m.text else None)

            t0 = time.time()
            pg.goto(f"http://{self.host}:{self.port}/", wait_until="domcontentloaded")
            pg.wait_for_selector("#view", timeout=20000)
            carga = time.time() - t0

            # 1 la app carga y pinta
            self.ok(pg.locator("#view").count() == 1, "H1 la app carga y pinta #view", f"{carga:.1f} s")
            # 2 las 5 pestanas estan
            n_tabs = pg.locator("nav.tabs button, button[data-tab]").count()
            self.ok(n_tabs >= 5, "H2 estan las 5 pestanas", f"{n_tabs} botones")
            # 3 cada pestana pinta algo y no rompe
            antes = len(self.errores)
            vacias = []
            for tab in TABS:
                pg.click(f'button[data-tab="{tab}"]')
                pg.wait_for_timeout(250)
                txt = pg.inner_text("#view").strip()
                if len(txt) < 20:
                    vacias.append(tab)
            self.ok(not vacias, "H3 las 5 pestanas pintan contenido", f"vacias={vacias}")
            self.ok(len(self.errores) == antes, "H4 navegar las 5 pestanas no tira errores", str(self.errores[antes:]))
            # 5 sin scroll horizontal
            ancho = pg.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")
            self.ok(ancho[0] <= ancho[1] + 1, "H5 sin scroll horizontal", str(ancho))
            # 6 los datos sembrados se ven
            pg.click('button[data-tab="lugares"]')
            pg.wait_for_selector("button.row", timeout=10000)
            filas = pg.locator("button.row[data-place]").count()
            esperadas = len([d for d in DOCS if d.get("kind") == "place" and d.get("tipo") != "tip"])  # los tips van a Tips
            self.ok(filas == esperadas, "H6 se ven los lugares sembrados", f"{filas} filas, se esperaban {esperadas}")
            # 7 la fila abre la ficha (no el formulario)
            pg.locator("button.row[data-place]").first.click()
            pg.wait_for_selector("#sheet h2", timeout=10000)
            self.ok(pg.locator("#sheet h2").count() == 1 and pg.locator("#pNombre").count() == 0,
                    "H7 la fila abre la ficha, no el formulario", pg.inner_text("#sheet")[:80])
            # 8 el tema pedido se aplica
            if self.tema == "dark":
                self.ok(pg.evaluate("document.documentElement.getAttribute('data-theme')") == "dark",
                        "H8 el modo oscuro se aplica", "data-theme != dark")
            else:
                self.ok(pg.evaluate("document.documentElement.getAttribute('data-theme')") != "dark",
                        "H8 el modo claro se aplica", "data-theme = dark")
            # 9 la consola quedo limpia de punta a punta
            self.ok(not self.errores, "H9 sin pageerror ni errores de consola", str(self.errores[:3]))
        except Exception as e:
            self.ok(False, "H0 la corrida termina", str(e)[:300])
        finally:
            ctx.close()
            n.close()
        return self


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--motor", choices=MOTORES)
    ap.add_argument("--vp", choices=list(VPS))
    ap.add_argument("--casos", action="store_true", help="solo imprime cuantos casos hay")
    a = ap.parse_args()
    port = puerto_libre()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                           cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    motores = [a.motor] if a.motor else list(MOTORES)
    vps = [a.vp] if a.vp else list(VPS)
    total = fallos = ajenos = 0
    faltan = []
    try:
        with sync_playwright() as p:
            for motor in motores:
                for vp in vps:
                    for tema in ("light", "dark"):
                        r = Humo(p, motor, port, vp, tema).correr()
                        print("\n".join(r.lineas), flush=True)
                        total += len(r.lineas)
                        fallos += len(r.fallos)
                        ajenos += r.ajenos
                        if r.fallos and any("no se pudo" in f or "Executable doesn" in f for f in r.fallos):
                            faltan.append(motor)
    finally:
        srv.terminate()
    print(f"\nRESUMEN humo: motores={','.join(motores)} casos={total} fallos={fallos} pedidos_ajenos_abortados={ajenos}")
    if faltan:
        print("Falta instalar el motor: python -m playwright install " + " ".join(sorted(set(faltan))))
    sys.exit(1 if fallos else 0)


if __name__ == "__main__":
    main()
