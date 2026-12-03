# Ciclo de trabajo de Ruta 2027 hasta el objetivo (`/goal`)

*Escrito el 3/12/2026 en modo solo lectura sobre `main` (`45833b7`). Junta en un solo ciclo `arreglos-4-12-plan.md` y `auditoria-3-12-plan.md`. No se instaló ni se ejecutó nada. Las fuentes web se leyeron el 3/12/2026, y lo que no se pudo verificar está marcado como tal.*

---

## Resumen

1. **`/goal` existe y hace lo que imaginabas.** Le das una condición de terminado y Claude sigue trabajando turno tras turno. Al final de cada turno, otro modelo chico revisa si la condición ya se cumple. Ese modelo **solo lee la conversación**: no corre comandos. Por eso la condición tiene que exigir que la salida de cada comando quede pegada en el chat.
2. **Regla de oro: no retroceder.** Hoy los enlaces de Booking, Airbnb y «Entrar con GitHub» están rotos por `sw.js:45-53`. Lo primero es arreglar eso y armar la red de humo, que es la que impide que vuelva a pasar.
3. **Cada fase recorre el mismo ciclo de 12 etapas:** investigar → estructurar → tests que fallan → implementar → probar → corregir → revisar → mostrar al dueño → publicar → verificar en vivo → documentar → decidir.
4. **Hay 5 «puertas».** Si una no da verde, el ciclo vuelve atrás. Si lo publicado falla en vivo, se hace `git revert` por PR en el mismo día.
5. **La matriz de tests tiene 20 tipos.** Ya existen 9 (unitarios, oráculo, XSS, contrato simulado del Worker, etc.). Los que faltan y más importan son el humo con clics reales con y sin service worker, los enlaces en vivo y la regresión visual.
6. **Se proponen 12 repos.** Solo 4 se instalarían, y siempre con tu pedido y su ficha: Playwright (Node), Lighthouse CI, Stryker y Semgrep. Los demás son «solo la idea» o ya están en uso.
7. **El ciclo maestro tiene 13 fases (M0 a M12).** M0, el service worker más la red de humo, bloquea todo lo demás. La Fase A de la auditoría (mapa de cifras) es solo un documento, así que puede correr en paralelo desde el principio.
8. **Una sola fase escribe `index.html` a la vez.** Lo de `movil/`, `src/nucleo.js`, los datos y la documentación va en paralelo, cada cosa en su worktree.
9. **Son unas 11 sesiones.** Cada una tiene su prompt de arranque y su `/goal`. Lo mecánico va a `lector-haiku` y `escritor-sonnet`, y el modelo grande queda para diseñar, revisar y resolver lo de seguridad.
10. **Lo que necesito de vos:** 6 decisiones (Playwright, mapa, estaciones, APK, ID de D1 y proveedor de IA), entre 10 y 15 viajes reales, y probar en tu celular cuando te lo pida.

---

## 1. `/goal`: qué es y el texto listo para pegar

**Fuente:** «Keep Claude working toward a goal», https://code.claude.com/docs/en/goal, leída el 3/12/2026.

**Qué dice la documentación oficial:**
- **Uso:** `/goal <condición>` fija la condición y arranca a trabajar enseguida. `/goal` solo muestra el estado (condición, tiempo, turnos, tokens y el último motivo). `/goal clear` la borra; también sirven `stop`, `off`, `reset`, `none` y `cancel`, y `/clear` la borra también.
- **Una sola meta por sesión.** Si fijás una nueva, reemplaza a la anterior.
- **Cómo se evalúa:** al terminar cada turno, el «modelo chico y rápido» (Haiku) recibe la condición y la conversación, y responde *no cumplida*, *cumplida* o *imposible*. Con *cumplida* o *imposible* la meta se borra. Como **no corre herramientas**, la condición tiene que poder demostrarse con lo que Claude ya mostró en el chat.
- **Cómo escribir una buena condición:** un solo estado final medible, cómo se comprueba (por ejemplo, «`npm test` sale con 0») y las restricciones, es decir, lo que no puede cambiar. Se puede limitar con «o frená a los N turnos». Tope: 4.000 caracteres.
- **Errores que la cortan:** falta de crédito, contexto desbordado o un modelo que no está disponible. Si se llega al **límite de uso**, la meta **se pausa** y sigue cuando se renueva. Si hay varios turnos seguidos sin usar herramientas, se corta y devuelve el control.
- **No cambia los permisos.** Para que trabaje sola hay que usarla en modo auto. Funciona en la app de escritorio, en Remote Control y con `claude -p`.
- **Requisito:** que los hooks estén habilitados (no anda con `disableAllHooks` ni con `allowManagedHooksOnly`). La evaluación consume tokens aparte.

**Equivalentes, si alguna vez no está disponible:** `/loop` repite un prompt cada cierto tiempo, no hasta cumplir una condición (https://code.claude.com/docs/en/scheduled-tasks). También existe un *Stop hook* propio, configurado en settings (https://code.claude.com/docs/en/hooks-guide). Para este proyecto conviene `/goal`.

**Cómo se usa acá:** la meta grande que sigue abajo define el «terminado» de todo el ciclo. Pero **no entra en una sola sesión**, por los límites de la cuenta Pro. Por eso cada sesión pega el `/goal` de **su fase** (ver §7) y solo la sesión de cierre (S11) pega la meta grande.

### `/goal` completo (cierre del ciclo, S11)

```text
/goal Ruta 2027 llega al objetivo cuando, en este mismo turno y con la salida real de cada comando pegada en el chat (sin resumirla), se cumple TODO esto sobre el ultimo commit de origin/main (mostrar `git rev-parse --short origin/main`):
1) `node --test "tests/js/*.test.js"` termina con "fail 0", y "pass" no es menor que el de la corrida anterior anotada en docs/continuidad.md. El unico `todo` admitido es el MAPE de dorado.test.js, y solo si tests/fixtures/dorado.json no tiene viajes.
2) `node tools/armar.js --check` sale con codigo 0.
3) `npx playwright test tests/e2e/humo.spec.mjs` pasa al 100 % en 390x844 y 1366x768, con el service worker activo y bloqueado, con 0 errores de consola y 0 popups cuyo host sea el del propio sitio.
4) `gh run list --branch main --limit 4` muestra "Tests" y "Publicar" en success para ese commit.
5) `python tools/verificar_vivo.py verificar.json` informa N/N (incluidos /ir con 302 hacia booking y con 400 hacia un host ajeno).
6) `node tools/humo_vivo.mjs` informa 100 % contra https://ruta-2027.mescudero.workers.dev.
7) docs/auditoria/mapa-cifras.md existe y `grep -c "ROJO" docs/auditoria/mapa-cifras.md` da 0.
8) `npm audit --omit=optional` informa 0 altas y 0 criticas.
9) `git status` esta limpio, no quedan worktrees de fases cerradas (`git worktree list`) y docs/continuidad.md tiene la entrada de hoy con la tabla de evidencia.
Restricciones: no borrar, saltear ni debilitar ningun test existente; nada a produccion sin PR con checks en verde y merge --rebase; no instalar nada sin la ficha aprobada por el dueño en el chat; ningun cambio visible se mergea sin que el dueño haya escrito "visto bueno" en el chat. Si un punto depende del dueño (datos, decision o prueba en su celular), escribi "BLOQUEADO POR EL DUEÑO: <que falta>", deja la continuidad al dia y frena. O frena a los 40 turnos.
```

### `/goal` corto (sirve para cualquier sesión)

```text
/goal La fase de esta sesion esta terminada: su PR mergeado con --rebase y todos los checks en verde (pegar `gh pr checks N`); `node --test "tests/js/*.test.js"` con fail 0 y la suite de humo al 100 % pegadas en el chat; `python tools/verificar_vivo.py verificar.json` N/N despues de publicar; docs/continuidad.md al dia; ningun test borrado ni debilitado. Si falta algo del dueño, escribi "BLOQUEADO POR EL DUEÑO" y frena. O frena a los 25 turnos.
```

---

## 2. El ciclo

```mermaid
flowchart LR
  I[1 Investigar] --> E[2 Estructurar spec]
  E --> T[3 Tests que fallan]
  T -->|P1 rojo visto| M[4 Implementar minimo]
  M --> P[5 Probar de todo tipo]
  P -->|falla| C[6 Corregir]
  C --> P
  P -->|P2 verde| R[7 Revisar agentes]
  R -->|hallazgo alto| C
  R --> D[8 Mostrar al dueño]
  D -->|P3 no aprueba| E
  D --> U[9 Publicar PR]
  U -->|P4 checks| V[10 Verificar en vivo]
  V -->|P5 rojo| X[Vuelta atras: git revert]
  X --> I
  V --> L[11 Documentar y limpiar]
  L --> Z{12 Repetir?}
  Z -->|criterio de fase sin cumplir| I
  Z -->|cumplido| N[Siguiente fase]
```

Sin mermaid: `1→2→3→(P1)→4→5⇄6→(P2)→7→8→(P3)→9→(P4)→10→(P5)→11→12→1 de la fase siguiente`.

### Tabla de etapas

| # | Etapa | Entra | Sale | Aprobado si | Evidencia que queda |
|---|---|---|---|---|---|
| 1 | **Investigar (REA)** | El pedido y la continuidad | Hipótesis ordenadas con su `archivo:línea`, y qué hacen otras apps o repos (la idea, nunca su código) | Cada hipótesis tiene una prueba mínima local | Sección «REA» en el spec |
| 2 | **Estructurar** | Las hipótesis | Spec corto en `docs/specs/` (skill `spec-primero`): criterio medible, invariantes, casos borde, archivos que se tocan y **qué no se toca** | El criterio se puede comprobar con un comando | El spec, en el mismo PR |
| 3 | **Tests primero** | El spec | Tests nuevos | **Se ven fallar** por la razón correcta (puerta P1) | Salida en rojo pegada en el PR |
| 4 | **Implementar** | Los tests en rojo | El cambio mínimo (Karpathy): `src/*.js` + `node tools/armar.js` | Los tests nuevos en verde | Commits chicos en español, sin tildes |
| 5 | **Probar de todo tipo** | El cambio | Las filas que correspondan de la matriz (§3) | Todo verde, 0 errores de consola (puerta P2) | Salidas y capturas |
| 6 | **Corregir** | Una falla | Un arreglo más el test que lo cubre | Como máximo 2 vueltas; a la tercera se vuelve a 1 | El test nuevo |
| 7 | **Revisar** | El diff | Informes de `code-reviewer`, luego `security-auditor`, luego `silent-failure-hunter`, **de a uno** y con el objetivo escrito | 0 hallazgos altos abiertos | Resumen en el PR |
| 8 | **Mostrar al dueño** | Lo visible | Capturas en 390×844 y 1366×768, antes y después (skill `capturas`) | El dueño escribe «visto bueno» (puerta P3) | Capturas en `evidencia/` |
| 9 | **Publicar** | El PR | Merge con `gh pr merge N --rebase` | `gh pr checks N --watch` todo verde, sin tubería (puerta P4). Si se tocó `worker/*.js`, redeploy y huella **antes** | Enlace al PR |
| 10 | **Verificar en vivo** | El sitio publicado | `verificar_vivo.py` + `humo_vivo.mjs` | 100 % (puerta P5) | Tabla en el resumen del job |
| 11 | **Documentar y limpiar** | Todo lo anterior | Continuidad, README o spec, memoria; worktree y rama borrados; `git pull --ff-only` | `git status` limpio | Tabla `cierre-con-evidencia` |
| 12 | **Decidir** | El criterio de la fase | Repetir la fase o pasar a la siguiente | Criterio cumplido, o «BLOQUEADO POR EL DUEÑO» escrito | Línea en la continuidad |

### Puertas y vuelta atrás

- **P1, el test no falla antes:** el test está mal escrito. Se reescribe; nunca se implementa sin haber visto el rojo.
- **P2, algo falla después de 2 vueltas de corregir:** se descarta el cambio con `git restore` o `git reset` en la rama de la fase, que nunca se publicó, y se vuelve a investigar.
- **P3, el dueño no aprueba:** se vuelve a estructurar. No se mergea nada visible sin su «visto bueno».
- **P4, falla un check:** no se mergea. Prohibido usar `--admin`, saltear hooks o desactivar el test.
- **P5, falla en vivo:** **vuelta atrás ese mismo día**:
  1. `git switch -c revert/<fase> origin/main`, `git revert <sha>` (o `git revert -m 1` si fuera un merge) y PR.
  2. Checks en verde y merge con `--rebase`. Eso vuelve a publicar con `publicar.yml`.
  3. Si el cambio tocaba `worker/*.js`, redeployar el Worker anterior y verificar la huella de `/version`.
  4. **Con el service worker hay un cuidado especial:** un `sw.js` roto queda instalado en los celulares. El revert lo reemplaza en la próxima navegación (`no-cache`, `skipWaiting` + `clients.claim`). Hay que comprobarlo con `humo_vivo.mjs` y en el celular del dueño.
- **Freno total:** 3 vueltas sin avance, un límite de uso ≥ 85 % o una decisión que es del dueño (plata, cuentas, normativa, borrado). En esos casos se deja la continuidad al día y se escribe «BLOQUEADO POR EL DUEÑO».

---

## 3. Matriz de tests de todo tipo

Columnas: **Ya existe** = archivo actual; **Falta** = lo que hay que sumar. «Local» = PC, «CI» = GitHub Actions, «Vivo» = contra `ruta-2027.mescudero.workers.dev`.

| Tipo | Herramienta | Qué cubre | Dónde | Ya existe | Falta |
|---|---|---|---|---|---|
| Unitarios | `node --test` (viene con Node) | Cuentas, almacén, Worker simulado, vistas | Local + CI | `tests/js/*.test.js` (432 en verde el 2/12) | `sw.test.js` (M0), `destino.test.js` (M1), tests de vista de M2 y M3, `gpxViaje`/`urlTramo` (M4) |
| Propiedades | `fast-check` ^4.3.0 (ya instalado) | Invariantes: más noches nunca baja el total; el orden de las filas no cambia el total; «entra» implica máximo ≤ tope | Local + CI | `aleatorio.test.js` | Las 3 invariantes de la Fase B, y `safeUrl`/`esc` con cadenas al azar |
| Oráculo independiente | `tests/js/auditor.js` | Total calculado por otro camino (centavos) | Local + CI | `auditor.js`, `combinaciones.test.js`, `aleatorio.test.js` | Peajes, frontera, IPC y monedas cruzadas (Fase B) |
| Set dorado | `dorado.test.js` | MAPE contra lo que de verdad se pagó | Local + CI | El test existe (`todo`); `dorado.json` está vacío | **Tus 10 a 15 viajes** (M10) |
| Mutación | Hoy, un control manual; Stryker (ficha R4) | Que los tests detecten un cambio de código | Local, semanal | `esc-vistas.test.js:103` («si `esc()` no escapara…») | Stryker solo sobre `src/nucleo.js`, meta ≥ 80 % de mutantes muertos |
| XSS e inyección | `node --test` | `esc()` y `safeUrl()` en todas las vistas | Local + CI | `xss.test.js`, `esc-vistas.test.js` | `index.html:1719` sin `safeUrl()` (M9) |
| Humo e2e | Playwright de Node (ficha R1) | Clic real en cada enlace y botón, en 390 y 1366, **con y sin service worker**, en un host que no sea `localhost` y con la CSP real | Local + CI | `tests/e2e/botones.py` y `recorrido.py` (Python, solo `localhost`, **no corren en la CI**) | `humo.spec.mjs` + `servidor-humo.mjs` (M0), que crecen en cada fase |
| Enlaces | Playwright (`popup.url()`; se aborta al llegar al host) | El destino final de Booking, Airbnb, Maps, el reel, GitHub, `mailto:` y `wa.me` | CI + vivo | — | Tabla de casos de M0 y `tools/humo_vivo.mjs` |
| Regresión visual | Playwright `toHaveScreenshot` | Que ninguna pantalla cambie sin querer | CI (Linux, con referencias generadas ahí) | `recorrido.py` saca capturas pero no las compara | Referencias de las 5 pestañas × 2 anchos × claro/oscuro, con umbral chico (M5) |
| Accesibilidad | axe-core 4.14.1 (ya en `~/.claude/herramientas/axe`) + Lighthouse | Contraste, etiquetas, foco | Local; CI desde M5 | `tests/e2e/axe.py` | Llevarlo a la CI, con 0 serious o critical |
| Rendimiento y CWV | Lighthouse CI (ficha R3) | LCP, CLS, TBT en celular emulado | CI contra el servidor local, y vivo una vez por semana | — | Presupuesto: LCP < 2,5 s, CLS < 0,1, peso de `index.html` sin crecer más de 10 % por fase |
| Seguridad: cabeceras y CSP | `verificar_vivo.py` | CSP con hash, `nosniff`, tipos | Vivo (después de publicar) | `verificar.json` (16 chequeos) | `/ir` con 302 y con 400, y `nosniff` en JSON (M0 y M9) |
| Seguridad: dependencias | `npm audit` (ya viene) | Vulnerabilidades conocidas | CI | Hecho a mano (0, el 25/11) | Paso en `tests.yml` que falla con altas |
| Seguridad: código | Semgrep CE (ficha R6) | Patrones peligrosos (`innerHTML` sin `esc`, `eval`, SSRF en el Worker) | CI | — | Job con reglas fijadas (M9) |
| Inyección de prompts | `node --test` + `fetch` simulado | Texto de la web, notas u OCR que digan «ignorá…»: no cambian veredicto, contactos ni enlaces | Local + CI | — | `tests/js/inyeccion.test.js` (E4, M9) |
| Contrato del Worker | `worker.test.js` (simulado) + `verificar_vivo.py` (vivo) | Rutas, códigos y huella `/version` | CI + vivo | `worker.test.js`, `huella-worker.test.js`, `version.test.js` | Aislamiento entre dos códigos (E2) |
| PWA, offline y service worker | `node --test` + Playwright (`context.setOffline`) | Las navegaciones con redirección pasan; sin red se ve la portada; la versión nueva entra | Local + CI | `pwa.test.js` | `sw.test.js` (M0) y caso offline en el humo |
| APK y WebView | `movil/tests` + 5 toques a mano; Maestro (ficha R9) más adelante | Que Booking, Maps, el reel, WhatsApp y GitHub abran la app correcta | Local + celular del dueño | `movil/tests/destino.test.ts` | Destino `"app"` (M1); prueba manual por cada APK |
| Datos en D1 | SQL de solo lectura (conector de Cloudflare) | Duplicados, JSON que no parsea, enlaces muertos (HEAD, 1 por segundo), coordenadas | Vivo, solo lectura | `tests/js/d1sqlite.js` (simulación) | Informe de la Fase D (M7) |
| Compatibilidad | Playwright con Chromium, Firefox y WebKit | El humo en los 3 motores (WebKit ≈ Safari del iPhone) | CI | Solo Chromium | Proyectos firefox y webkit en el humo (M5) |
| Carga y abuso | `node --test` (topes simulados) | IA 30 por día, web 60, rutas 100, candado 403 | CI | `worker.test.js`, `cuentas-reales.test.js` | Cálculo del peor caso diario en pesos (E8). **Nunca** pruebas de carga contra producción. |
| Datos reales | `dorado.test.js` + la prueba del dueño | Error real del total y de los rangos | CI + celular | Botón «Copiar resumen para el set dorado» | Tus viajes (M10) |

---

## 4. Repos que ayudan (como máximo 12)

Los metadatos se leyeron como dato con `gh api repos/<repo>` el 3/12/2026; CoMaps se leyó en la API de Codeberg. Estrellas redondeadas. **No se instala nada ahora:** cada uno espera tu pedido y su ficha `decision-del-dueno`. Lo que se instale va con versión fija, `npm ci --ignore-scripts` cuando se pueda y solo en `devDependencies`. La app sigue sin dependencias.

| # | Repo | Para qué | Licencia | ★ | Último cambio | Modo |
|---|---|---|---|---|---|---|
| R1 | github.com/microsoft/playwright | Humo, enlaces, regresión visual, 3 navegadores | Apache-2.0 | 101.700 | 3/12/2026 (v1.65.2 del 1/12) | **Instalar** (dev) |
| R2 | github.com/dequelabs/axe-core | Accesibilidad | MPL-2.0 | 8.000 | 2/12/2026 (v4.14.1 del 16/11) | **Ya en uso** fuera del repo |
| R3 | github.com/GoogleChrome/lighthouse-ci | Rendimiento y CWV con presupuesto | Apache-2.0 | 7.200 | 17/11/2026 (v0.16.1 del 11/11) | **Instalar** (CI, desde M5) |
| R4 | github.com/stryker-mutator/stryker-js | Mutación sobre `src/nucleo.js` | Apache-2.0 | 3.500 | 30/11/2026 (v10.1.1 del 23/10) | Instalar más adelante (M6) |
| R5 | github.com/dubzzz/fast-check | Propiedades | MIT | 5.400 | 3/12/2026 | **Ya instalado** |
| R6 | github.com/semgrep/semgrep | Análisis de código (CE, gratis) | LGPL-2.1 (las reglas tienen su propia licencia) | 18.200 | 3/12/2026 | Instalar solo en la CI (M9) |
| R7 | github.com/Leaflet/Leaflet | Mapa propio de ida y vuelta con colores | BSD-2-Clause | 46.000 | 3/12/2026 (estable 1.9.4 del 18/5/2023; la 2.0 está en beta) | Copia fija en `vendor/` si elegís mapa propio (M4a) |
| R8 | github.com/GoogleChrome/workbox | Service worker «hecho» | MIT | 13.100 | último commit en la rama principal el 2/9/2026; v7.4.1 del 5/5/2026 | **Solo la idea** |
| R9 | github.com/mobile-dev-inc/Maestro | Pruebas del APK con toques | Apache-2.0 | 16.600 | 3/12/2026 (cli-2.13.0 del 27/11) | Más adelante, si el APK crece |
| R10 | github.com/Project-OSRM/osrm-backend | Ruteo (ya en uso, servidor de prueba) | BSD-2-Clause | 8.300 | 2/12/2026 | **Ya en uso**; se revisa la política |
| R11 | github.com/drolbr/Overpass-API | Extracto **único** de estaciones de servicio de OSM | AGPL-3.0 (el servidor; no se instala) | 950 | 19/2/2026 | **Solo una consulta**, a mano |
| R12 | codeberg.org/comaps/comaps (y OsmAnd, github.com/osmandapp/OsmAnd) | Navegación sin señal con el GPX de la app | Apache-2.0 según el plan del 3/12 (la API no informó licencia) / GPLv3 | 2.300 / 6.200 | 3/12/2026 / 3/12/2026 | **Solo la idea** (las instalás vos desde la tienda) |

**Descartados:** MapLibre (12.200 ★; WebGL y teselas vectoriales, de más para dos líneas); Valhalla, GraphHopper y ORS propio (servidor propio; ORS ya es respaldo por el Worker); **CodeQL** (en repos privados exige GitHub Code Security, pago, USD 30 por persona que hace commits por mes según github.com/security/plans, leído el 3/12/2026); Detox (compilar en modo prueba); gpx.studio (MIT; solo su web para **mirar** un GPX).

### Fichas cortas

Formato: riesgo · tamaño · costo · criterio de salida · cómo deshacerlo.

- **R1 Playwright (Node).** De Microsoft, releases semanales. Riesgo bajo: solo en pruebas, nunca en la app. Navegadores de 150 a 500 MB; en la CI, `npx playwright install --with-deps chromium`. $0. Fijar la última versión con **≥ 14 días** (la 1.65.2 es del 1/12: verificar en npm). **Salida:** más de 2 % de fallas falsas en 1 semana → los scripts Python actuales. **Deshacer:** sacarlo de `devDependencies` y borrar el job `humo`.
- **R2 axe-core.** Ya en `~/.claude/herramientas/axe` (`--ignore-scripts`); en la CI, `devDependency` fija `4.14.1`. $0. **Salida:** más de 3 falsos positivos por corrida. **Deshacer:** quitar el paso.
- **R3 Lighthouse CI.** Mediana de 3 corridas, guardado en `filesystem` (no publica nada). $0. **Salida:** ruido de más de ±15 % → informe semanal que no bloquea. **Deshacer:** borrar el job.
- **R4 Stryker.** Para `node --test` se usaría el *command runner* (corre toda la suite por mutante: lento; **sin verificar** si hay *runner* propio). A mano o semanal, solo `src/nucleo.js`. $0. **Salida:** más de 30 min por corrida → queda el control manual. **Deshacer:** quitar la dependencia y su configuración.
- **R6 Semgrep CE.** Imagen oficial fijada por *digest*, solo en la CI; las reglas del registro tienen otra licencia (**revisar**). $0. **Salida:** puro ruido → solo reglas propias. **Deshacer:** borrar el job.
- **R7 Leaflet.** Estable 1.9.4 (la 2.0 beta, **no**), unos 40 KB, sin dependencias. La CSP tiene que admitir las teselas de OSM, con atribución visible. **Lo decidís vos.** **Salida y deshacer:** revertir M4a; el `iframe` queda de respaldo.
- **R8 Workbox (idea).** Suma *build* y unos 20 KB; no conviene. Se toma la idea: excluir `/ir`, `/auth/` y `/api/`, y caché solo sin red (= M0).
- **R9 Maestro.** Pide Java y emulador o celular. Se reevalúa con más de 2 APK por mes.
- **R10 OSRM.** Servidor de prueba solo para uso no comercial; arreglar el `no-referrer` (`index.html:2281`).
- **R11 Overpass.** Una consulta a mano, con atribución ODbL; nunca desde la app; se regenera cada 6 meses.
- **R12 CoMaps y OsmAnd.** Destino del GPX (M4b); la app solo explica cómo importarlo.

---

## 5. Ciclo maestro (13 fases)

Cada fase recorre el ciclo de §2 en su worktree y su PR. **«Escribe `index.html`»** quiere decir que no puede correr al mismo tiempo que otra fase que también lo escriba.

| Fase | Qué (origen) | Depende de | Toca | Escribe `index.html` | Paralelo con | Necesita del dueño |
|---|---|---|---|---|---|---|
| **M0** | El SW no atiende `/ir`, `/auth/`, `/api/`, `/version` ni `/_publicar`; `sw.test.js`; humo de Playwright con y sin SW en CI; `humo_vivo.mjs`; `/ir` en `verificar.json`; reintento de `verificar_vivo.py` (Arreglos F0) | — | `sw.js`, `tests/`, `tools/`, `tests.yml`, `publicar.yml`, `package.json` | No | M6 | Ficha de Playwright (R1) |
| **M1a** | Reel a la vista en la fila y arriba de la ficha; link `ig_` reconstruido (F1 web) | M0 | `index.html` | **Sí** | M1b, M6, M4b | Visto bueno con capturas |
| **M1c** | **Ficha del lugar con acciones** (pedido del dueño 3/12): tocar una fila abre una ficha con Reel/publicación, Google Maps y «Cómo llegar», Reservar (Booking/Airbnb con las fechas del plan, solo alojamientos), Consultar por WhatsApp y por mail (`armarConsulta`) con «Abrir en Gmail web» y «Copiar mensaje»; «Editar» pasa a botón secundario y el formulario suma Mail y WhatsApp validados. Absorbe «Pedir disponibilidad» de M3. Se hace sobre la rama de M1a (un solo PR, un solo visto bueno) | M1a | `index.html`, `tests/js/ficha.test.js`, `tests/e2e/acciones.py` | **Sí** | M1b, M6 | Visto bueno con capturas |
| **M1b** | `destino()` devuelve `"app"` para Instagram, Maps y `wa.me` (F1 APK) | M0 | `movil/` | No | M1a | `EXPO_TOKEN`, APK nuevo, 5 toques |
| **M2** | «Para tus fechas» solo con `P.ops` y sin búsquedas automáticas antes (F2) | M1a | `index.html` | **Sí** | M4b, M4c, M6 | Visto bueno |
| **M3** | «Buscar precios en internet» y «Pedir disponibilidad» con `mailto:`/`wa.me` (F3) | M2 | `index.html` | **Sí** | M4b, M4c | Textos aprobados |
| **M4b** | `gpxViaje`, `urlTramo` (≤ 3 paradas, `dir_action=navigate`) y el botón «Iniciar viaje» (F4b) | M0 | `src/nucleo.js` (+ un botón al final, con turno de `index.html`) | Breve | M1a, M2 | — |
| **M4c** | Extracto de estaciones (OSM) + huecos de más de 250 km (F4c) | M0 | `datos/`, `src/nucleo.js` | No | M2, M3 | Decisión «estaciones» |
| **M4a** | Mapa propio con Leaflet: ida y vuelta, paradas, nafta, alojamientos (F4a) | M3, M4b, M4c | `index.html`, `vendor/`, CSP en `worker/sitio.js` | **Sí** | M7 | Decisión «mapa» + visto bueno |
| **M5** | Red completa: más de 25 casos, regresión visual, axe y Lighthouse en la CI, Firefox y WebKit (F5) | M4a | `tests/`, workflows | No | M7, M8 | Ficha de Lighthouse CI |
| **M6** | **Fase A:** `docs/auditoria/mapa-cifras.md` (solo documento) | — | `docs/` | No | **Todas** | — |
| **M7** | **Fase B:** oráculos, propiedades, corpus de precios. **Fase D:** informe de datos de D1 (solo lectura) | M6 | `tests/`, `src/nucleo.js` (si un oráculo encuentra un error) | No | M4a, M5 | Qué ID de D1 queda |
| **M8** | **Fase G:** versión en 3 dispositivos + login real (E3) | M0, M1b | — (prueba) | No | M7 | Probar en Chrome, iPhone, PWA y APK |
| **M9** | **Fase E:** E1, E2, E4 a E10; pendientes chicos (`nosniff` en JSON, `index.html:1719`, `oauth_estados`, `frame-ancestors`); `npm audit` y Semgrep en la CI | M5 | `worker/*.js` (redeploy + huella), `index.html` (1 línea), workflows | Breve | M10 | Tope diario en pesos; proveedor de IA; ficha de Semgrep |
| **M10** | **Fase C:** contraste con datos reales (MAPE < 15 %, cobertura ≥ 80 %, 0 «entra» falsos) | M7 + tus viajes | `tests/fixtures/dorado.json`, `src/nucleo.js` (márgenes) | No | M11 | **10 a 15 viajes reales** |
| **M11** | **Fase F:** paquete legal para el abogado (Claude solo arma el material) | M6, M9 (E9) | `docs/` | No | M10 | Contratar o no un profesional |
| **M12** | **Fase H:** cierre con el `/goal` completo | Todas las anteriores | — | No | — | Visto bueno final |

**Iteraciones:** 1) M0 + M6 · 2) M1a + M1b + M4b · 3) M2 + M4c · 4) M3 + M7 · 5) M4a + M8 · 6) M5 + M11 · 7) M9 · 8) M10 (con tus viajes) · 9) M12. Las fases «Breve» esperan el merge de la que tenga `index.html`: nunca dos PR abiertos sobre ese archivo.

### Riesgo de retroceso por fase y su guardia

| Fase | Qué podría romperse | Guardia (test que lo impide) |
|---|---|---|
| M0 | El uso sin conexión, o el OCR en caché | `sw.test.js` «sin red devuelve la caché» + humo con `setOffline` + caso OCR en la caché |
| M1a | La fila del lugar deja de abrir la ficha (`<a>` dentro de `<button>`) | `lugares.test.js`: no hay `<a>` dentro de un `<button>`; humo: clic en la fila abre la ficha y «Ver reel» abre `instagram.com/reel/` |
| M1b | Booking o GitHub dejan de abrirse en el APK | `movil/tests/destino.test.ts` con la lista completa de URLs y destinos + 5 toques |
| M2 | Se pierden las recomendaciones después de los presupuestos | `recomendar.test.js` (3 casos) + espía de `/api/web` = 0 llamadas sin `ops` |
| M3 | Se manda algo sin aprobación; se rompe el tope | `consultas.test.js`: el `href` es igual a `armarConsulta`; sin contacto no hay botón; con el tope, deshabilitado |
| M4a | La CSP bloquea teselas o scripts; la ruta desaparece | Humo: 2 capas de línea, atribución visible, 0 errores de CSP; `verificar_vivo` con la CSP nueva |
| M4b | La URL de Maps supera 3 paradas; GPX inválido | `urlTramo` nunca tiene más de 3 `waypoints`; `gpxViaje` es XML válido y está escapado |
| M4c | Estaciones inventadas o viejas | Test con JSON chico; leyenda «según OpenStreetMap, revisá» presente |
| M5 | Pruebas inestables que tapan fallas reales | Reintento 1 vez como máximo, con informe del test inestable; 3 publicaciones seguidas en verde |
| M7 | Un «arreglo» de una cuenta cambia totales que estaban bien | Oráculo + `aleatorio.test.js`; tolerancia de 1 ARS |
| M9 | El candado o el login quedan rotos; el Worker en vivo no coincide con el repo | `worker.test.js`, `login*.test.js`, huella de `/version` en la CI, aislamiento entre 2 códigos (E2) |
| M10 | Márgenes ajustados a ojo | `dorado.test.js` sin `todo`; el MAPE no empeora más de 2 puntos |

---

## 6. Decisiones que necesito de vos

1. **Playwright de Node** para pruebas, en la PC y en la CI (R1). **Te lo recomiendo:** sin él no hay red anti-retroceso automática.
2. **Mapa:** Leaflet con OpenStreetMap (R7, recomendado: colores, ida y vuelta, $0) o seguir con el `iframe` de Google y sumar solo GPX + «Iniciar viaje».
3. **Estaciones:** extracto propio de OSM una vez, con atribución (R11). Recomendado.
4. **APK nuevo** (M1b): hace falta `EXPO_TOKEN` y tu prueba de 5 toques.
5. **ID de D1** que queda (`0328ff48…` o `a70a0949…`) y si se pasa a un ID estable.
6. **Proveedor de IA** y el tope diario en pesos (M9).
7. **Tus viajes reales**, entre 10 y 15, con lo pagado por rubro (M10). Sin eso, la Fase C no existe.
8. **Lighthouse CI y Semgrep** (R3 y R6), cuando llegue M5 y M9.

## 7. Cómo ejecutarlo en sesiones

**Límites de la cuenta Pro:** antes de cada sesión mirá `get_usage`.
- 5 h ≥ 70 %: esperar a que se renueve.
- Semanal ≥ 60 %: modo mixto.
- Contexto ≥ 60 %: modo orquestador.
- Contexto ≥ 80 %: traspaso.

El `/goal` se pausa solo si se llega al límite. **Usalo en modo auto** para que no te pida permiso en cada comando.

**Quién hace qué:**
- **`lector-haiku`:** buscar `archivo:línea`, armar el inventario de cifras (M6), listar enlaces.
- **`escritor-sonnet`:** tests mecánicos ya diseñados, casos de humo nuevos, textos de documentación.
- **Modelo grande:** diseñar M0 y M4a, revisar seguridad (M9), decidir cuándo se repite una fase.
- **Revisores** (`code-reviewer` → `security-auditor` → `silent-failure-hunter`): de a uno y solo en las fases que tocan código.

**Sesiones (unas 11):**

| S | Fase | Modelo principal |
|---|---|---|
| 1 | M0 | Grande |
| 2 | M6 (en paralelo con S1) | Haiku + Sonnet |
| 3 | M1a + M4b | Sonnet + revisión del grande |
| 4 | M1b + APK | Sonnet |
| 5 | M2 | Sonnet |
| 6 | M3 + M4c | Grande |
| 7 | M4a | Grande |
| 8 | M5 + M8 | Sonnet + grande |
| 9 | M7 | Grande |
| 10 | M9 (y M11 en documentos) | Grande |
| 11 | M10 + M12 | Grande, con el `/goal` completo |

**Encabezado común** (va al principio de cada prompt):

```text
Proyecto Ruta 2027. Lee CLAUDE.md, docs/continuidad.md (ultimas 3 entradas) y docs/specs/ciclo-objetivo.md.
Segui el ciclo de §2 (12 etapas y puertas) en tu propio worktree; una fase = un PR. No retroceder: todo arreglo trae
su test visto en rojo. Nada visible se mergea sin mi "visto bueno" con capturas de 390 y 1366. No instales nada sin la ficha.
```

**S1 (M0):**
```text
[encabezado]. Fase M0: arreglar sw.js (no atiende /ir, /auth/, /api/, /version, /_publicar; caché solo sin red),
sw.test.js, humo.spec.mjs + servidor-humo.mjs (host ruta.test, CSP real, 390/1366, con y sin SW), humo_vivo.mjs, /ir en
verificar.json y reintento en verificar_vivo.py. Antes, mostrame la ficha de Playwright y esperá mi OK.
/goal M0 terminada: sw.test.js 4/4 y el humo 100 % en 2 viewports x con/sin SW con 0 popups al propio host, pegados en el
chat; PR mergeado --rebase con checks en verde; verificar_vivo N/N (con /ir 302 y 400) y humo_vivo 100 % en vivo;
continuidad al dia. Ningun test borrado. O BLOQUEADO POR EL DUEÑO. O frena a los 30 turnos.
```

**S2 (M6):**
```text
[encabezado]. Fase M6 (Fase A de la auditoría): solo documentación. Usa lector-haiku para listar cada cifra visible
(pantalla, función, entrada, origen, test) en docs/auditoria/mapa-cifras.md; marca ROJO las que no tienen rango ni etiqueta.
No toques código.
/goal docs/auditoria/mapa-cifras.md cubre el 100 % de las cifras de las 5 pestañas (con el conteo pegado), cada fila con
su test o "SIN TEST", y los ROJO listados como tareas; PR de solo docs mergeado; continuidad al dia. O frena a los 20 turnos.
```

**S3 (M1a + M4b):**
```text
[encabezado]. M1a: "Ver reel" en la fila (fuera del <button>) y arriba de la ficha; link ig_ reconstruido con safeUrl.
Despues M4b en otro PR: gpxViaje y urlTramo en src/nucleo.js + node tools/armar.js. Capturas para mi visto bueno.
/goal Los 2 PR mergeados con checks en verde; tests nuevos vistos en rojo y luego verdes (pegados); humo con "Ver reel" e
"Iniciar viaje" al 100 %; urlTramo nunca con mas de 3 waypoints; verificar_vivo N/N; mi "visto bueno" en el chat. O frena a 30 turnos.
```

**S4 (M1b):**
```text
[encabezado]. M1b en movil/: destino "app" para instagram.com, google.com/maps, maps.app.goo.gl y wa.me con Linking.openURL.
Tests en movil/tests primero. APK por EAS (pedime EXPO_TOKEN si falta) y guiame paso a paso con los 5 toques.
/goal destino.test.ts en verde con la lista completa pegada; PR mergeado; APK compilado con enlace; mi reporte de los
5 toques (Booking, Maps, reel, WhatsApp, GitHub) escrito en el chat. O BLOQUEADO POR EL DUEÑO. O frena a 20 turnos.
```

**S5 (M2):**
```text
[encabezado]. M2: "Para tus fechas" solo con P.ops, debajo de los presupuestos y sin recAuto antes. 3 tests de
recomendar.test.js primero.
/goal Los 3 tests vistos en rojo y luego verdes; humo 100 %; capturas antes y después con mi "visto bueno"; PR mergeado
con checks en verde; verificar_vivo N/N; continuidad al dia. O frena a 20 turnos.
```

**S6 (M3 + M4c):**
```text
[encabezado]. M3: "Buscar precios en internet" + hoja "Pedir disponibilidad" con armarConsulta (mailto y wa.me; la app
no envia nada). M4c en otro worktree: datos/estaciones-patagonia.json desde UNA consulta a OSM con atribucion ODbL.
/goal consultas.test.js (href igual a armarConsulta, sin contacto no hay boton, tope) y el test de estaciones en verde,
pegados; humo con los 2 botones; textos aprobados por mi; los 2 PR mergeados; verificar_vivo N/N. O frena a 30 turnos.
```

**S7 (M4a):**
```text
[encabezado]. M4a solo si elegí Leaflet: vendor/leaflet 1.9.4 fijo, ida y vuelta con colores + patrón punteado,
paradas, estaciones y alojamientos; CSP en worker/sitio.js con redeploy y huella ANTES del merge.
/goal Humo con 2 capas de línea, atribución OSM visible y 0 errores de CSP en 390/1366; /version con la huella del repo;
capturas con y sin cruce a Chile con mi "visto bueno"; PR mergeado; verificar_vivo N/N. O frena a 35 turnos.
```

**S8 (M5 + M8):**
```text
[encabezado]. M5: humo con más de 25 casos, toHaveScreenshot, axe y Lighthouse CI (ficha antes), Firefox y WebKit.
M8: guiame paso a paso para comparar la versión de Cuentas en PC, iPhone, PWA y APK, y para probar el login.
/goal Humo con más de 25 casos x 2 viewports x 3 motores al 100 %; axe 0 serious/critical; Lighthouse con LCP < 2,5 s
y CLS < 0,1; 3 publicaciones seguidas en verde (gh run list pegado); mis 4 capturas de versión iguales a main. O frena a 35 turnos.
```

**S9 (M7):**
```text
[encabezado]. M7: Fase B (auditor.js con peajes, frontera, IPC y monedas cruzadas; las 3 propiedades con fast-check;
corpus tests/fixtures/textos-precio.json) y Fase D (informe de D1 en solo lectura; no borres nada).
/goal Tests nuevos vistos en rojo y luego verdes; lectura de precios ≥ 95 % y 0 horarios o teléfonos tomados como precio;
informe de D1 con conteos; PR mergeado; ningún borrado en D1 sin mi OK escrito. O frena a 30 turnos.
```

**S10 (M9):**
```text
[encabezado]. M9: Fase E (E1, E2, E4 a E10) y pendientes (nosniff en JSON, index.html:1719, oauth_estados,
frame-ancestors); npm audit y Semgrep (ficha antes) en la CI. Una revisión de security-auditor al final.
Si cambia worker/*.js: redeploy y huella antes del merge. En paralelo, documentos de M11 para el abogado.
/goal inyeccion.test.js y la prueba de aislamiento E2 en verde; npm audit 0 altas; Semgrep 0 altas; huella de /version
igual al repo; PR mergeado; verificar_vivo N/N; peor caso diario en pesos aceptado por mí en el chat. O frena a 35 turnos.
```

**S11 (M10 + M12):** encabezado común + «M10 con mis viajes de `dorado.json`, después M12» + el **`/goal` completo** de §1.

## 8. Qué NO hacer

- No borrar el service worker «para que ande»: se arregla cómo trata las redirecciones.
- No sacar `safeUrl()`, `esc()`, `rel="noopener noreferrer"` ni la CSP para destrabar algo.
- No desactivar, saltear ni marcar como `todo` un test que falla para poder mergear.
- No mezclar fases en un PR, ni tener dos PR abiertos sobre `index.html`.
- No editar a mano las regiones `NUCLEO` y `ALMACEN` de `index.html`.
- No instalar nada sin tu pedido y su ficha. No usar Leaflet 2.0 beta ni versiones con menos de 14 días.
- No usar CodeQL (es pago en repos privados), ni Overpass o Nominatim en vivo desde la app, ni descargar teselas de OSM para usar sin conexión.
- No hacer pruebas de carga contra producción, ni enviar mails o WhatsApp de verdad en los tests (solo se lee el `href`).
- No borrar datos de D1 sin un respaldo exportado y tu OK.
- No dar nada por «listo» sin la tabla de evidencia, la CI de `main` en verde y `verificar_vivo.py` N/N.

## Fuentes y lo que no se pudo verificar

**Leído el 3/12/2026:**
- Documentación de Claude Code: https://code.claude.com/docs/en/goal (y, enlazadas desde ahí, `/scheduled-tasks` y `/hooks-guide`).
- Metadatos de GitHub con `gh api repos/<repo>` y `releases/latest`.
- API de Codeberg para CoMaps.
- Sobre CodeQL: docs.github.com («About code scanning») y github.com/security/plans, según el resumen de una búsqueda. El precio exacto conviene confirmarlo en github.com/pricing.

**Sin verificar:**
- Licencias que GitHub no clasificó: MapLibre, OsmAnd, Organic Maps, Valhalla y CoMaps. Las de OsmAnd y CoMaps se toman del plan del 3/12.
- Si Stryker tiene un *runner* propio para `node:test`.
- La licencia de las reglas del registro de Semgrep.
- Qué versión de Playwright cumple hoy los 14 días.
- Que `pwa.test.js` no cubra ya parte de `sw.test.js`: hay que leerlo en M0.

## 9. Correcciones del 3/12/2026 (revision de Opus tras el pedido del dueño)

- **«Probado de verdad» = clic real**, sin instalar nada: `tests/e2e/acciones.py` (Playwright de **Python**, ya instalado) en 390x844 y 1366x768, con host `ruta.test`, con y sin service worker, `/ir` simulado y toda salida externa abortada y anotada. Cada fase pega una linea por boton (`OK <boton> -> <host/ruta> [viewport][sw]`), 0 errores de consola, 0 popups al propio host. Ademas `tests/e2e/botones.py` (cuentas contra la tabla).
- **M0b redefinida:** humo en Python, solo local, hasta que el dueño apruebe la ficha de Playwright de Node para la CI.
- **M3 reducida:** solo renombrar a «Buscar precios en internet» y enlazar «Para tus fechas» con la ficha (el pedido de disponibilidad vive en M1c). El campo de contacto no existia en pantalla: M1c lo crea; el contacto nunca se deduce.
- **Defaults elegidos (cambiables por el dueño):** se suma «Abrir en Gmail web» ademas de `mailto:`; no se agrega «Marcar como reservado» (no fue pedido).
- **Mostrar el ciclo al dueño:** tabla fase / estado / etapa del ciclo / prueba, actualizada en cada entrega.
