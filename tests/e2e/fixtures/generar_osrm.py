#!/usr/bin/env python3
"""Regenera osrm.json: 4 respuestas reales del OSRM publico (Mendoza a Villa Traful) que usa botones.py.
Solo coordenadas de ciudades; nada personal. Uso: python tests/e2e/fixtures/generar_osrm.py"""
import json, os, urllib.request
PL = (-32.8895, -68.8458); DEST = (-40.6486, -71.4)
PLANTILLAS = {"principal": [PL, (-38.9516, -68.0591), DEST], "directa": [PL, DEST],
              "chile": [PL, (-32.82, -70.07), (-40.71, -71.94), DEST], "pehuenche": [PL, (-35.98, -70.39), (-39.58, -71.47), DEST]}
out = {}
for k, pts in PLANTILLAS.items():
    c = ";".join(f"{lo:.5f},{la:.5f}" for la, lo in pts)
    u = f"https://router.project-osrm.org/route/v1/driving/{c}?overview=simplified&geometries=geojson"
    with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "ruta2027-tests"}), timeout=30) as r:
        out[k] = json.load(r)
    assert out[k].get("code") == "Ok", (k, out[k].get("code"))
with open(os.path.join(os.path.dirname(__file__), "osrm.json"), "w", encoding="utf-8", newline="\n") as f:
    json.dump(out, f, separators=(",", ":"))
print("osrm.json", {k: round(v["routes"][0]["distance"] / 1000) for k, v in out.items()}, "km")
