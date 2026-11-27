#!/usr/bin/env python
"""Capturas REALES de la tarjeta «Para tus fechas» (Fase 5) + chequeos de diseno (Playwright + Chromium).

Sirve index.html por HTTP, siembra datos de muestra y captura la tarjeta en celular 390x844 y compu 1366x768,
claro y oscuro, en los estados: con propuestas, con precio en vivo, «no hay propuestas», sin monto (sugerido),
vacio (sin lugares), sin fechas. Las imagenes quedan en evidencia/fase5-codigo/ (fuera de git).

Chequeos (falla con codigo 1 si alguno no se cumple): sin scroll horizontal, sin pageerror ni errores de consola,
sin texto blanco en oscuro dentro de la tarjeta, tarjeta antes del boton fijo «Ver 3 presupuestos» y sin position fixed/sticky.

Uso:  python tests/e2e/recomendaciones.py
"""
import json, os, re, subprocess, sys, time
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
import recorrido as R  # reutiliza datos de muestra y utilidades (no cambia recorrido.py)

RAIZ = R.RAIZ
OUT = os.path.join(RAIZ, "evidencia", "fase5-codigo")
VPS = {"celular": {"width": 390, "height": 844}, "compu": {"width": 1366, "height": 768}}
FALLAS, ERRS = [], []

# Mas lugares de Cuyo con precio para que la tarjeta tenga 3 destinos
EXTRA = [
    {"kind": "place", "id": "e1", "nombre": "Cabañas del Valle", "localidad": "Uspallata", "provincia": "Mendoza", "region": "Cuyo", "tipo": "alojamiento", "estado": "quiero", "precio": "$95.000 la noche", "createdAt": 1760000000000},
    {"kind": "place", "id": "e2", "nombre": "Puente del Inca", "localidad": "Uspallata", "provincia": "Mendoza", "region": "Cuyo", "tipo": "naturaleza", "estado": "quiero"},
    {"kind": "place", "id": "e3", "nombre": "Posada Tupungato", "localidad": "Tupungato", "provincia": "Mendoza", "region": "Cuyo", "tipo": "alojamiento", "estado": "quiero", "precio": "$120.000 la noche", "createdAt": 1760000000000},
    {"kind": "place", "id": "e4", "nombre": "Bodega de altura", "localidad": "Tupungato", "provincia": "Mendoza", "region": "Cuyo", "tipo": "gastronomia", "estado": "quiero", "precio": "$38.000 por persona"},
    {"kind": "place", "id": "e5", "nombre": "Hotel de montaña", "localidad": "Luján de Cuyo", "provincia": "Mendoza", "region": "Cuyo", "tipo": "alojamiento", "estado": "quiero", "precio": "$140.000 la noche", "createdAt": 1760000000000},
    {"kind": "place", "id": "e6", "nombre": "Cañón del Atuel", "localidad": "San Rafael", "provincia": "Mendoza", "region": "Cuyo", "tipo": "naturaleza", "estado": "quiero"},
]
GEO = dict(R.GEO_MAP)
GEO[R.geoK("Uspallata", "Mendoza", "Cuyo")] = [-32.5944, -69.3478, "Argentina", "loc"]
GEO[R.geoK("Tupungato", "Mendoza", "Cuyo")] = [-33.3667, -69.1456, "Argentina", "loc"]
GEO[R.geoK("San Rafael", "Mendoza", "Cuyo")] = [-34.6177, -68.3301, "Argentina", "loc"]
PLACES = R.PLACES + EXTRA
RESULTADO_WEB = {"resultados": [{"url": "https://turismo.mendoza.gob.ar/alojamiento", "titulo": "Dónde dormir en Uspallata",
                                 "resumen": "Cabañas y hosterías desde $ 88.000 por noche para dos personas."}], "cache": False}


def semilla(tema, plan, places, clave=False):
    js = f"localStorage.setItem('ruta2027_theme','{tema}');"
    js += "localStorage.setItem('ruta2027'," + json.dumps(json.dumps(places + R.TRIPS)) + ");"
    js += "localStorage.setItem('ruta2027_geo'," + json.dumps(json.dumps(GEO)) + ");"
    js += "localStorage.setItem('ruta2027_plan'," + json.dumps(json.dumps(plan)) + ");"
    if clave:
        js += "localStorage.setItem('ruta2027_clave','ABCDEFGHIJKLMNOPQRSTUVWXYZ');"
    return js


def rutas(ctx, port, con_web=False, places=None):
    R.mock_routes(ctx, port)
    if not con_web:
        return
    docs = (places or []) + R.TRIPS + [{"kind": "geo", "id": "geo_cache", "map": GEO}]
    ctx.route(re.compile(rf"http://127\.0\.0\.1:{port}/api/estado"), lambda r: r.fulfill(status=200, content_type="application/json", body='{"ia":false}'))
    ctx.route(re.compile(rf"http://127\.0\.0\.1:{port}/api/datos.*"), lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"docs": docs})))
    ctx.route(re.compile(rf"http://127\.0\.0\.1:{port}/api/web"), lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(RESULTADO_WEB)))


def falla(msg):
    FALLAS.append(msg)
    print("  FALLA:", msg)


JS_SOLAPES = """(raiz) => {
  const R = document.querySelector(raiz) || document.querySelector('#view');
  const W = window.innerWidth;
  const flot = e => { for (let x = e; x && x !== document.documentElement; x = x.parentElement) { const p = getComputedStyle(x).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0' && (!e.checkVisibility || e.checkVisibility()); };
  // rectangulo realmente visible: se recorta contra tiras que se deslizan a proposito (overflow auto/scroll/hidden)
  const rect = e => { let r = e.getBoundingClientRect(), l = r.left, t = r.top, rr = r.right, b = r.bottom;
    for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x);
      if (['auto', 'scroll'].includes(s.overflowX) || ['auto', 'scroll'].includes(s.overflowY)) { const c = x.getBoundingClientRect();
        if (['auto', 'scroll'].includes(s.overflowX)) { l = Math.max(l, c.left); rr = Math.min(rr, c.right); }
        if (['auto', 'scroll'].includes(s.overflowY)) { t = Math.max(t, c.top); b = Math.min(b, c.bottom); } } }
    return {left: l, right: rr, top: t, bottom: b, width: rr - l, height: b - t}; };
  const nom = e => e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : '') + '[' + (e.textContent || '').trim().slice(0, 24) + ']';
  const hojas = [...R.querySelectorAll('*')].filter(e => vis(e) && !flot(e) && (
    ['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'IMG', 'SVG'].includes(e.tagName.toUpperCase()) ||
    [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())));
  const out = {desborda: [], recortado: [], solape: [], fuera: []};
  for (const e of hojas) {
    const r = rect(e);
    if (r.width <= 0 || r.height <= 0) continue;
    if (r.right > W + 1 || r.left < -1) out.desborda.push(nom(e));
    const s = getComputedStyle(e);
    if (e.scrollWidth > e.clientWidth + 1 && ['hidden', 'clip'].includes(s.overflowX) && s.textOverflow !== 'ellipsis' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName)) out.recortado.push(nom(e));
    const card = e.closest('.card, .rc, .rk, .c-rec');
    if (card && card !== e) { const c = card.getBoundingClientRect(); if (r.right > c.right + 1 || r.left < c.left - 1) out.fuera.push(nom(e)); }
  }
  for (let i = 0; i < hojas.length; i++) for (let j = i + 1; j < hojas.length; j++) {
    const a = hojas[i], b = hojas[j];
    if (a.contains(b) || b.contains(a)) continue;
    const p = rect(a), q = rect(b);
    const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (w > 2 && h > 2) out.solape.push(nom(a) + ' x ' + nom(b));
  }
  // lo flotante no debe tapar texto o botones al llegar al final de la pagina
  window.scrollTo(0, document.documentElement.scrollHeight);
  const fl = [...document.querySelectorAll('*')].filter(e => vis(e) && ['fixed', 'sticky'].includes(getComputedStyle(e).position) && e.tagName !== 'HTML');
  out.tapado = [];
  const ult = hojas.filter(e => !fl.some(f => f.contains(e))).map(e => [e, e.getBoundingClientRect()]).sort((x, y) => y[1].bottom - x[1].bottom).slice(0, 6);
  for (const [e, r] of ult) for (const f of fl) { const q = f.getBoundingClientRect();
    const w = Math.min(r.right, q.right) - Math.max(r.left, q.left), h = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
    if (w > 2 && h > 2) out.tapado.push(nom(e) + ' tapado por ' + nom(f)); }
  window.scrollTo(0, 0);
  return out;
}"""


def chequear_solapes(pg, nombre, raiz):
    r = pg.evaluate(JS_SOLAPES, raiz)
    for clave, txt in (("desborda", "se sale de la pantalla"), ("recortado", "texto recortado"), ("fuera", "se sale de su tarjeta"),
                       ("solape", "se tapan entre si"), ("tapado", "queda tapado por lo flotante")):
        if r[clave]:
            falla(f"{nombre}: {txt} ({len(r[clave])}): {r[clave][:3]}")


def chequear(pg, nombre, tema, esperar_tarjeta=True):
    chequear_solapes(pg, nombre + " [pagina]", "#view")
    ancho = pg.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")
    if ancho[0] > ancho[1] + 1:
        falla(f"{nombre}: scroll horizontal ({ancho[0]} > {ancho[1]})")
    if not esperar_tarjeta:
        if pg.locator("#rec").count():
            falla(f"{nombre}: la tarjeta no deberia aparecer")
        return
    if not pg.locator("#rec").count():
        falla(f"{nombre}: falta la tarjeta #rec")
        return
    info = pg.evaluate("""() => {
      const rec = document.querySelector('#rec'), go = document.querySelector('#armar');
      const cs = getComputedStyle(rec);
      const blancos = [...rec.querySelectorAll('*')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
        && getComputedStyle(e).color === 'rgb(255, 255, 255)').map(e => e.tagName + '.' + e.className);
      const pos = [...rec.querySelectorAll('*'), rec].filter(e => ['fixed', 'sticky'].includes(getComputedStyle(e).position)).length;
      const antes = go ? !!(rec.compareDocumentPosition(go) & Node.DOCUMENT_POSITION_FOLLOWING) : true;
      const px = [...rec.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.getBoundingClientRect().right > window.innerWidth + 1).length;
      return {blancos, pos, antes, px};
    }""")
    if tema == "dark" and info["blancos"]:
        falla(f"{nombre}: texto blanco en oscuro: {info['blancos'][:3]}")
    if info["pos"]:
        falla(f"{nombre}: la tarjeta trae position fixed/sticky")
    if not info["antes"]:
        falla(f"{nombre}: la tarjeta tiene que ir antes del boton «Ver 3 presupuestos»")
    if info["px"]:
        falla(f"{nombre}: {info['px']} elementos se salen por la derecha")


def correr():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".png"):
            os.remove(os.path.join(OUT, f))
    port = R.puerto_libre()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    base = f"http://127.0.0.1:{port}/index.html"
    plan = dict(R.PLAN)
    escenarios = [
        ("propuestas", dict(plan), PLACES, False, True),
        ("en-vivo", dict(plan), PLACES, True, True),
        ("no-hay-propuestas", {**plan, "monto": "100000"}, [x for x in PLACES if x.get("precio") and x["tipo"] == "alojamiento" and x["region"] == "Cuyo"], False, True),
        ("sin-monto", {**plan, "monto": ""}, PLACES, False, True),
        ("vacio", dict(plan), [], False, True),
        ("sin-fechas", {**plan, "desde": "", "hasta": ""}, PLACES, False, False),
    ]
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True, args=["--no-sandbox"])
            for nombre, pl, places, web, tarjeta in escenarios:
                for vp_name, vp in VPS.items():
                    for tema in ("light", "dark"):
                        etiqueta = f"{nombre}/{vp_name}/{tema}"
                        ctx = b.new_context(viewport=vp, color_scheme=tema)
                        rutas(ctx, port, web, places)
                        ctx.add_init_script(semilla(tema, pl, places, clave=web))
                        pg = ctx.new_page()
                        pg.on("pageerror", lambda e, n=etiqueta: ERRS.append((n, str(e)[:200])))
                        pg.on("console", lambda m, n=etiqueta: ERRS.append((n, m.text[:200])) if m.type == "error" and "Failed to load resource" not in m.text else None)
                        pg.goto(base)
                        pg.wait_for_selector("#view")
                        pg.wait_for_timeout(1200 if web else 500)
                        if web:
                            pg.wait_for_selector("#rec", timeout=5000)
                            pg.wait_for_timeout(800)
                        chequear(pg, etiqueta, tema, tarjeta)
                        if tarjeta and pg.locator("#rec").count():
                            pg.locator("#rec").scroll_into_view_if_needed()
                            pg.locator("#rec").screenshot(path=os.path.join(OUT, f"{nombre}-{vp_name}-{tema}-tarjeta.png"))
                        pg.screenshot(path=os.path.join(OUT, f"{nombre}-{vp_name}-{tema}-pagina.png"), full_page=True)
                        ctx.close()
            b.close()
    finally:
        srv.terminate()
    print(f"\nCapturas en {os.path.relpath(OUT, RAIZ)} ({len(os.listdir(OUT))} archivos)")
    if ERRS:
        print("Errores de consola/pagina:")
        for n, m in ERRS:
            print(f"  [{n}] {m}")
    if FALLAS or ERRS:
        print(f"\n{len(FALLAS)} fallas de diseno, {len(ERRS)} errores de consola")
        return 1
    print("Sin fallas de diseno y sin errores de consola.")
    return 0


if __name__ == "__main__":
    sys.exit(correr())
