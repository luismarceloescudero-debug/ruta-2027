#!/usr/bin/env python3
"""Resumen legible del informe de axe para el run de la CI (markdown por stdout).

La CI lo manda a $GITHUB_STEP_SUMMARY; en la PC se lee tal cual.

Uso:  python tests/e2e/axe_resumen.py evidencia/axe.json
"""
import json
import os
import sys


def main(ruta):
    if not os.path.exists(ruta):
        print("axe no dejo informe (ver el paso de la auditoria)")
        return 0
    with open(ruta, encoding="utf-8") as fh:
        d = json.load(fh)
    print(f"## axe-core: {d.get('graves', 0)} graves, {d.get('avisos', 0)} avisos")
    print()
    for v in d.get("violaciones", []):
        marca = "**FALLA**" if v.get("grave") else "aviso"
        donde = ", ".join(v.get("donde", []))
        print(f"- {marca} `[{v.get('impacto')}] {v.get('id')}`: {v.get('ayuda')} "
              f"({v.get('elementos')} elementos, en {donde})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "evidencia/axe.json"))
