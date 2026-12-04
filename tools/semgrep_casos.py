#!/usr/bin/env python3
"""Comprueba que las reglas de .semgrep/reglas.yml detectan sus casos (M9). Solo libreria estandar.
Uso: semgrep scan --json --metrics=off --config .semgrep/reglas.yml .semgrep/pruebas > hallazgos.json
     python tools/semgrep_casos.py hallazgos.json .semgrep/pruebas
En los casos, `// ruleid: <regla>` marca que la linea siguiente TIENE que dar ese hallazgo y `// ok: <regla>` que NO.
Sale con 1 si falta un hallazgo esperado, aparece uno de mas o no hay ningun caso."""
import json, os, re, sys

def esperados(raiz):
    si, no = set(), set()
    for d, _, archivos in os.walk(raiz):
        for a in archivos:
            ruta = os.path.join(d, a)
            lineas = open(ruta, encoding="utf-8").read().split("\n")
            for i, l in enumerate(lineas):
                m = re.match(r"\s*//\s*(ruleid|ok):\s*([\w-]+)", l)
                if m:
                    (si if m.group(1) == "ruleid" else no).add((os.path.normpath(ruta), i + 2, m.group(2)))
    return si, no

def main():
    hallados = {(os.path.normpath(r["path"]), r["start"]["line"], r["check_id"].split(".")[-1]) for r in json.load(open(sys.argv[1], encoding="utf-8"))["results"]}
    si, no = esperados(sys.argv[2])
    fallas = [f"falta {r} en {p}:{n}" for p, n, r in sorted(si - hallados)]
    fallas += [f"sobra {r} en {p}:{n} (marcado ok)" for p, n, r in sorted(no & hallados)]
    fallas += [f"hallazgo sin marca: {r} en {p}:{n}" for p, n, r in sorted(hallados - si)]
    if not si:
        fallas.append("no hay ningun caso ruleid")
    for f in fallas:
        print("FALLA", f)
    print(f"{len(si)} casos esperados, {len(hallados)} hallados, {len(fallas)} fallas")
    sys.exit(1 if fallas else 0)

if __name__ == "__main__":
    main()
