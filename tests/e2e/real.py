#!/usr/bin/env python3
"""Prueba real (clic) con un catalogo del TAMAÑO y la FORMA de los guardados reales del dueño. Playwright de Python.

Los datos NO son los reales: son 481 lugares inventados con la forma medida por SELECT de solo lectura en D1 (3/12/2026):
ids `ig_` de 14 caracteres, estado `quiero`, link de reel de Instagram en todos, sin contacto ni coordenadas, 34 % sin provincia,
~3 % de Brasil, 20 % con `confirmar`, colecciones «Para viajar / Restobar / Escapadas / Comidas», tipos gastronomia, alojamiento,
tip, naturaleza y experiencia. Asi nada personal sale de D1 ni entra al repo. Lo que se prueba es la ESCALA y la forma, no los nombres.

Casos (cada uno imprime `OK <caso> [390|1366]` o `FALLA ...`; codigo 1 si falla algo o hay errores de consola):
  ficha    fila de la pestaña Lugares -> ficha (primera, del medio, ultima), «Ver reel» de la fila y buscador sobre los 481
  result   fila dentro de la tarjeta `.result` de Planear -> ficha
  rcr      fila `.rc-r` («Ya reservado en estas fechas» de Para tus fechas) -> ficha
  ask      «Preguntale a tus guardados»: la IA (falsa, con demora) contesta y cada fila de la respuesta abre su ficha
Reusa de acciones.py el GUARDIA (el correo de Windows NUNCA se abre) y de reporte.py `Caso` e `IAFalsa`.
Uso:  python tests/e2e/real.py [--solo 390|1366] [--caso ficha|result|rcr|ask]
"""
import argparse, os, random, subprocess, sys, time
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from acciones import HOST, VPS, RAIZ, puerto_libre  # noqa: E402
from reporte import Caso, IAFalsa, opr  # noqa: E402

N = 481
COLECCIONES = ["Para viajar"] * 450 + ["Restobar"] * 318 + ["Escapadas"] * 172 + ["Comidas"] * 14 + ["Escapadas, Para viajar"] * 2 + ["Escapadas, Restobar"] * 2
TIPOS = ["gastronomia"] * 358 + ["alojamiento"] * 206 + ["tip"] * 144 + ["naturaleza"] * 130 + ["experiencia"] * 124
PROVS = ["Mendoza"] * 372 + [""] * 326 + ["Neuquén"] * 50 + ["Córdoba"] * 46 + ["San Luis"] * 24 + ["Río Negro"] * 18 + ["Río de Janeiro"] * 12 + ["Los Lagos"] * 12
REGIONES = ["Cuyo"] * 402 + ["A confirmar"] * 156 + ["Otro país"] * 134 + ["Patagonia"] * 88 + ["Chile"] * 50 + ["Centro"] * 46
A1 = ["Bodega", "Parrilla", "Cabaña", "Mirador", "Café", "Hostal", "Termas", "Cerro", "Laguna", "Restó", "Posada", "Dique"]
A2 = ["del Valle", "La Esquina", "Los Andes", "El Sauce", "del Lago", "San Pedro", "Las Rocas", "Alto Verde", "del Sol", "Tres Cruces"]
LOCS = ["Uspallata", "Potrerillos", "Maipú", "Luján de Cuyo", "Villa La Angostura", "Merlo", "Tupungato", "Cafayate", "San Rafael", "Chacras de Coria"]
ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"


def lugares_reales(n=N, semilla=2027):
    """n lugares con la forma real. Determinista. El 1.º es de tipo lugar (no tip) y el del medio tambien: se usan en los casos."""
    r = random.Random(semilla); out = []
    for i in range(n):
        tipo = r.choice(TIPOS); prov = r.choice(PROVS); cod = "".join(r.choice(ABC) for _ in range(11))
        if i in (0, n // 2, n - 1): tipo = "alojamiento" if i % 2 == 0 else "gastronomia"
        p = {"kind": "place", "id": "ig_" + cod, "nombre": f"{r.choice(A1)} {r.choice(A2)} {i}", "estado": "quiero", "tipo": tipo,
             "link": f"https://www.instagram.com/reel/{cod}/", "cuenta": "guardados.%d" % (i % 40), "coleccion": r.choice(COLECCIONES),
             "region": r.choice(REGIONES), "provincia": prov, "localidad": r.choice(LOCS) if prov else "", "nota": "Nota del guardado %d" % i,
             "precio": "", "fuente": "Instagram", "confirmar": 1 if r.random() < 0.2 else 0, "createdAt": 1000 + i}
        if prov == "Río de Janeiro": p["pais"] = "Brasil"
        out.append(p)
    return out


def lugar_de(docs, i):
    return [d for d in docs if d.get("tipo") != "tip"][i]


def abrir_ficha_clic(c, loc, esperado):
    """Clic real en una fila; la ficha tiene que abrir con ESE nombre. Devuelve True si salio bien."""
    loc.scroll_into_view_if_needed(); loc.click()
    try: c.pg.wait_for_selector("#sheet h2", timeout=4000)
    except Exception: return c.ok(False, f"ficha abre «{esperado[:30]}»", "el clic no abrio la ficha")
    h2 = c.pg.inner_text("#sheet h2"); c.ok(h2 == esperado, f"ficha abre «{esperado[:30]}»", f"h2={h2!r}")
    cerrar = c.pg.locator("#fichaCerrar")
    if cerrar.count(): cerrar.click()
    else: c.pg.keyboard.press("Escape")
    c.pg.wait_for_timeout(150)
    c.ok(not c.pg.evaluate("document.getElementById('dlg').open"), f"ficha cierra «{esperado[:30]}»")


def sin_externos(c, nombre):
    ext = c.pg.evaluate("window.__externos||[]")
    c.ok(not ext, f"{nombre}: ningun enlace no-http salio (el correo de Windows no se abre)", str(ext[:2]))


def caso_ficha(b, port, vp):
    docs = lugares_reales(); c = Caso(b, port, vp, docs=docs)
    c.abrir("lugares"); c.pg.wait_for_selector("button.row")
    filas = c.pg.locator("button.row[data-place]").count()
    c.ok(filas >= 50 and filas <= N, f"ficha: la lista muestra filas de los {N} guardados", f"filas={filas}")
    for i in (0, 1, filas // 2, filas - 1):
        f = c.pg.locator("button.row[data-place]").nth(i)
        idp = f.get_attribute("data-place"); p = next(d for d in docs if d["id"] == idp)
        abrir_ficha_clic(c, f, p["nombre"])
    reel = c.pg.locator("a.rowreel").first
    href = reel.get_attribute("href") or ""
    c.ok(href.startswith("https://www.instagram.com/reel/"), "ficha: «Ver reel» de la fila apunta al reel de Instagram", href[:60])
    c.pg.fill("#q", docs[0]["nombre"]); c.pg.wait_for_timeout(250)
    c.ok(c.pg.locator("button.row[data-place]").count() >= 1, "ficha: el buscador encuentra un lugar entre los 481")
    c.ok(c.pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"), "ficha: sin scroll horizontal con 481 lugares")
    sin_externos(c, "ficha")
    c.ok(not c.errores, "ficha sin errores de consola", str(c.errores)); c.ctx.close(); return c


def caso_result(b, port, vp):
    docs = lugares_reales(); ids = [lugar_de(docs, k)["id"] for k in (0, 5, 40)]
    op = {**opr(0), "lugares": ids}
    c = Caso(b, port, vp, docs=docs, plan={"ops": [op, None, None], "nivel": 0})
    c.abrir("planear")
    filas = c.pg.locator(".result [data-place]")
    c.ok(filas.count() == 3, "result: la tarjeta lista los 3 lugares de la opcion", f"filas={filas.count()}")
    for k in range(min(3, filas.count())):
        f = c.pg.locator(".result [data-place]").nth(k); idp = f.get_attribute("data-place")
        abrir_ficha_clic(c, f, next(d for d in docs if d["id"] == idp)["nombre"])
    sin_externos(c, "result")
    c.ok(not c.errores, "result sin errores de consola", str(c.errores)); c.ctx.close(); return c


def caso_rcr(b, port, vp):
    docs = lugares_reales()
    res = [lugar_de(docs, k) for k in (2, 3)]
    for p in res: p["estado"] = "reservado"
    c = Caso(b, port, vp, docs=docs, plan={"ops": [opr(0), None, None]})
    c.abrir("planear"); c.pg.wait_for_timeout(500)
    filas = c.pg.locator(".rc-r")
    c.ok(filas.count() == 2, "rcr: «Ya reservado en estas fechas» lista los 2 reservados", f"filas={filas.count()}")
    for k in range(min(2, filas.count())):
        f = c.pg.locator(".rc-r").nth(k); idp = f.get_attribute("data-place")
        abrir_ficha_clic(c, f, next(d for d in docs if d["id"] == idp)["nombre"])
    sin_externos(c, "rcr")
    c.ok(not c.errores, "rcr sin errores de consola", str(c.errores)); c.ctx.close(); return c


def caso_ask(b, port, vp):
    docs = lugares_reales(); elegidos = [lugar_de(docs, k) for k in (1, 7, 90)]
    def guion(nivel, k):
        return 200, {"result": {"respuesta": "Encontré 3 lugares.", "ids": [p["id"] for p in elegidos] + ["id_que_no_existe"]}}
    ia = IAFalsa(guion, 1.0)
    c = Caso(b, port, vp, docs=docs); c.ia_url = ia.url
    c.abrir("lugares"); c.pg.wait_for_selector("#askq")
    c.pg.fill("#askq", "lugares para el finde"); c.pg.click("#askgo")
    c.pg.wait_for_selector(".ask .answer", timeout=15000)
    filas = c.pg.locator(".ask button.row[data-place]")
    c.ok(filas.count() == 3, "ask: la respuesta muestra solo los 3 ids que existen (el inventado se descarta)", f"filas={filas.count()}")
    c.ok(len(ia.llamadas) == 1, "ask: una sola llamada a la IA", str(ia.llamadas))
    for k in range(min(3, filas.count())):
        f = c.pg.locator(".ask button.row[data-place]").nth(k); idp = f.get_attribute("data-place")
        abrir_ficha_clic(c, f, next(d for d in docs if d["id"] == idp)["nombre"])
        if not c.pg.locator(".ask .answer").count(): c.ok(False, "ask: la respuesta sigue despues de cerrar la ficha")
    c.pg.click("#askclear"); c.pg.wait_for_timeout(200)
    c.ok(c.pg.locator(".ask .answer").count() == 0, "ask: «Cerrar respuesta» la limpia")
    sin_externos(c, "ask")
    c.ok(not c.errores, "ask sin errores de consola", str(c.errores)); ia.cerrar(); c.ctx.close(); return c


CASOS = {"ficha": caso_ficha, "result": caso_result, "rcr": caso_rcr, "ask": caso_ask}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--solo", choices=list(VPS)); ap.add_argument("--caso", choices=list(CASOS)); a = ap.parse_args()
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
