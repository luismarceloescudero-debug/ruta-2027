#!/usr/bin/env python3
"""Los numeros de Lighthouse del dia, en markdown por stdout.

La CI lo manda a $GITHUB_STEP_SUMMARY: asi LCP, CLS y el peso del documento se
leen en el run aunque el presupuesto pase (las aserciones solo hablan cuando
algo falla). Lee lo que dejo `lhci autorun` en evidencia/lighthouse.

Uso:  python tests/e2e/lighthouse_resumen.py evidencia/lighthouse
"""
import glob
import json
import os
import sys

# (auditoria de Lighthouse, como se llama en el resumen, unidad)
# El peso de index.html no esta aca: la auditoria `resource-summary:document:size` no existe en el
# informe (solo `resource-summary` con details.items), asi que se mide en tests/js/peso.test.js.
METRICAS = [
    ("largest-contentful-paint", "LCP", "ms"),
    ("first-contentful-paint", "FCP", "ms"),
    ("total-blocking-time", "TBT", "ms"),
    ("cumulative-layout-shift", "CLS", ""),
]


def leer(ruta_json):
    with open(ruta_json, encoding="utf-8") as fh:
        return json.load(fh)


def main(carpeta):
    if not os.path.isdir(carpeta):
        print("Lighthouse no dejo informes (ver el paso del presupuesto)")
        return 0
    # lhci nombra un json por corrida; la mediana la calcula el, aca se muestra cada corrida.
    informes = sorted(glob.glob(os.path.join(carpeta, "*.json")))
    informes = [i for i in informes if not i.endswith("manifest.json")]
    if not informes:
        print("Lighthouse no dejo informes (ver el paso del presupuesto)")
        return 0

    print("## Lighthouse: las corridas del dia")
    print()
    print("| Corrida | " + " | ".join(n for _, n, _ in METRICAS) + " |")
    print("|---|" + "---|" * len(METRICAS))
    for i, ruta in enumerate(informes, 1):
        aud = leer(ruta).get("audits", {})
        celdas = []
        for clave, _, unidad in METRICAS:
            valor = aud.get(clave, {}).get("numericValue")
            if valor is None:
                celdas.append("—")
            elif unidad == "B":
                celdas.append(f"{valor:.0f} B")
            elif unidad:
                celdas.append(f"{valor:.0f} {unidad}")
            else:
                celdas.append(f"{valor:.3f}")
        print(f"| {i} | " + " | ".join(celdas) + " |")
    print()
    print()
    print("La primera corrida es siempre la mas lenta (Chrome arranca de cero): por eso son 5 y "
          "la asercion usa la mediana. Peso de `index.html`: `tests/js/peso.test.js`. "
          "Umbrales y decision en `docs/specs/lighthouse-ci.md`.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "evidencia/lighthouse"))
