#!/usr/bin/env python3
"""Regresion visual de Ruta 2027: las 5 pestanas x 2 anchos x claro/oscuro (M5).

Toma 20 capturas (pestanas planear, lugares, viajes, tips y cuentas en 390x844 y 1366x768, claro y
oscuro) y las compara contra las referencias de tests/e2e/referencias/. Falla si alguna pantalla
cambio mas de la cuenta.

Las referencias se generan SIEMPRE en Linux (la CI), porque el dibujo de las tipografias cambia
entre sistemas: las de Windows no sirven. Para generarlas:

    python tests/e2e/visual.py --generar        # en Linux; en Windows avisa y no genera

Se compara pixel a pixel con tests/e2e/png.py (sin dependencias): un pixel cuenta como distinto si
algun canal se corre mas de TOLERANCIA, y la pantalla falla si pasa de UMBRAL del total.

Determinismo: reloj fijo (page.clock), zona horaria y idioma fijos, sin service worker, sin red
(todo host ajeno se aborta), animaciones y transiciones terminadas, cursor oculto y los mapas
tapados con un rectangulo liso (Leaflet depende de la red y del momento en que carga).

Uso:  python tests/e2e/visual.py [--generar] [--solo 390|1366] [--tema light|dark] [--tab planear]
Salida: 0 si todo coincide (o si genero), 1 si hay diferencias, 2 si faltan las referencias.
"""
import argparse, json, os, subprocess, sys, time
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
import png  # noqa: E402
from acciones import DOCS, PLAN, HOST, RAIZ, puerto_libre  # noqa: E402

REFS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "referencias")
VPS = {"390": {"width": 390, "height": 844}, "1366": {"width": 1366, "height": 768}}
TABS = ("planear", "lugares", "viajes", "tips", "cuentas")
TEMAS = ("light", "dark")
TOLERANCIA = 10   # diferencia maxima por canal (0-255) que se considera el mismo pixel
UMBRAL = 0.0015   # 0,15 % de los pixeles: por debajo es ruido de antialias
AHORA = datetime(2026, 12, 5, 12, 0, 0, tzinfo=timezone(timedelta(hours=-3)))  # reloj fijo: nada depende del dia
TAPAR = ".mapa, .mapa-vp, .lf-mapa, iframe"  # mapas: dependen de la red y del momento en que carga


class Pantalla:
    def __init__(self, b, port, vp, tema, salida):
        self.b, self.port, self.vp, self.tema, self.salida = b, port, vp, tema, salida
        self.ajenos, self.errores = 0, []

    def _ruta(self, route):
        u = urlparse(route.request.url)
        if u.hostname in (HOST, "127.0.0.1", "localhost"):
            if u.path.startswith("/api/"):
                return route.fulfill(status=200, content_type="application/json", body='{"resultados":[],"cache":false,"ia":false}')
            return route.continue_()
        self.ajenos += 1
        tipo = "text/css" if u.path.endswith(".css") or "fonts" in (u.hostname or "") else "application/json"
        return route.fulfill(status=200, content_type=tipo, body="{}" if tipo == "application/json" else "")

    def correr(self, tabs):
        """Devuelve {nombre: ruta_png} con una captura por pestana."""
        ctx = self.b.new_context(viewport=VPS[self.vp], color_scheme=self.tema, service_workers="block",
                                 timezone_id="America/Argentina/Buenos_Aires", locale="es-AR", device_scale_factor=1)
        hechas = {}
        try:
            ctx.route("**/*", self._ruta)
            ctx.add_init_script(
                "try{localStorage.setItem('ruta2027_theme','" + self.tema + "');"
                "localStorage.setItem('ruta2027'," + json.dumps(json.dumps(DOCS)) + ");"
                "localStorage.setItem('ruta2027_plan'," + json.dumps(json.dumps(PLAN)) + ");}catch(e){}")
            pg = ctx.new_page()
            pg.clock.set_fixed_time(AHORA)
            pg.on("pageerror", lambda e: self.errores.append(str(e)[:160]))
            pg.goto(f"http://{HOST}:{self.port}/", wait_until="domcontentloaded")
            pg.wait_for_selector("#view", timeout=20000)
            pg.evaluate("document.fonts && document.fonts.ready")
            pg.wait_for_timeout(700)
            for tab in tabs:
                pg.click(f'button[data-tab="{tab}"]')
                pg.wait_for_timeout(450)
                pg.evaluate("window.scrollTo(0,0)")
                pg.wait_for_timeout(120)
                nombre = f"{self.vp}-{self.tema}-{tab}"
                destino = os.path.join(self.salida, nombre + ".png")
                pg.screenshot(path=destino, animations="disabled", caret="hide",
                              mask=[pg.locator(TAPAR)], mask_color="#808080")
                hechas[nombre] = destino
        finally:
            ctx.close()
        return hechas


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--generar", action="store_true", help="escribe las referencias (solo en Linux)")
    ap.add_argument("--solo", choices=list(VPS))
    ap.add_argument("--tema", choices=list(TEMAS))
    ap.add_argument("--tab", choices=list(TABS))
    ap.add_argument("--salida", default=os.path.join(RAIZ, "evidencia", "visual"))
    a = ap.parse_args()
    if a.generar and sys.platform != "linux":
        print("Las referencias se generan en Linux (la CI): en " + sys.platform +
              " el dibujo de las tipografias cambia y no sirven. Se usa --generar solo alla.")
        return 2
    os.makedirs(a.salida, exist_ok=True)
    if a.generar:
        os.makedirs(REFS, exist_ok=True)
    vps = [a.solo] if a.solo else list(VPS)
    temas = [a.tema] if a.tema else list(TEMAS)
    tabs = [a.tab] if a.tab else list(TABS)
    faltan = [f"{vp}-{t}-{tab}.png" for vp in vps for t in temas for tab in tabs
              if not a.generar and not os.path.exists(os.path.join(REFS, f"{vp}-{t}-{tab}.png"))]
    if faltan:
        print(f"Faltan {len(faltan)} referencias en tests/e2e/referencias/ (se generan en Linux con --generar): " + ", ".join(faltan[:4]))
        return 2
    port = puerto_libre()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                           cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    ok, malas, errores, ajenos = 0, [], [], 0
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True, args=["--no-sandbox", f"--host-resolver-rules=MAP {HOST} 127.0.0.1, MAP * ~NOTFOUND",
                                                      f"--unsafely-treat-insecure-origin-as-secure=http://{HOST}:{port}"],
                                  channel="chromium")
            for vp in vps:
                for tema in temas:
                    pant = Pantalla(b, port, vp, tema, a.salida)
                    for nombre, ruta in sorted(pant.correr(tabs).items()):
                        if a.generar:
                            png_bytes = open(ruta, "rb").read()
                            with open(os.path.join(REFS, nombre + ".png"), "wb") as fh:
                                fh.write(png_bytes)
                            print(f"generada {nombre}.png")
                            ok += 1
                            continue
                        ref = os.path.join(REFS, nombre + ".png")
                        distintos, total, detalle = png.comparar(ref, ruta, TOLERANCIA)
                        if distintos is None:
                            malas.append((nombre, detalle))
                            print(f"FALLA {nombre}: {detalle}")
                        elif distintos / total > UMBRAL:
                            malas.append((nombre, f"{distintos} px ({100 * distintos / total:.2f} %), {detalle}"))
                            print(f"FALLA {nombre}: {distintos} de {total} px cambiaron ({100 * distintos / total:.2f} %), {detalle}")
                        else:
                            ok += 1
                            print(f"OK {nombre}: {distintos} px distintos ({100 * distintos / total:.3f} %)")
                    errores += pant.errores
                    ajenos += pant.ajenos
            b.close()
    finally:
        srv.terminate()
    if a.generar:
        print(f"\n{ok} referencias escritas en tests/e2e/referencias/ (Linux). Commitealas tal cual.")
        return 0
    print(f"\nRESUMEN visual: pantallas={ok + len(malas)} ok={ok} distintas={len(malas)} "
          f"umbral={100 * UMBRAL:.2f} % tolerancia={TOLERANCIA}/255 errores={len(errores)} ajenos_abortados={ajenos}")
    for e in errores[:5]:
        print("   ", e)
    return 1 if (malas or errores) else 0


if __name__ == "__main__":
    sys.exit(main())
