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
        "modo": "max", "personas": 2, "transporte": "auto", "horas": 7, "nivel": 1, "paises": ["Argentina"], "zonas": [], "excl": [],
        # M2: «Para tus fechas» (y sus filas) solo aparece con presupuestos armados
        "ops": [{"titulo": "Opcion", "destino": "Mendoza", "fechas": "24 al 28", "resumen": "r", "moneda": "ARS", "total": 1000, "entra": True,
                 "lugares": [], "costos": [], "alojamientos": [], "ruta": {"ida": [], "vuelta": []}, "_t": 0}, None, None]}
A = {"kind": "place", "id": "ig_Aaa111", "nombre": "Cabana del Lago", "localidad": "San Martin de los Andes", "provincia": "Neuquen",
     "region": "Patagonia", "tipo": "alojamiento", "estado": "quiero", "link": "", "precio": "$150.000 la noche",
     "contacto": {"wa": "5492944123456", "mail": "reservas@cabana.com"}}
B = {"kind": "place", "id": "p_hostal", "nombre": "Hostal Sin Contacto", "localidad": "Merlo", "provincia": "San Luis",
     "region": "Cuyo", "tipo": "alojamiento", "estado": "quiero", "link": "https://www.instagram.com/reel/Bbb222/"}
C = {"kind": "place", "id": "p_comida", "nombre": "Parrilla del Centro", "localidad": "Mendoza", "provincia": "Mendoza",
     "region": "Cuyo", "tipo": "comida", "estado": "quiero"}
D = {"kind": "place", "id": "p_posada", "nombre": "Posada del Sol", "localidad": "Villa Traful", "provincia": "Neuquen",
     "region": "Patagonia", "tipo": "alojamiento", "estado": "quiero", "contacto": {"mail": "posada@sol.com", "wa": "5492944000111"}}
E = {"kind": "place", "id": "p_hostal2", "nombre": "Hostal Dos", "localidad": "Tilcara", "provincia": "Jujuy",
     "region": "Noroeste", "tipo": "alojamiento", "estado": "quiero", "contacto": {"wa": "5491155550000"}}
T = {"kind": "place", "id": "ig_Tip999", "nombre": "Truco de millas", "tipo": "tip", "estado": "quiero", "cuenta": "vuelos.baratos", "region": "Buenos Aires"}
def _pt(l, la, lo, t="paso"): return {"lugar": l, "lat": la, "lng": lo, "tipo": t}
_IDA = [_pt("Mendoza", -32.89, -68.84, "salida"), _pt("San Luis", -33.3, -66.33), _pt("Merlo", -32.34, -65.01), _pt("Cordoba", -31.42, -64.18),
        _pt("Santiago del Estero", -27.78, -64.26), _pt("Salta & Co <1>", -24.78, -65.41, "base")]
V = {"kind": "trip", "id": "t_gpx", "nombre": "Norte & \"sol\" <3", "desde": "2027-03-24", "hasta": "2027-03-28", "region": "Noroeste",
     "ruta": {"ida": _IDA, "vuelta": list(reversed(_IDA))}}
DOCS = [A, B, C, D, E, T, V]


# En fase de captura sobre document: guarda el href de todo enlace que no sea http/https en window.__externos y cancela
# la navegacion con preventDefault() SIN stopPropagation, asi el handler de la app (que anota la consulta) sigue corriendo.
GUARDIA = """(()=>{const g=e=>{const a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a)return;let u;try{u=new URL(a.href)}catch(_){return}
const blobPropio=u.protocol==='blob:'&&a.hasAttribute('download')&&u.origin===location.origin;
if(u.protocol!=='http:'&&u.protocol!=='https:'&&!blobPropio){(window.__externos=window.__externos||[]).push(a.href);e.preventDefault();}};
document.addEventListener('click',g,true);document.addEventListener('auxclick',g,true);})();"""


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
        self.ctx.add_init_script(GUARDIA)
        self.ctx.add_init_script("try{if(!sessionStorage.getItem('sembrado')){"
            "localStorage.setItem('ruta2027_theme','light');localStorage.setItem('ruta2027'," + json.dumps(json.dumps(DOCS)) + ");"
            "localStorage.setItem('ruta2027_plan'," + json.dumps(json.dumps(PLAN)) + ");sessionStorage.setItem('sembrado','1');}}"
            "catch(e){window.__siembraError=String(e&&e.message||e);}")
        self.pg = self.ctx.new_page()
        self.pg.on("pageerror", lambda e: self.errores.append("pageerror: " + str(e)[:160]))
        self.pg.on("console", lambda m: self.errores.append("console: " + m.text[:160]) if m.type == "error" and "Failed to load resource" not in m.text else None)
        self.ctx.on("page", self.nueva)
        self.pg.goto(f"http://{HOST}:{self.port}/"); self.pg.wait_for_selector("#view")
        se = self.pg.evaluate("window.__siembraError||''")
        if se: self.errores.append("siembra: " + se[:160])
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

    def consultas(self):
        return json.loads(self.pg.evaluate("localStorage.getItem('ruta2027_consultas')||'[]'"))

    def clic_externo(self, loc, **kw):
        """Hace clic y devuelve la ultima salida externa anotada (el popup se abre y su carga se aborta)."""
        self.salidas.clear(); self.ult_popup = None
        loc.click(**kw)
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
            # 8 WhatsApp: queda 1 entrada y al reabrir el boton ya no esta (no se borra nada a mano)
            u = self.clic_externo(pg.locator('#sheet a[data-acc="wa"]'))
            self.ok_if(u.startswith("https://wa.me/5492944123456?text="), "8 Consultar por WhatsApp", "wa.me/5492944123456?text=...", u)
            n = self.consultas()
            self.ok_if(len(n) == 1 and n[0]["lugar"] == "ig_Aaa111" and n[0]["estado"] == "enviada", "8a queda 1 entrada anotada (enviada)", "localStorage ruta2027_consultas", str(n))
            self.cerrar(); self.abrir_ficha(A["id"])
            sin = pg.locator('#sheet [data-acc="wa"], #sheet [data-acc="mail"], #sheet [data-acc="gmail"]').count() == 0 and "Ya consultaste" in pg.inner_text("#sheet")
            self.ok_if(sin, "8b al reabrir la ficha ya no esta el boton de consultar", f"{HOST}/ (aviso Ya consultaste)", pg.inner_text("#sheet")[-200:])
            # 11 Copiar mensaje = texto de armarConsulta (sigue disponible aunque ya hayas consultado)
            esperado = pg.evaluate("armarConsulta(S.places.find(p=>p.id==='ig_Aaa111'),S.plan,'').texto")
            pg.locator('#sheet [data-acc="copiar"]').click(); pg.wait_for_timeout(200)
            copiado = pg.evaluate("navigator.clipboard.readText()")
            self.ok_if(copiado == esperado and "Cabana del Lago" in copiado, "11 Copiar mensaje", f"portapapeles ({len(copiado)} caracteres = armarConsulta)", copiado[:60])
            self.cerrar()
            # 9 mailto con subject en otro lugar; mail + Gmail del mismo lugar no suman otra entrada
            self.abrir_ficha(D["id"])
            pg.evaluate("window.__externos=[]")
            pg.locator('#sheet a[data-acc="mail"]').click(); pg.wait_for_timeout(300)
            ext = pg.evaluate("window.__externos") or []  # lo que el clic habria mandado al sistema (cancelado por la guardia)
            href = ext[-1] if ext else ""
            self.ok_if(href.startswith("mailto:posada@sol.com?subject=Consulta%20disponibilidad") and "&body=" in href, "9 Consultar por mail (clic real, mailto capturado y cancelado)", "mailto:posada@sol.com?subject=...", href or "no se capturo ningun mailto")
            u = self.clic_externo(pg.locator('#sheet a[data-acc="gmail"]'))
            self.ok_if(u.startswith("https://mail.google.com/mail/?view=cm&fs=1&to=posada%40sol.com&su="), "9b Abrir en Gmail web", "mail.google.com/mail/?view=cm&fs=1&to=...", u)
            n = self.consultas()
            self.ok_if(len(n) == 2 and [e["lugar"] for e in n] == ["ig_Aaa111", "p_posada"], "9c mail + Gmail del mismo lugar = 1 entrada", "localStorage ruta2027_consultas (2 lugares)", str(n))
            self.cerrar()
            # 8c boton del medio tambien anota (auxclick)
            self.abrir_ficha(E["id"])
            u = pg.get_attribute('#sheet a[data-acc="wa"]', "href") or ""  # el clic del medio no navega en headless: se verifica el enlace y la anotacion
            pg.locator('#sheet a[data-acc="wa"]').click(button="middle"); pg.wait_for_timeout(300)
            n = self.consultas()
            self.ok_if(u.startswith("https://wa.me/5491155550000?text=") and len(n) == 3 and n[-1]["lugar"] == "p_hostal2", "8c clic del medio en WhatsApp anota la consulta", "wa.me/5491155550000?text=... (3 entradas)", f"{u} {n}")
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
            # 14 «Ver reel» en Tips y en «De tus guardados»; clic en una fila de Planear abre la ficha
            pg.click('button[data-tab="tips"]'); pg.wait_for_selector("#view a.rowreel")
            u = self.clic_externo(pg.locator("#view a.rowreel").first)
            self.ok_if(u.startswith("https://www.instagram.com/reel/Tip999/"), "14a Ver reel en Tips", u.replace("https://", "")[:60], u)
            pg.locator("#view button[data-place]").first.click(); pg.wait_for_selector("#sheet h2")
            hay_maps = pg.locator('#sheet a[data-acc="maps"]').count()
            self.ok_if(pg.inner_text("#sheet h2") == T["nombre"] and hay_maps == 0 and pg.locator("#pNombre").count() == 0, "14b fila de Tips abre la ficha, sin Google Maps (tip sin ubicacion)", f"{HOST}/ h2={T['nombre']}", f"maps={hay_maps}")
            self.cerrar()
            pg.click('button[data-tab="planear"]'); pg.wait_for_timeout(400)
            guard = pg.locator("#view .rowbox:has(a.rowreel) a.rowreel")
            if guard.count():
                u = self.clic_externo(guard.first)
                self.ok_if(u.startswith("https://www.instagram.com/"), "14c Ver reel en «De tus guardados» (Planear)", u.replace("https://", "")[:60], u)
            else:
                self.ok_if(False, "14c Ver reel en «De tus guardados» (Planear)", "sin filas con reel", "no hay filas en Planear")
            filas = pg.locator("#view .result button.row[data-place], #view .rc-r[data-place], #view button.row[data-place]")
            if filas.count():
                nombre = filas.first.get_attribute("data-place") + " en " + filas.first.evaluate("e=>e.closest('.result')?'.result':e.closest('.rc-res,.rc-l,.c-rec')?'.c-rec':'otro contenedor'")
                filas.first.click(); pg.wait_for_selector("#sheet h2")
                self.ok_if(pg.locator("#fichaEditar").count() == 1 and pg.locator("#pNombre").count() == 0, "14d fila de resultado de Planear abre la ficha", f"{HOST}/ ficha de {nombre}", "")
                self.cerrar()
            else:
                self.ok_if(False, "14d fila de resultado de Planear abre la ficha", "sin filas", "no hay filas en Planear")
            pg.click('button[data-tab="lugares"]'); pg.wait_for_selector("button.row")
            # 15 Iniciar viaje y Descargar GPX (M4b): clic real; el href y el archivo se verifican, nada se envia
            pg.click('button[data-tab="viajes"]'); pg.wait_for_selector('[data-trip="t_gpx"]')
            pg.click('[data-trip="t_gpx"]'); pg.wait_for_selector("#ivGo")
            href = pg.get_attribute("#ivGo", "href")
            u = urlparse(href); q = parse_qs(u.query)
            self.ok_if(u.scheme == "https" and u.hostname == "www.google.com" and u.path == "/maps/dir/" and q.get("dir_action") == ["navigate"]
                       and q.get("travelmode") == ["driving"] and all(len(x.get("waypoints", [""])[0].split("|")) <= 3 for x in [q]),
                       "15a Iniciar viaje: href de Google Maps (<=3 waypoints)", "www.google.com/maps/dir/", href)
            tramos = [a.get_attribute("href") for a in pg.locator("#sheet a.ivTramo").all()]
            self.ok_if(len(tramos) >= 2 and all(len(parse_qs(urlparse(t).query).get("waypoints", [""])[0].split("|")) <= 3 for t in tramos),
                       "15b varios tramos, cada uno con <=3 waypoints", f"{len(tramos)} tramos", str(tramos)[:200])
            ext = self.clic_externo(pg.locator("#ivGo"))
            self.ok_if(ext.startswith("https://www.google.com/maps/dir/") and ext == href, "15c clic en Iniciar viaje abre el tramo 1 (popup abortado)", ext[:60], ext[:120])
            with pg.expect_download() as d:
                pg.click("#gpxBaja")
            dl = d.value
            txt = open(dl.path(), encoding="utf-8").read()
            import xml.dom.minidom as md
            try:
                doc = md.parseString(txt.encode("utf-8")); bien = doc.documentElement.tagName == "gpx"
                n_wpt = len(doc.getElementsByTagName("wpt")); n_rte = len(doc.getElementsByTagName("rte"))
            except Exception as ex:
                bien, n_wpt, n_rte = False, 0, 0
            self.ok_if(bien and n_wpt == 6 and n_rte == 2 and dl.suggested_filename.endswith(".gpx") and "Salta &amp; Co &lt;1&gt;" in txt,
                       "15d Descargar GPX: archivo .gpx XML valido y escapado", dl.suggested_filename, f"wpt={n_wpt} rte={n_rte}")
            self.ok_if("CoMaps u OsmAnd" in pg.inner_text("#sheet"), "15e ayuda: importalo en CoMaps u OsmAnd", f"{HOST}/ ficha del viaje", "")
            self.cerrar()
            pg.click('button[data-tab="lugares"]'); pg.wait_for_selector("button.row")
            # 15f el GUARDIA sigue cancelando mailto: (enlace de prueba inyectado; nunca se abre el correo)
            r = pg.evaluate("""()=>{const a=document.createElement('a');a.href='mailto:prueba@ejemplo.com';a.textContent='m';document.body.appendChild(a);
              let dp=null;document.addEventListener('click',e=>{dp=e.defaultPrevented},false);a.click();a.remove();return {dp,ext:window.__externos||[]}}""")
            self.ok_if(r["dp"] is True and any(x.startswith("mailto:") for x in r["ext"]), "15f GUARDIA cancela mailto:", "mailto cancelado (no se abre el correo)", str(r))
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
