#!/usr/bin/env python
"""Auditoria de TERCERO: axe-core (Deque, MPL-2.0) sobre las 5 pestanas, celular y compu, claro y oscuro.

axe-core NO esta en el repo ni en la app: vive en ~/.claude/herramientas/axe (npm install axe-core@4.14.1 --ignore-scripts).
Sale con 1 si hay violaciones 'serious' o 'critical'; las 'moderate' y 'minor' se listan como avisos.

Uso:  python tests/e2e/axe.py
"""
import json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
import recorrido as R
import recomendaciones as X

AXE = os.path.join(os.path.expanduser("~"), ".claude", "herramientas", "axe", "node_modules", "axe-core", "axe.min.js")
TABS = ["planear", "lugares", "viajes", "tips", "cuentas"]
VPS = {"celular": {"width": 390, "height": 844}, "compu": {"width": 1366, "height": 768}}
JS = "() => axe.run(document, {resultTypes: ['violations']}).then(r => r.violations.map(v => ({id: v.id, impact: v.impact, ayuda: v.help, n: v.nodes.length, ej: v.nodes.slice(0, 2).map(x => x.target.join(' ') + ' :: ' + (x.failureSummary || '').split('\\n').slice(1, 2).join(' '))})))"


def correr():
    if not os.path.exists(AXE):
        print("Falta axe-core. Instalalo con: npm install axe-core@4.14.1 --ignore-scripts  (en ~/.claude/herramientas/axe)")
        return 2
    port = R.puerto_libre()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=R.RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    base = f"http://127.0.0.1:{port}/index.html"
    todas = {}
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True, args=["--no-sandbox"])
            for vp_name, vp in VPS.items():
                for tema in ("light", "dark"):
                    ctx = b.new_context(viewport=vp, color_scheme=tema)
                    X.rutas(ctx, port, False, X.PLACES)
                    ctx.add_init_script(X.semilla(tema, dict(R.PLAN), X.PLACES))
                    pg = ctx.new_page()
                    pg.goto(base)
                    pg.wait_for_selector("#view")
                    pg.add_script_tag(path=AXE)
                    for i, tab in enumerate(TABS):
                        pg.locator("nav.tabs button").nth(i).click()
                        pg.wait_for_timeout(500)
                        for v in pg.evaluate(JS):
                            k = (v["id"], v["impact"], v["ayuda"])
                            e = todas.setdefault(k, {"donde": set(), "n": 0, "ej": v["ej"]})
                            e["donde"].add(f"{tab}/{vp_name}/{tema}")
                            e["n"] = max(e["n"], v["n"])
                    ctx.close()
            b.close()
    finally:
        srv.terminate()
    graves = 0
    for (id_, impacto, ayuda), e in sorted(todas.items(), key=lambda kv: ["critical", "serious", "moderate", "minor"].index(kv[0][1] or "minor")):
        marca = "FALLA" if impacto in ("serious", "critical") else "aviso"
        graves += marca == "FALLA"
        print(f"{marca} [{impacto}] {id_}: {ayuda} ({e['n']} elementos; en {sorted(e['donde'])})")
        for x in e["ej"]:
            print("     ", x[:230])
    print(f"\n{graves} violaciones graves, {len(todas) - graves} avisos")
    return 1 if graves else 0


if __name__ == "__main__":
    sys.exit(correr())
