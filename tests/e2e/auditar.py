#!/usr/bin/env python
"""Auditoria propia de Ruta 2027 (sin dependencias de terceros): recorre TODAS las pestanas, en celular y compu, claro y oscuro.

Por cada pantalla revisa: errores de consola/pagina, pedidos fallidos, desbordes/recortes/solapes/tapados por lo flotante,
texto blanco en oscuro, botones y campos sin nombre, enlaces target=_blank sin rel, hrefs peligrosos, objetivos tactiles chicos.
Ademas revisa el codigo: claves pegadas en index.html y src externos. Sale con 1 si hay FALLAS (los AVISOS no cortan).

Uso:  python tests/e2e/auditar.py
"""
import os, re, subprocess, sys, time
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
import recorrido as R
import recomendaciones as X  # reutiliza datos de muestra y el chequeo de solapes

TABS = ["planear", "lugares", "viajes", "tips", "cuentas"]
VPS = {"celular": {"width": 390, "height": 844}, "compu": {"width": 1366, "height": 768}}
FALLAS, AVISOS, ERRS = [], [], []

JS_AUDIT = """() => {
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && (!e.checkVisibility || e.checkVisibility()); };
  const nom = e => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/)[0] : '') + '[' + (e.textContent || e.value || '').trim().slice(0, 20) + ']';
  const nombre = e => (e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || e.value || '').trim() || (e.labels && e.labels[0] && e.labels[0].textContent.trim()) || e.getAttribute('placeholder') || '';
  const o = {sinNombre: [], blank: [], href: [], chico: [], blancoOscuro: [], imgSinAlt: []};
  for (const e of document.querySelectorAll('button, a, input:not([type=hidden]), select, textarea')) {
    if (!vis(e)) continue;
    if (!nombre(e) && !e.querySelector('img[alt]:not([alt=""])')) o.sinNombre.push(nom(e) + ' <' + e.tagName.toLowerCase() + '>');
    if (e.tagName === 'A') {
      const h = (e.getAttribute('href') || '').trim().toLowerCase();
      if (/^(javascript|data|vbscript):/.test(h)) o.href.push(nom(e) + ' -> ' + h.slice(0, 30));
      if (e.target === '_blank' && !/noopener/.test(e.rel)) o.blank.push(nom(e));
    }
    const r = e.getBoundingClientRect();
    if ((r.width < 24 || r.height < 24) && !['INPUT'].includes(e.tagName)) o.chico.push(nom(e) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  for (const e of document.querySelectorAll('img')) if (vis(e) && !e.hasAttribute('alt')) o.imgSinAlt.push(e.src.slice(-30));
  if (document.documentElement.dataset.theme === 'dark' || matchMedia('(prefers-color-scheme: dark)').matches) {
    for (const e of document.querySelectorAll('#view *')) {
      if (!vis(e) || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      if (getComputedStyle(e).color === 'rgb(255, 255, 255)') o.blancoOscuro.push(nom(e));
    }
  }
  return o;
}"""


def falla(m):
    FALLAS.append(m)
    print("  FALLA:", m)


def aviso(m):
    AVISOS.append(m)
    print("  aviso:", m)


def estatico():
    html = open(os.path.join(R.RAIZ, "index.html"), encoding="utf-8").read()
    print("== Codigo de index.html ==")
    for nombre, rx in (("clave de Google/Firebase", r"AIza[0-9A-Za-z_\-]{30,}"), ("clave tipo sk-", r"\bsk-[A-Za-z0-9]{20,}"),
                       ("clave de GitHub", r"gh[pousr]_[A-Za-z0-9]{30,}"), ("token Bearer fijo", r"Bearer\s+[A-Za-z0-9._\-]{20,}")):
        if re.search(rx, html):
            falla(f"index.html tiene una {nombre} pegada")
    for m in re.finditer(r"<script[^>]+src=[\"']?(https?:)?//", html):
        falla("index.html carga un <script src> externo (rompe 'sin dependencias')")
    sin_esc = len(re.findall(r"\.innerHTML\s*=", html))
    print(f"  asignaciones a innerHTML: {sin_esc} (cada una debe pasar por esc(); lo prueban tests/js/esc-vistas.test.js)")


def pantalla(pg, nombre, tema):
    ancho = pg.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")
    if ancho[0] > ancho[1] + 1:
        falla(f"{nombre}: scroll horizontal ({ancho[0]} > {ancho[1]})")
    r = pg.evaluate(X.JS_SOLAPES, "#view")
    for clave, txt in (("desborda", "se sale de la pantalla"), ("recortado", "texto recortado"), ("fuera", "se sale de su tarjeta"),
                       ("solape", "se tapan entre si"), ("tapado", "queda tapado por lo flotante")):
        if r[clave]:
            falla(f"{nombre}: {txt} ({len(r[clave])}): {r[clave][:3]}")
    a = pg.evaluate(JS_AUDIT)
    for clave, txt, grave in (("sinNombre", "sin nombre accesible", True), ("href", "enlace peligroso", True), ("blank", "target=_blank sin noopener", True),
                              ("blancoOscuro", "texto blanco en oscuro", tema == "dark"), ("imgSinAlt", "imagen sin alt", False),
                              ("chico", "objetivo tactil menor a 24 px", False)):
        if a[clave]:
            (falla if grave else aviso)(f"{nombre}: {txt} ({len(a[clave])}): {a[clave][:3]}")


def correr():
    estatico()
    port = R.puerto_libre()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=R.RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    base = f"http://127.0.0.1:{port}/index.html"
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True, args=["--no-sandbox"])
            print("== Pantallas ==")
            for vp_name, vp in VPS.items():
                for tema in ("light", "dark"):
                    ctx = b.new_context(viewport=vp, color_scheme=tema)
                    X.rutas(ctx, port, False, X.PLACES)
                    ctx.add_init_script(X.semilla(tema, dict(R.PLAN), X.PLACES))
                    pg = ctx.new_page()
                    etiqueta0 = f"{vp_name}/{tema}"
                    pg.on("pageerror", lambda e, n=etiqueta0: ERRS.append((n, str(e)[:200])))
                    pg.on("console", lambda m, n=etiqueta0: ERRS.append((n, m.text[:200])) if m.type == "error" and "Failed to load resource" not in m.text else None)
                    pg.goto(base)
                    pg.wait_for_selector("#view")
                    pg.wait_for_timeout(600)
                    for i, tab in enumerate(TABS):
                        pg.locator("nav.tabs button").nth(i).click()
                        pg.wait_for_timeout(500)
                        pantalla(pg, f"{tab}/{vp_name}/{tema}", tema)
                    ctx.close()
            b.close()
    finally:
        srv.terminate()
    for n, m in ERRS:
        falla(f"[{n}] error de consola/pagina: {m}")
    print(f"\n{len(FALLAS)} fallas, {len(AVISOS)} avisos")
    return 1 if FALLAS else 0


if __name__ == "__main__":
    sys.exit(correr())
