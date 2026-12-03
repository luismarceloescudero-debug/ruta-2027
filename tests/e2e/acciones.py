#!/usr/bin/env python3
"""Prueba real (clic) de la ficha del lugar de Ruta 2027 (M1c). Playwright de Python.

Sirve el repo por HTTP, abre la app en el host ruta.test (como en produccion, no localhost), con y sin service worker,
en 390x844 y 1366x768. /ir se simula con un 302 y TODA salida a otro host se aborta y se anota: nunca se envia nada.
Imprime una linea por caso: `OK <boton> -> <host/ruta> [390|1366][sw|sin-sw]`.
Termina con codigo 1 si algun caso falla, hay errores de consola/pageerror o un popup cae en el propio host.

Uso:  python tests/e2e/acciones.py [--solo 390|1366] [--sw sw|sin-sw] [--capturas]
Si existe la variable CHROME se usa ese ejecutable; si no, el Chromium de Playwright.
"""
import argparse, json, os, socket, subprocess, sys, time
from urllib.parse import urlparse, parse_qs, unquote
from playwright.sync_api import sync_playwright

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
HOST = "ruta.test"
VPS = {"390": {"width": 390, "height": 844}, "1366": {"width": 1366, "height": 768}}

PLAN = {"salida": "Mendoza, Mendoza", "desde": "2027-03-24", "hasta": "2027-03-28", "monto": "800000", "moneda": "ARS",
        "modo": "max", "personas": 2, "transporte": "auto", "horas": 7, "nivel": 1, "paises": ["Argentina"], "zonas": [], "excl": []}
A = {"kind": "place", "id": "ig_Aaa111", "nombre": "Cabana del Lago", "localidad": "San Martin de los Andes", "provincia": "Neuquen",
     "region": "Patagonia", "tipo": "alojamiento", "estado": "quiero", "link": "", "precio": "$150.000 la noche",
     "contacto": {"wa": "5492944123456", "mail": "reservas@cabana.com"}}
B = {"kind": "place", "id": "p_hostal", "nombre": "Hostal Sin Contacto", "localidad": "Merlo", "provincia": "San Luis",
     "region": "Cuyo", "tipo": "alojamiento", "estado": "quiero", "link": "https://www.instagram.com/reel/Bbb222/"}
C = {"kind": "place", "id": "p_comida", "nombre": "Parrilla del Centro", "localidad": "Mendoza", "provincia": "Mendoza",
     "region": "Cuyo", "tipo": "comida", "estado": "quiero"}
DOCS = [A, B, C]


def puerto_libre():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


class Corrida:
    def __init__(self, b, port, vp, sw, capturas):
        self.b, self.port, self.vp, self.sw, self.capturas = b, port, vp, sw, capturas
        self.etq = f"[{vp}][{'sw' if sw else 'sin-sw'}]"
        self.salidas, self.errores, self.popups_propios, self.abortadas = [], [], 0, 0
        self.fallos, self.lineas = [], []

    # -- infraestructura
    def ruta(self, route):
        u = urlparse(route.request.url)
        if u.hostname == HOST:
            if u.path == "/ir":
                dest = unquote(parse_qs(u.query).get("u", [""])[0])
                d = urlparse(dest)
                if d.scheme != "https" or d.hostname in (None, HOST):
                    return route.fulfill(status=400, body="host no permitido")
                self.salidas.append(("302", dest))
                return route.fulfill(status=302, headers={"location": dest}, body="")
            return route.continue_()
        self.salidas.append(("abortada", route.request.url)); self.abortadas += 1
        return route.abort()

    def abrir(self):
        self.ctx = self.b.new_context(viewport=VPS[self.vp], service_workers="allow" if self.sw else "block",
                                      permissions=["clipboard-read", "clipboard-write"])
        self.ctx.route("**/*", self.ruta)
        self.ctx.add_init_script("if(!sessionStorage.getItem('sembrado')){sessionStorage.setItem('sembrado','1');"
            "localStorage.setItem('ruta2027_theme','light');localStorage.setItem('ruta2027'," + json.dumps(json.dumps(DOCS)) + ");"
            "localStorage.setItem('ruta2027_plan'," + json.dumps(json.dumps(PLAN)) + ");}")
        self.pg = self.ctx.new_page()
        self.pg.on("pageerror", lambda e: self.errores.append("pageerror: " + str(e)[:160]))
        self.pg.on("console", lambda m: self.errores.append("console: " + m.text[:160]) if m.type == "error" and "Failed to load resource" not in m.text else None)
        self.ctx.on("page", self.nueva)
        self.pg.goto(f"http://{HOST}:{self.port}/"); self.pg.wait_for_selector("#view")
        if self.sw:  # el service worker tiene que controlar la pagina de verdad
            self.pg.evaluate("navigator.serviceWorker.ready.then(()=>1)")
            self.pg.reload(); self.pg.wait_for_selector("#view")
            ctrl = self.pg.evaluate("!!navigator.serviceWorker.controller")
            self.ok_if(ctrl, "service worker controla la pagina", f"{HOST}/ (controller)")
        self.pg.click('button[data-tab="lugares"]'); self.pg.wait_for_selector("button.row")

    def nueva(self, page):
        self.ult_popup = page

    def ok_if(self, cond, boton, destino, extra=""):
        if cond:
            self.lineas.append(f"OK {boton} -> {destino} {self.etq}")
        else:
            self.fallos.append(f"{boton} {self.etq} {extra}")
            self.lineas.append(f"FALLA {boton} -> {destino} {self.etq} {extra}")

    def clic_externo(self, loc):
        """Hace clic y devuelve la ultima salida externa anotada (el popup se abre y su carga se aborta)."""
        self.salidas.clear(); self.ult_popup = None
        loc.click()
        for _ in range(40):
            if self.salidas:
                break
            self.pg.wait_for_timeout(100)
        self.pg.wait_for_timeout(150)
        ext = [u for k, u in self.salidas]  # abortadas, o el destino del 302 de /ir
        pp = self.ult_popup
        if pp is not None:
            try:
                pu = urlparse(pp.url)
                if pu.hostname == HOST and pu.path != "/ir" and not ext:
                    self.popups_propios += 1
            except Exception:
                pass
            try: pp.close()
            except Exception: pass
        return ext[-1] if ext else ""

    def fila(self, id_):
        return self.pg.locator(f'button.row[data-place="{id_}"]')

    def abrir_ficha(self, id_):
        self.fila(id_).click(); self.pg.wait_for_selector("#sheet h2")

    def cerrar(self):
        c = self.pg.locator("#fichaCerrar")
        if c.count():
            c.click()
        elif self.pg.locator("#cancel").count():
            self.pg.click("#cancel")
        self.pg.wait_for_timeout(120)

    def captura(self, nombre):
        if self.capturas:
            os.makedirs(self.capturas, exist_ok=True)
            self.pg.screenshot(path=os.path.join(self.capturas, f"{nombre}-{self.vp}.png"))

    # -- casos
    def correr(self):
        self.abrir()
        pg = self.pg
        try:
            # 1 la fila abre la ficha, no el formulario
            self.captura("despues-fila")
            self.abrir_ficha(A["id"])
            h2 = pg.inner_text("#sheet h2")
            self.ok_if(h2 == A["nombre"] and pg.locator("#pNombre").count() == 0, "1 fila abre la ficha (h2, no formulario)", f"{HOST}/ h2={h2}", f"h2={h2}")
            self.captura("despues-ficha")
            self.cerrar()
            # 2 «Ver reel» de la fila
            u = self.clic_externo(pg.locator('.rowbox:has(button[data-place="ig_Aaa111"]) a.rowreel'))
            self.ok_if(u.startswith("https://www.instagram.com/reel/Aaa111/"), "2 Ver reel (fila)", u.replace("https://", "")[:60], u)
            # 3 reel de la ficha
            self.abrir_ficha(A["id"])
            u = self.clic_externo(pg.locator('#sheet a[data-acc="reel"]'))
            self.ok_if(u.startswith("https://www.instagram.com/reel/Aaa111/"), "3 Ver reel (ficha)", u.replace("https://", "")[:60], u)
            # 4 Google Maps
            u = self.clic_externo(pg.locator('#sheet a[data-acc="maps"]'))
            self.ok_if(u.startswith("https://www.google.com/maps/search/") and "Cabana" in u, "4 Abrir en Google Maps", u.replace("https://", "")[:70], u)
            # 5 Como llegar
            u = self.clic_externo(pg.locator('#sheet a[data-acc="llegar"]'))
            self.ok_if(u.startswith("https://www.google.com/maps/dir/") and "origin=Mendoza" in u, "5 Como llegar", u.replace("https://", "")[:70], u)
            # 6 Booking via /ir
            u = self.clic_externo(pg.locator('#sheet a[data-acc="booking"]'))
            via = any(k == "302" for k, _ in self.salidas)
            self.ok_if(u.startswith("https://www.booking.com/") and "checkin=2027-03-24" in u and via, "6 Reservar en Booking (via /ir 302)", "www.booking.com/searchresults checkin=2027-03-24", u)
            # 7 Airbnb
            u = self.clic_externo(pg.locator('#sheet a[data-acc="airbnb"]'))
            self.ok_if(u.startswith("https://www.airbnb.com.ar/") and "checkin=2027-03-24" in u, "7 Buscar en Airbnb (via /ir 302)", "www.airbnb.com.ar/s checkin=2027-03-24", u)
            # 8 WhatsApp
            u = self.clic_externo(pg.locator('#sheet a[data-acc="wa"]'))
            self.ok_if(u.startswith("https://wa.me/5492944123456?text="), "8 Consultar por WhatsApp", "wa.me/5492944123456?text=...", u)
            pg.evaluate("localStorage.removeItem('ruta2027_consultas')")
            self.cerrar(); self.abrir_ficha(A["id"])
            # 9 mailto con subject (el clic no navega: se verifica el enlace y que no abre popup propio)
            href = pg.get_attribute('#sheet a[data-acc="mail"]', "href") or ""
            self.ult_popup = None
            pg.locator('#sheet a[data-acc="mail"]').click(); pg.wait_for_timeout(300)
            self.ok_if(href.startswith("mailto:reservas@cabana.com?subject=Consulta%20disponibilidad") and "&body=" in href, "9 Consultar por mail", "mailto:reservas@cabana.com?subject=...", href)
            pg.evaluate("localStorage.removeItem('ruta2027_consultas')")
            self.cerrar(); self.abrir_ficha(A["id"])
            u = self.clic_externo(pg.locator('#sheet a[data-acc="gmail"]'))
            self.ok_if(u.startswith("https://mail.google.com/mail/?view=cm&fs=1&to=reservas%40cabana.com&su="), "9b Abrir en Gmail web", "mail.google.com/mail/?view=cm&fs=1&to=...", u)
            # 11 Copiar mensaje = texto de armarConsulta
            esperado = pg.evaluate("armarConsulta(S.places.find(p=>p.id==='ig_Aaa111'),S.plan,'').texto")
            pg.locator('#sheet [data-acc="copiar"]').click(); pg.wait_for_timeout(200)
            copiado = pg.evaluate("navigator.clipboard.readText()")
            self.ok_if(copiado == esperado and "Cabana del Lago" in copiado, "11 Copiar mensaje", f"portapapeles ({len(copiado)} caracteres = armarConsulta)", copiado[:60])
            self.cerrar()
            # 10 sin contacto: aviso y sin botones wa/mail
            self.abrir_ficha(B["id"])
            n_wa, n_mail = pg.locator('#sheet [data-acc="wa"], #sheet a[href^="https://wa.me"]').count(), pg.locator('#sheet [data-acc="mail"], #sheet [data-acc="gmail"], #sheet a[href^="mailto:"]').count()
            aviso = "Falta el WhatsApp" in pg.inner_text("#sheet") and "Falta el mail" in pg.inner_text("#sheet")
            self.ok_if(n_wa == 0 and n_mail == 0 and aviso, "10 sin contacto: aviso y sin botones wa/mail", f"{HOST}/ (aviso en la ficha)", f"wa={n_wa} mail={n_mail} aviso={aviso}")
            self.captura("despues-ficha-sin-contacto")
            # 12 Editar -> guardar contacto -> reabrir muestra WhatsApp
            pg.click("#fichaEditar"); pg.wait_for_selector("#pWa")
            pg.fill("#pWa", "+54 9 2656 123456"); pg.fill("#pMail", "hostal@merlo.com")
            pg.click("#save"); pg.wait_for_function("!document.querySelector('#dlg')||!document.querySelector('dialog[open]')")
            self.abrir_ficha(B["id"])
            href = pg.get_attribute('#sheet a[data-acc="wa"]', "href") if pg.locator('#sheet a[data-acc="wa"]').count() else ""
            self.ok_if((href or "").startswith("https://wa.me/5492656123456?text="), "12 Editar, guardar contacto y reabrir", "wa.me/5492656123456?text=... (en la ficha)", href or "")
            self.cerrar()
            # 13 las 5 pestañas sin errores
            antes = len(self.errores)
            for tab in ("planear", "lugares", "viajes", "tips", "cuentas"):
                pg.click(f'button[data-tab="{tab}"]'); pg.wait_for_timeout(200)
            self.ok_if(len(self.errores) == antes, "13 las 5 pestanas sin errores", f"{HOST}/ (planear, lugares, viajes, tips, cuentas)", str(self.errores[antes:]))
        except Exception as e:
            self.fallos.append(f"excepcion {self.etq}: {str(e)[:300]}")
            self.lineas.append(f"FALLA excepcion {self.etq}: {str(e)[:300]}")
        finally:
            self.ctx.close()
        return self


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--solo", choices=list(VPS)); ap.add_argument("--sw", choices=["sw", "sin-sw"])
    ap.add_argument("--capturas", help="carpeta donde guardar capturas de la ficha")
    a = ap.parse_args()
    port = puerto_libre()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    total_err = total_pop = fallos = 0
    try:
        with sync_playwright() as p:
            kw = {"executable_path": os.environ["CHROME"]} if os.environ.get("CHROME") else {"channel": "chromium"}  # el headless nuevo: el viejo ignora el flag de origen seguro
            b = p.chromium.launch(headless=True, args=["--no-sandbox", f"--host-resolver-rules=MAP {HOST} 127.0.0.1, MAP * ~NOTFOUND",  # ademas de abortar, ningun otro host resuelve
                                                      f"--unsafely-treat-insecure-origin-as-secure=http://{HOST}:{port}"], **kw)
            for vp in ([a.solo] if a.solo else list(VPS)):
                for sw in ([a.sw == "sw"] if a.sw else [True, False]):
                    r = Corrida(b, port, vp, sw, a.capturas if sw is False or a.sw else None).correr()
                    print("\n".join(r.lineas), flush=True)
                    print(f"-- {r.etq}: errores de consola/pageerror={len(r.errores)} popups al propio host={r.popups_propios} salidas externas abortadas={r.abortadas}", flush=True)
                    for e in r.errores: print("   ", e)
                    total_err += len(r.errores); total_pop += r.popups_propios; fallos += len(r.fallos)
            b.close()
    finally:
        srv.terminate()
    print(f"\nRESUMEN: fallos={fallos} errores={total_err} popups_propios={total_pop}")
    sys.exit(1 if (fallos or total_err or total_pop) else 0)


if __name__ == "__main__":
    main()
