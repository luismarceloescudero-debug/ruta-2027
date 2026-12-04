# Ficha: Lighthouse CI (R3) — Fase M5

Ficha de decisión del dueño para la única pieza de M5 que agrega una herramienta de terceros.
Se escribe **antes** de dejarla en la CI, como pide `ciclo-de-repos.md` §8. Estado: **dejada en la CI
del repo, con versión fija y nada instalado en la PC**.

## Qué se instala y dónde

| Qué | Versión | Dónde | Cómo |
|---|---|---|---|
| `@lhci/cli` (Apache-2.0, GoogleChrome/lighthouse-ci) | **0.16.1** (del 11/11/2026, 23 días al 4/12/2026: cumple la regla de ≥ 14 días) | Solo dentro del runner de GitHub Actions | `npx --yes "@lhci/cli@${LHCI_CLI}" autorun --config tests/e2e/lighthouserc.json` |
| Chrome | El que ya trae `ubuntu-latest` (`/usr/bin/google-chrome`) | Runner | — |

No entra en `package.json`, no entra en `node_modules` de la PC, no se sirve al usuario y la app no
lo ve nunca: `index.html` sigue sin dependencias. El workflow fija la versión en `env.LHCI_CLI`
(`.github/workflows/tests.yml`), no con `@latest`.

- **Atribución:** Apache-2.0, de GoogleChrome; el aviso de licencia viaja con el paquete en el runner.
- **Publica algo:** no. `upload.target = "filesystem"` escribe en `evidencia/lighthouse/`, que queda
  como artefacto del run (90 días) y está fuera de git.

## Presupuesto

En `tests/e2e/lighthouserc.json`, contra `http://127.0.0.1:8080/index.html` servido por
`python -m http.server`, mediana de **3 corridas**, celular emulado (`throttlingMethod: simulate`).

| Métrica | Umbral | Nivel | De dónde sale |
|---|---|---|---|
| LCP | ≤ 2500 ms | error (bloquea) | `ciclo-objetivo.md`, fila «Rendimiento y CWV» |
| CLS | ≤ 0.1 | error (bloquea) | ídem |
| Peso del documento (`resource-summary:document:size`) | ≤ 327 185 bytes | error (bloquea) | `index.html` de hoy: 297 441 bytes + 10 % |
| TBT | ≤ 300 ms | warn (no bloquea) | primera vez que se mide: se avisa antes de bloquear |
| FCP | ≤ 2000 ms | warn | ídem |
| Errores de consola | 0 | warn | ídem |

Una sola URL: se mide la app entera, que es un solo `index.html` con las 5 pestañas. Las pestañas se
pintan por JS y no cambian el peso del documento, así que medir una alcanza para el presupuesto de
peso; LCP y CLS se miden sobre la portada, que es lo que ve cualquiera que entra.

Quedan apagadas (`skipAudits`) las auditorías de indexabilidad y de PWA (`canonical`, `is-crawlable`,
`robots-txt`, `works-offline`, `offline-start-url`, `service-worker`): el sitio en vivo es otra cosa
(lo cuida `tools/verificar_vivo.py`, 16 chequeos) y el offline se prueba en `tests/js/pwa.test.js`.
Sin ese recorte el job fallaría por cosas que ya están cubiertas en otro lado.

## Costo

- **Dinero:** $0. `ubuntu-latest` en repo público; Lighthouse CI es gratis y corre dentro del job.
- **Tiempo de CI:** **sin medir** en este repo todavía (3 corridas de Lighthouse sobre un documento
  local: se estima 1 a 2 minutos; el número real sale del primer run).
- **Cuota de GitHub Actions:** consume minutos del plan, como cualquier job nuevo. Si molesta, la
  salida de abajo lo apaga en un renglón.
- **Límite de uso de Claude:** 0, no llama a ningún modelo.

## Prueba de 1 día

1. Correr el job `rendimiento` una vez en `main` y anotar los tres números que importan (LCP, CLS,
   peso del documento) y cuánto tarda el job.
2. Repetirlo al día siguiente **sin tocar nada**: si la diferencia entre días es mayor a ±15 %, el
   presupuesto todavía tiene ruido y hay que subir el umbral o pasar todo a `warn`.
3. Cambiar algo visible a propósito (una imagen de más, un `setTimeout` largo) y ver si el job falla;
   si no falla, el presupuesto no sirve.

## Salida

- Ruido de más de ±15 % entre corridas iguales → las tres métricas bloqueantes pasan a `warn` y el
  job queda como **informe semanal que no bloquea** (`schedule:` semanal en vez de `push`), que es lo
  que ya preveía `ciclo-objetivo.md`.
- Más de 3 minutos de job o más de 2 falsas alarmas en una semana → se saca del `push` y queda solo
  a mano (`workflow_dispatch`).

## Cómo deshacer

Borrar el job `rendimiento` de `.github/workflows/tests.yml` y `tests/e2e/lighthouserc.json`. Nada
más: no hay dependencia en `package.json`, ni en la app, ni en la PC; no hay cuenta, ni token, ni
servicio externo que dar de baja.

## Recomendación

**Dejarlo, con estos umbrales.** Es la única forma barata de que «la app se siente rápida» sea un
número que falla en la CI y no una impresión. Los dos umbrales que bloquean (LCP y CLS) son los que
el dueño ya había fijado en `ciclo-objetivo.md`, y el del peso es el que evita que `index.html` se
infle sin que nadie mire. Lo que todavía **no se midió** es el número real de hoy: esta ficha fija el
presupuesto, no lo verifica.

## Lo que queda sin verificar

- Los valores de LCP, CLS, TBT y FCP de hoy: **no medidos**. Medirlos exige correr Lighthouse, y la
  regla de esta fase es no instalar nada fuera de la CI; el primer run del job los deja en el
  artefacto `lighthouse-informe`.
- Que `CHROME_PATH=/usr/bin/google-chrome` sea el camino del Chrome preinstalado en `ubuntu-latest`
  hoy: se verificó contra la documentación del runner, no contra un run real.
