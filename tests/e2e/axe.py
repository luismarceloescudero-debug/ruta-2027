#!/usr/bin/env python
"""Auditoria de TERCERO: axe-core (Deque, MPL-2.0) sobre las 5 pestanas, celular y compu, claro y oscuro.

axe-core NO esta en la app ni en package.json. Se busca, en este orden: la variable AXE (asi lo pasa
la CI, que lo instala aparte con `npm install --prefix "$RUNNER_TEMP/axe" axe-core@4.14.1`), el
node_modules del repo (si alguna vez se instala ahi a mano) y ~/.claude/herramientas/axe.
Sale con 1 si hay violaciones 'serious' o 'critical'; las 'moderate' y 'minor' se listan como avisos.

Uso:  python tests/e2e/axe.py [--json informe.json]
"""
import argparse, json, os, subprocess, sys, time
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
import recorrido as R
import recomendaciones as X

CANDIDATOS = [
    os.environ.get("AXE") or "",
    os.path.join(R.RAIZ, "node_modules", "axe-core", "axe.min.js"),  # si se instalo a mano en el repo
    os.path.join(os.path.expanduser("~"), ".claude", "herramientas", "axe", "node_modules", "axe-core", "axe.min.js"),
]
AXE = next((c for c in CANDIDATOS if c and os.path.exists(c)), CANDIDATOS[1])
TABS = ["planear", "lugares", "viajes", "tips", "cuentas"]
VPS = {"celular": {"width": 390, "height": 844}, "compu": {"width": 1366, "height": 768}}
JS = "() => axe.run(document, {resultTypes: ['violations']}).then(r => r.violations.map(v => ({id: v.id, impact: v.impact, ayuda: v.help, n: v.nodes.length, ej: v.nodes.slice(0, 2).map(x => x.target.join(' ') + ' :: ' + (x.failureSummary || '').split('\\n').slice(1, 2).join(' '))})))"


def correr(json_out=None):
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
    informe = []
    for (id_, impacto, ayuda), e in sorted(todas.items(), key=lambda kv: ["critical", "serious", "moderate", "minor"].index(kv[0][1] or "minor")):
        marca = "FALLA" if impacto in ("serious", "critical") else "aviso"
        graves += marca == "FALLA"
        informe.append({"id": id_, "impacto": impacto, "grave": marca == "FALLA", "ayuda": ayuda,
                        "elementos": e["n"], "donde": sorted(e["donde"]), "ejemplos": e["ej"]})
        print(f"{marca} [{impacto}] {id_}: {ayuda} ({e['n']} elementos; en {sorted(e['donde'])})")
        for x in e["ej"]:
            print("     ", x[:230])
    print(f"\n{graves} violaciones graves, {len(todas) - graves} avisos")
    if json_out:
        with open(json_out, "w", encoding="utf-8", newline="\n") as fh:
            json.dump({"axe": AXE, "graves": graves, "avisos": len(todas) - graves, "violaciones": informe}, fh,
                      ensure_ascii=False, indent=2)
        print(f"Informe: {json_out}")
    return 1 if graves else 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", dest="json_out", help="escribe el informe completo en JSON (para la CI)")
    a = ap.parse_args()
    sys.exit(correr(a.json_out))
