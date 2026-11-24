#!/usr/bin/env python
"""Recorrido visual de Ruta 2027 (Playwright + Chromium).

Sirve index.html por HTTP, siembra datos de muestra en localStorage y captura
cada pantalla de la app (5 pestanas x celular/compu x claro/oscuro + estados
vacios + hojas de agregar/editar/viaje). No toca index.html. Genera una galeria
HTML autosuficiente en evidencia/recorrido-24-11.html.

Uso:  python tests/e2e/recorrido.py
"""
import json, os, re, socket, subprocess, sys, time, unicodedata
from playwright.sync_api import sync_playwright

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(RAIZ, "evidencia", "recorrido-24-11")
GAL = os.path.join(RAIZ, "evidencia", "recorrido-24-11.html")
VPS = {"celular": {"width": 390, "height": 844}, "compu": {"width": 1440, "height": 900}}
TABS = [("planear", "Planear"), ("lugares", "Lugares"), ("viajes", "Viajes"), ("tips", "Tips"), ("cuentas", "Cuentas")]

ERRS = []  # (pagina, mensaje)


def norm(s):
    s = str(s or "").lower().strip()
    s = "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")
    return s


def geoK(loc, prov, reg):
    return norm("|".join([loc, prov, reg]))


def puerto_libre():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


# ---------------------------------------------------------------- datos de muestra
PLACES = [
    {"kind": "place", "id": "p1", "nombre": "Cabaña frente al lago", "localidad": "San Martín de los Andes", "provincia": "Neuquén",
     "region": "Patagonia", "tipo": "alojamiento", "estado": "quiero", "precio": "$150.000 la noche",
     "cuenta": "viajeros.patagonia", "nota": "Vista al lago Lácar, para 4.", "link": "https://www.instagram.com/reel/abc123/"},
    {"kind": "place", "id": "p2", "nombre": "Bodega y almuerzo de montaña", "localidad": "Luján de Cuyo", "provincia": "Mendoza",
     "region": "Cuyo", "tipo": "gastronomia", "estado": "reservado", "precio": "$45.000 por persona",
     "cuenta": "wine.traveler", "nota": "Menú de 7 pasos maridado."},
    {"kind": "place", "id": "p3", "nombre": "Mirador del Aconcagua", "localidad": "Las Heras", "provincia": "Mendoza",
     "region": "Cuyo", "tipo": "naturaleza", "estado": "quiero"},
    {"kind": "place", "id": "p4", "nombre": "Termas de Cacheuta", "localidad": "Luján de Cuyo", "provincia": "Mendoza",
     "region": "Cuyo", "tipo": "experiencia", "estado": "visitado", "precio": "$20.000 por persona", "nota": "Piletas termales con vista a la cordillera."},
    {"kind": "place", "id": "p5", "nombre": "Glaciar Perito Moreno", "localidad": "El Calafate", "provincia": "Santa Cruz",
     "region": "Patagonia", "tipo": "naturaleza", "estado": "quiero", "precio": "$35.000 la entrada"},
    {"kind": "place", "id": "p6", "nombre": "Ruta de los Siete Lagos", "localidad": "Villa La Angostura", "provincia": "Neuquén",
     "region": "Patagonia", "tipo": "experiencia", "estado": "reservado", "confirmar": True, "nota": "Parar en los miradores."},
    {"kind": "place", "id": "p7", "nombre": "Hotel boutique del centro", "localidad": "La Rioja", "provincia": "La Rioja",
     "region": "Noroeste", "tipo": "alojamiento", "estado": "quiero", "confirmar": True, "precio": "$90.000 la noche", "cuenta": "hoteles.arg"},
    {"kind": "place", "id": "p8", "nombre": "Millas Smiles sin costo", "localidad": "", "provincia": "",
     "region": "Buenos Aires", "tipo": "tip", "estado": "quiero", "cuenta": "vuelos.baratos",
     "nota": "Transferencia de millas entre cuentas de la misma familia, sin pagar el fee."},
    {"kind": "place", "id": "p9", "nombre": "Vuelos a Bariloche en oferta", "localidad": "", "provincia": "",
     "region": "Patagonia", "tipo": "tip", "estado": "quiero", "cuenta": "vuelos.baratos",
     "nota": "Alertas de precio para abril."},
]

TRIPS = [
    {"kind": "trip", "id": "t1", "nombre": "Semana Santa en la Patagonia", "desde": "2027-03-24", "hasta": "2027-03-28",
     "region": "Patagonia", "presupuesto": "ARS 800.000", "salida": "Mendoza, en auto", "nivel": "Equilibrado",
     "total": "ARS 752.000", "lugares": ["p1", "p5", "p6"],
     "checklist": [{"t": "Reservar cabaña", "ok": True}, {"t": "Comprar cubiertas", "ok": False}]},
    {"kind": "trip", "id": "t2", "nombre": "Bodegas en Cuyo", "desde": "2027-04-02", "hasta": "2027-04-04",
     "region": "Cuyo", "presupuesto": "USD 900", "salida": "Mendoza, en auto", "nivel": "Económico",
     "lugares": ["p2", "p4"]},
]

PLAN = {"salida": "Mendoza, Mendoza", "desde": "2027-03-24", "hasta": "2027-03-28", "monto": "800000",
        "moneda": "ARS", "modo": "max", "personas": 2, "transporte": "auto", "horas": 7, "nivel": 1,
        "paises": ["Argentina"], "zonas": [], "excl": []}

GEO_MAP = {
    geoK("San Martín de los Andes", "Neuquén", "Patagonia"): [-40.1573, -71.3532, "Argentina", "loc"],
    geoK("Luján de Cuyo", "Mendoza", "Cuyo"): [-33.0355, -68.8796, "Argentina", "loc"],
    geoK("Las Heras", "Mendoza", "Cuyo"): [-32.8526, -68.8284, "Argentina", "loc"],
    geoK("El Calafate", "Santa Cruz", "Patagonia"): [-50.3378, -72.2644, "Argentina", "loc"],
    geoK("Villa La Angostura", "Neuquén", "Patagonia"): [-40.7614, -71.6453, "Argentina", "loc"],
    geoK("La Rioja", "La Rioja", "Noroeste"): [-29.4132, -66.8558, "Argentina", "loc"],
}
GEO_MAP["o|" + norm("Mendoza, Mendoza")] = [-32.8895, -68.8458, "Argentina", "loc"]


def seed_script(tema, seed=True):
    """add_init_script: siembra localStorage antes de que cargue la app."""
    js = ""
    if tema:
        js += f"localStorage.setItem('ruta2027_theme','{tema}');"
    if seed:
        docs = PLACES + TRIPS
        js += "localStorage.setItem('ruta2027'," + json.dumps(json.dumps(docs)) + ");"
        js += "localStorage.setItem('ruta2027_geo'," + json.dumps(json.dumps(GEO_MAP)) + ");"
        js += "localStorage.setItem('ruta2027_plan'," + json.dumps(json.dumps(PLAN)) + ");"
    return js


def mock_routes(ctx, port):
    ctx.route("https://router.project-osrm.org/**", lambda r: r.fulfill(status=200, content_type="application/json", body='{"code":"Ok","routes":[],"waypoints":[]}'))
    ctx.route("https://nominatim.openstreetmap.org/**", lambda r: r.fulfill(status=200, content_type="application/json", body='{"name":"Lugar","address":{"town":"Lugar","state":"Provincia"}}'))
    ctx.route("https://maps.google.com/**", lambda r: r.fulfill(status=200, body="<body></body>", headers={"content-type": "text/html"}))
    ctx.route(re.compile(rf"http://127\.0\.0\.1:{port}/api/.*"), lambda r: r.fulfill(status=200, content_type="application/json", body='{"ia":false}'))
    ctx.route(re.compile(r"https://fonts\.(googleapis|gstatic)\.com/.*"), lambda r: r.fulfill(status=200, body="", headers={"content-type": "text/css"}))


def shot(pg, path):
    pg.screenshot(path=path, full_page=True)


def run():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".png"):
            os.remove(os.path.join(OUT, f))
    port = puerto_libre()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                           cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    manifest = []  # (archivo, titulo, grupo)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True, args=["--no-sandbox"])
            base = f"http://127.0.0.1:{port}/index.html"

            # --- estados vacios (celular claro, sin datos)
            ctx = b.new_context(viewport=VPS["celular"])
            mock_routes(ctx, port)
            ctx.add_init_script(seed_script("light", seed=False))
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: ERRS.append(("vacio", str(e)[:160])))
            pg.goto(base); pg.wait_for_selector("#view"); pg.wait_for_timeout(400)
            for tab, tit in TABS[1:]:
                pg.click(f'button[data-tab="{tab}"]'); pg.wait_for_timeout(250)
                f = f"vacio-{tab}.png"; shot(pg, os.path.join(OUT, f))
                manifest.append((f, f"Vacío · {tit}", "Estados vacíos"))
            ctx.close()

            # --- pestanas con datos (celular + compu, claro + oscuro)
            for vp_name, vp in VPS.items():
                for tema in ("light", "dark"):
                    ctx = b.new_context(viewport=vp, color_scheme=tema)
                    mock_routes(ctx, port)
                    ctx.add_init_script(seed_script(tema, seed=True))
                    pg = ctx.new_page()
                    pg.on("pageerror", lambda e, n=f"{vp_name}/{tema}": ERRS.append((n, str(e)[:160])))
                    pg.goto(base); pg.wait_for_selector("#view"); pg.wait_for_timeout(400)
                    for tab, tit in TABS:
                        pg.click(f'button[data-tab="{tab}"]'); pg.wait_for_timeout(300)
                        f = f"{vp_name}-{tema}-{tab}.png"; shot(pg, os.path.join(OUT, f))
                        manifest.append((f, f"{tit} · {vp_name} · {tema}", "Pantallas"))
                    ctx.close()

            # --- hojas (compu claro, con datos)
            ctx = b.new_context(viewport=VPS["compu"], color_scheme="light")
            mock_routes(ctx, port)
            ctx.add_init_script(seed_script("light", seed=True))
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: ERRS.append(("hojas", str(e)[:160])))
            pg.goto(base); pg.wait_for_selector("#view"); pg.wait_for_timeout(400)
            pg.click('button[data-tab="lugares"]'); pg.wait_for_timeout(300)
            pg.click("#fab"); pg.wait_for_timeout(400)
            shot(pg, os.path.join(OUT, "hoja-agregar.png")); manifest.append(("hoja-agregar.png", "Agregar lugar (hoja)", "Hojas"))
            pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
            pg.click('button[data-place="p1"]'); pg.wait_for_timeout(400)
            shot(pg, os.path.join(OUT, "hoja-editar.png")); manifest.append(("hoja-editar.png", "Editar lugar (hoja)", "Hojas"))
            pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
            pg.click('button[data-tab="viajes"]'); pg.wait_for_timeout(300)
            pg.click('button[data-trip="t1"]'); pg.wait_for_timeout(400)
            shot(pg, os.path.join(OUT, "hoja-viaje.png")); manifest.append(("hoja-viaje.png", "Detalle de viaje (hoja)", "Hojas"))
            ctx.close()

            b.close()
    finally:
        srv.terminate()

    generar_galeria(manifest)
    print(f"\nCapturadas {len(manifest)} pantallas en {os.path.relpath(OUT, RAIZ)}")
    if ERRS:
        print("Errores de consola/página:")
        for n, m in ERRS:
            print(f"  [{n}] {m}")
    else:
        print("Sin errores de consola ni pageerror.")
    print(f"Galería: {os.path.relpath(GAL, RAIZ)}")


def generar_galeria(manifest):
    grupos = {}
    for f, tit, g in manifest:
        grupos.setdefault(g, []).append((f, tit))
    cards = []
    for g, items in grupos.items():
        cards.append(f"<h2>{g}</h2><div class='grid'>" + "".join(
            f"<figure><img src='recorrido-24-11/{f}' alt='{tit}' loading='lazy'><figcaption>{tit}</figcaption></figure>"
            for f, tit in items) + "</div>")
    html = f"""<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Recorrido visual · Ruta 2027</title><style>
:root{{--bg:#0f141c;--card:#171e2b;--ink:#e7ecf4;--muted:#9aa6b8;--line:#263041;--acento:#6cb0ff}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;line-height:1.5;padding:24px 16px 64px}}
.wrap{{max-width:1200px;margin:0 auto}}h1{{font-size:1.5rem;margin:0 0 4px}}.sub{{color:var(--muted);margin:0 0 24px}}
h2{{font-size:1.05rem;margin:28px 0 12px;color:var(--acento)}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;align-items:start}}
figure{{margin:0;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}}
img{{width:100%;height:auto;display:block;background:#fff}}figcaption{{padding:8px 10px;font-size:.78rem;color:var(--muted)}}
footer{{text-align:center;color:var(--muted);font-size:.78rem;margin-top:32px}}</style></head>
<body><div class="wrap"><h1>Recorrido visual de Ruta 2027</h1>
<p class="sub">Capturado con Playwright (sin dependencias de terceros) · {len(manifest)} pantallas · celular 390×844 y compu 1440×900 · claro y oscuro.</p>
{''.join(cards)}<footer>Generado el {time.strftime('%d/%m/%Y %H:%M')} por tests/e2e/recorrido.py</footer></div></body></html>"""
    with open(GAL, "w", encoding="utf-8") as fh:
        fh.write(html)


if __name__ == "__main__":
    run()
