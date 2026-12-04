# Ficha: Lighthouse CI (R3) — Fase M5

Ficha de decisión del dueño para la única pieza de M5 que agrega una herramienta de terceros.
Se escribe **antes** de dejarla en la CI, como pide `ciclo-de-repos.md` §8. Estado: **dejada en la CI
del repo, con versión fija, nada instalado en la PC, y medida** (4/12/2026: job en verde, 2 min 7 s).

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

## Cómo se mide

Contra `http://127.0.0.1:8080/index.html`, **5 corridas**, mediana, celular emulado
(`throttlingMethod: simulate`). Dos detalles que cambiaron el número y sin los cuales la medición no
servía:

1. **Se sirve con `tests/e2e/servir.py`, no con `python -m http.server`.** El servidor de la stdlib
   manda los 297 441 bytes de `index.html` sin comprimir; Cloudflare los manda comprimidos
   (101 875 bytes con gzip). Medido sin comprimir el LCP daba **3302 ms** y parecía un problema de la
   app cuando en realidad se estaba midiendo un camino que no existe en producción.
2. **`Cache-Control: no-store` y 5 corridas.** Sin eso, la segunda y la tercera corrida recibían
   `304` y medían una visita repetida: el mismo commit daba LCP **2843, 2254 y 1154 ms**. Con
   `no-store`, las corridas 2 a 5 dan 2252–2255 ms (0,1 % de dispersión); la primera sigue siendo la
   más lenta porque Chrome arranca de cero, y por eso son 5 y se usa la mediana.

## Presupuesto

En `tests/e2e/lighthouserc.json`, con los números medidos el 4/12/2026:

| Métrica | Umbral | Nivel | Medido (mediana de 5) |
|---|---|---|---|
| LCP | ≤ 2500 ms | error (bloquea) | **2253 ms** |
| CLS | ≤ 0.1 | error (bloquea) | **0.075** |
| TBT | ≤ 300 ms | warn (no bloquea) | 44 ms (la 1ª corrida: 2426 ms) |
| FCP | ≤ 2000 ms | warn | 1127 ms |
| Errores de consola | 0 | warn | 0 |

Los dos que bloquean son los que el dueño ya había fijado en `ciclo-objetivo.md` (fila «Rendimiento y
CWV»). TBT y FCP quedan en `warn` porque es la primera vez que se miden y todavía no se sabe cuánto
ruido tienen; cuando haya una semana de números, se decide si pasan a `error`.

**El peso del documento no está acá.** Estaba como aserción sobre `resource-summary:document:size`,
una auditoría que **no existe** en el informe de Lighthouse (solo hay `resource-summary` con
`details.items`), así que la aserción pasaba siempre sin mirar nada: un guard falso. Se sacó y el
presupuesto de peso vive en `tests/js/peso.test.js`: **≤ 327 185 bytes** (los 297 441 de hoy + 10 %),
medido sobre el archivo tal cual, que es exacto y no depende de la red ni de la máquina. Verificado
que falla de verdad: con el límite en 1000 el test da 1 `fail`.

Una sola URL: se mide la app entera, que es un solo `index.html` con las 5 pestañas. Las pestañas se
pintan por JS y no cambian el peso del documento.

Quedan apagadas (`skipAudits`) las auditorías de indexabilidad y de PWA (`canonical`, `is-crawlable`,
`robots-txt`, `works-offline`, `offline-start-url`, `service-worker`): el sitio en vivo es otra cosa
(lo cuida `tools/verificar_vivo.py`, 16 chequeos) y el offline se prueba en `tests/js/pwa.test.js`.
Sin ese recorte el job fallaría por cosas que ya están cubiertas en otro lado.

## Costo

- **Dinero:** $0. `ubuntu-latest` en repo público; Lighthouse CI es gratis y corre dentro del job.
- **Tiempo de CI:** **2 min 7 s medidos** (job `rendimiento` del run 47368226790, del 4/12/2026),
  incluyendo la descarga del paquete por `npx`. Es el job más caro de M5 después de WebKit.
- **Cuota de GitHub Actions:** consume minutos del plan, como cualquier job nuevo. Si molesta, la
  salida de abajo lo apaga en un renglón.
- **Límite de uso de Claude:** 0, no llama a ningún modelo.

## Prueba de 1 día

El punto 1 ya está hecho (el job corrió 3 veces sobre el mismo commit y los números de las corridas
2 a 5 son estables). Falta lo demás:

1. Correr el job `rendimiento` una vez por día durante una semana en `main` y anotar LCP y CLS.
2. Si entre días la diferencia es mayor a ±15 % **en la mediana**, el presupuesto todavía tiene ruido:
   pasar LCP y CLS a `warn` y dejarlo como informe que no bloquea.
3. Cambiar algo visible a propósito (una imagen de más, un `setTimeout` largo) y ver si el job falla;
   si no falla, el presupuesto no sirve. El peso ya se probó así (`peso.test.js`).

## Salida

- Ruido de más de ±15 % en la mediana entre corridas iguales → LCP y CLS pasan a `warn` y el job queda
  como **informe semanal que no bloquea** (`schedule:` semanal en vez de `push`), que es lo que ya
  preveía `ciclo-objetivo.md`.
- Más de 3 minutos de job o más de 2 falsas alarmas en una semana → se saca del `push` y queda solo
  a mano (`workflow_dispatch`).

## Cómo deshacer

Borrar el job `rendimiento` de `.github/workflows/tests.yml`, `tests/e2e/lighthouserc.json`,
`tests/e2e/servir.py` y `tests/e2e/lighthouse_resumen.py`. Nada más: no hay dependencia en
`package.json`, ni en la app, ni en la PC; no hay cuenta, ni token, ni servicio externo que dar de
baja. El test de peso (`tests/js/peso.test.js`) es independiente y no depende de Lighthouse: si se
saca Lighthouse, ese se queda.

## Recomendación

**Dejarlo, con estos umbrales.** Es la única forma barata de que «la app se siente rápida» sea un
número que falla en la CI y no una impresión. Los dos umbrales que bloquean son los que el dueño ya
había fijado, y el LCP de hoy (2253 ms) está a un 10 % del límite: si una fase futura agrega medio
segundo de trabajo al arranque, el job lo dice antes que el dueño.

## Lo que queda sin verificar

- **El número de un día contra otro**: la dispersión se midió entre corridas seguidas (0,1 % en las
  corridas 2 a 5), no entre días distintos ni entre máquinas del runner distintas.
- **El LCP del sitio en vivo**: acá se mide `index.html` servido localmente, sin Cloudflare adelante
  (que agrega caché de borde y HTTP/2). El número de producción puede ser mejor; no se midió.
- **La primera corrida es sistemáticamente peor** (2968 ms de LCP, 2426 ms de TBT contra 44 ms en las
  siguientes). Se resuelve con la mediana, pero no se investigó por qué el arranque en frío de Chrome
  cuesta tanto en este runner.
- **`CHROME_PATH=/usr/bin/google-chrome`** funciona en `ubuntu-latest` hoy; si el runner cambia la
  imagen, el job falla con un error claro de Chrome no encontrado.
