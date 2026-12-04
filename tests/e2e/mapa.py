#!/usr/bin/env python3
"""M4a: prueba real (clic) del mapa propio con Leaflet. Playwright de Python.

Reusa de reporte.py el sitio ruta.test, el GUARDIA (el correo de Windows NUNCA se abre) y los datos simulados. Toda salida a otro host
se aborta, salvo las teselas de OpenStreetMap, que se cuentan y se contestan con un PNG de 1x1 (no se descarga mapa de verdad).
Verifica: el mapa carga desde /vendor/leaflet/, pide teselas, hay 2 capas de linea con colores distintos (la vuelta punteada), la
atribucion de OpenStreetMap se ve, un clic en una parada abre su ventana con «Navegar hasta acá», no queda iframe de Google y no hay
errores de consola. Uso:  python tests/e2e/mapa.py [--solo 390|1366]
"""
import argparse, base64, json, os, subprocess, sys, time
from urllib.parse import urlparse, urlsplit
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from acciones import HOST, VPS, RAIZ, puerto_libre  # noqa: E402
from reporte import Caso, OP_MIN  # noqa: E402

PNG1 = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=")
OP = {**OP_MIN, "destino": "Bariloche", "titulo": "Mendoza a Bariloche",
      "alojamientos": [{"rol": "Base", "nombre": "Cabaña del lago", "noches": 3, "lat": -41.13, "lng": -71.31, "precio_noche": 90000, "localidad": "Bariloche, Río Negro"}],
      "ruta": {"ida": [{"lugar": "Mendoza", "lat": -32.89, "lng": -68.85, "horas": 0, "tipo": "origen"},
                       {"lugar": "Neuquén", "lat": -38.95, "lng": -68.06, "horas": 9, "tipo": "paso"},
                       {"lugar": "Bariloche", "lat": -41.13, "lng": -71.31, "horas": 6, "tipo": "base"}], "vuelta": []}}


class CasoMapa(Caso):
    def __init__(self, *a, osrm=True, **k):
        super().__init__(*a, **k)
        self.teselas, self.osrm = 0, osrm

    def _osrm(self, route):
        # OSRM de mentira: devuelve la geometria uniendo los puntos pedidos (50 puntos por tramo), con la forma real de la respuesta.
        pts = [tuple(map(float, x.split(","))) for x in urlsplit(route.request.url).path.split("/driving/")[1].split(";")]
        co = []
        for (a, b) in zip(pts, pts[1:]):
            co += [[a[0] + (b[0] - a[0]) * i / 50, a[1] + (b[1] - a[1]) * i / 50] for i in range(50)]
        co.append(list(pts[-1]))
        legs = [{"distance": 1000, "duration": 600} for _ in pts[1:]]
        return route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"routes": [{"distance": 1000 * len(legs), "duration": 600 * len(legs), "geometry": {"coordinates": co}, "legs": legs}]}))

    def _ruta(self, route):
        u = urlparse(route.request.url)
        if u.hostname == "router.project-osrm.org" and self.osrm:
            return self._osrm(route)
        if u.hostname == "tile.openstreetmap.org":
            self.teselas += 1
            return route.fulfill(status=200, content_type="image/png", body=PNG1)
        return super()._ruta(route)


def caso_mapa(b, port, vp):
    c = CasoMapa(b, port, vp, plan={"ops": [None, OP, None], "nivel": 1, "salida": "Mendoza, Mendoza"})
    c.abrir()
    c.pg.wait_for_selector(".mapa .leaflet-container", timeout=15000)
    c.pg.wait_for_timeout(800)
    c.ok(c.pg.locator(".mapa iframe").count() == 0, "mapa: no queda el iframe de Google")
    c.ok(c.pg.locator(".mapa .lf-mapa.leaflet-container").count() == 1, "mapa: el mapa propio esta montado")
    c.ok(c.teselas > 0, "mapa: pide teselas de OpenStreetMap", f"teselas={c.teselas}")
    trazos = c.pg.eval_on_selector_all(".leaflet-overlay-pane path", "ps=>ps.map(p=>({s:p.getAttribute('stroke'),d:p.getAttribute('stroke-dasharray')}))")
    ida = [t for t in trazos if (t["s"] or "").lower() == "#ffc857"]
    vuelta = [t for t in trazos if (t["s"] or "").lower() == "#5eead4"]
    c.ok(len(ida) >= 1 and len(vuelta) >= 1 and ida[0]["s"].lower() != vuelta[0]["s"].lower(), "mapa: 2 capas de linea con colores distintos", f"ida={len(ida)} vuelta={len(vuelta)}")
    c.ok(bool(ida) and not ida[0]["d"] and bool(vuelta) and bool(vuelta[0]["d"]), "mapa: la ida es llena y la vuelta punteada", f"{ida[:1]} {vuelta[:1]}")
    at = c.pg.locator(".leaflet-control-attribution")
    c.ok(at.count() == 1 and at.is_visible() and "OpenStreetMap" in at.inner_text(), "mapa: la atribucion de OpenStreetMap se ve")
    leyenda = c.pg.inner_text(".mapa .mapa-lg")
    c.ok("Ida (línea llena)" in leyenda and "Vuelta (línea punteada)" in leyenda, "mapa: la leyenda explica ida y vuelta")
    est = c.pg.inner_text(".mapa [data-lf-est]")
    c.ok("estaci" in est and "OpenStreetMap" in est, "mapa: resumen de estaciones con su atribucion", est[:90])
    rojos = c.pg.locator(".leaflet-overlay-pane path[stroke='#E5484D']")
    c.ok(rojos.count() >= 1, "mapa: los tramos de mas de 250 km sin estacion van en rojo", f"rojos={rojos.count()}")
    c.ok(c.pg.locator(".leaflet-overlay-pane path[fill='#FF9F43']").count() >= 1, "mapa: hay estaciones de servicio dibujadas")
    # clic real en una parada (circulo violeta) -> ventana con «Navegar hasta acá»
    paradas = c.pg.locator(".leaflet-overlay-pane path.leaflet-interactive[fill='#B8A9FF']")
    c.ok(paradas.count() >= 3, "mapa: las 3 paradas estan dibujadas", f"paradas={paradas.count()}")
    paradas.nth(1).dispatch_event("click")
    c.pg.wait_for_selector(".leaflet-popup-content a", timeout=5000)
    href = c.pg.get_attribute(".leaflet-popup-content a", "href")
    c.ok(bool(href) and href.startswith("https://www.google.com/maps/dir/?api=1&destination=-38.95") and "travelmode=driving" in href, "mapa: «Navegar hasta acá» arma el enlace", href or "")
    c.ok("Neuquén" in c.pg.inner_text(".leaflet-popup-content"), "mapa: la ventana dice el nombre de la parada")
    alo = c.pg.locator(".leaflet-overlay-pane path.leaflet-interactive[fill='#7BE495']")
    c.ok(alo.count() == 1, "mapa: el alojamiento esta dibujado", f"aloj={alo.count()}")
    c.ok(not c.errores, "mapa sin errores de consola", str(c.errores))
    c.ctx.close(); return c


def caso_sin_osrm(b, port, vp):
    """Si la ruta por caminos no llega, el mapa igual se ve, pero NO afirma estaciones ni huecos que quedarian mal ubicados."""
    c = CasoMapa(b, port, vp, osrm=False, plan={"ops": [None, OP, None], "nivel": 1, "salida": "Mendoza, Mendoza"})
    c.abrir()
    c.pg.wait_for_selector(".mapa .leaflet-container", timeout=15000)
    c.pg.wait_for_timeout(1500)
    txt = c.pg.inner_text(".mapa [data-lf-est]")
    c.ok("no marco estaciones" in txt, "sin OSRM: el texto lo dice", txt[:100])
    c.ok(c.pg.locator(".leaflet-overlay-pane path[fill='#FF9F43']").count() == 0 and c.pg.locator(".leaflet-overlay-pane path[stroke='#E5484D']").count() == 0, "sin OSRM: ni estaciones ni tramos rojos inventados")
    c.ok(c.pg.locator(".leaflet-overlay-pane path[stroke='#FFC857']").count() >= 1, "sin OSRM: la linea de ida se dibuja con las paradas")
    c.ok(not c.errores, "sin OSRM sin errores de consola", str(c.errores))
    c.ctx.close(); return c


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--solo", choices=list(VPS)); a = ap.parse_args()
    port = puerto_libre()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1); fallos = 0
    try:
        with sync_playwright() as p:
            kw = {"executable_path": os.environ["CHROME"]} if os.environ.get("CHROME") else {"channel": "chromium"}
            b = p.chromium.launch(headless=True, args=["--no-sandbox", f"--host-resolver-rules=MAP {HOST} 127.0.0.1, MAP tile.openstreetmap.org 127.0.0.1, MAP router.project-osrm.org 127.0.0.1, MAP * ~NOTFOUND",
                                                      f"--unsafely-treat-insecure-origin-as-secure=http://{HOST}:{port}"], **kw)
            for vp in ([a.solo] if a.solo else list(VPS)):
                r = caso_mapa(b, port, vp); print("\n".join(r.lineas), flush=True); fallos += len(r.fallos)
            b.close()
    finally:
        srv.terminate()
    print(f"\nRESUMEN: fallos={fallos}"); sys.exit(1 if fallos else 0)


if __name__ == "__main__":
    main()
