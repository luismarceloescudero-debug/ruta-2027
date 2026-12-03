# Ciclo de los repos más estrellados y el que adoptamos

Pedido del dueño (3/12/2026): «usá los repos con más estrellas, copiá su ciclo, pero hacé todo con datos reales y pruebas reales».
Este documento compara el ciclo de cuatro repos con el nuestro (`docs/specs/ciclo-objetivo.md` §2 y §9) y fija el ciclo adoptado.
**No se instaló nada ni se ejecutó ningún script de esos repos**: solo se leyeron archivos de texto.

## 1. Qué se leyó

Clones superficiales (`git clone --depth 1`) en una carpeta temporal fuera del repo. Estrellas y licencia leídas con `gh api repos/<repo>` el 3/12/2026.

| Repo | ★ | Licencia | Commit leído | Qué es |
|---|---|---|---|---|
| github.com/obra/superpowers | 332.085 | MIT | `22f0b46` (3/11/2026) | Plugin de skills: brainstorming, plan, TDD, revisión, cierre |
| github.com/github/spec-kit | 153.648 | MIT | `9a5f602` (3/12/2026) | Desarrollo guiado por spec: constitución, spec, plan, tareas, implementar |
| github.com/Fission-AI/OpenSpec | 76.347 | MIT | `7413e41` (3/12/2026) | Cambios con spec: proponer, aplicar, verificar, archivar |
| github.com/frankbria/ralph-claude-code | 9.742 | MIT | `32cad55` (2/12/2026) | Bucle autónomo con tope de vueltas y detección de salida |

**Atribución (MIT).** Se toman las ideas y se citan nombres de archivos y frases cortas; no se copia código ni texto largo. Cada proyecto es de sus autores y se usa bajo su licencia MIT (ver `LICENSE` en cada repo).

## 2. Qué se encontró de sospechoso

Ninguno de los cuatro tiene nada malicioso a la vista. Lo que conviene saber antes de instalar cualquiera:

- **superpowers**: `hooks/hooks.json` registra un hook `SessionStart` (`startup|clear|compact`) que corre `hooks/session-start` e inyecta en cada sesión el texto de `skills/using-superpowers/SKILL.md` dentro de `<EXTREMELY_IMPORTANT>`. Es por diseño, pero es un hook que escribe en el contexto. `brainstorming/scripts/server.cjs` levanta un servidor local (por defecto `127.0.0.1`). Los scripts `sync-to-codex-plugin.sh` y `package-codex-plugin.sh` hacen `rm -rf` solo sobre sus carpetas temporales.
- **spec-kit**: los comandos leen `.specify/extensions.yml` y le piden al agente que **ejecute** los hooks que figuren ahí (`EXECUTE_COMMAND:`). Es un vector si ese archivo viene de un tercero. `.devcontainer/post-create.sh` usa `eval`, `npm install -g ...@latest` y descarga un instalador con `curl` (solo en el contenedor de desarrollo, no en el uso normal).
- **OpenSpec**: `package.json` tiene `"prepare": "node build.js"` (corre al instalar desde fuente); documenta `curl ... | sh` y `Invoke-WebRequest` para su instalador binario.
- **ralph-claude-code**: `install.sh` copia scripts a `~/.local/bin` y pide editar el `PATH` a mano. Es un bucle que corre Claude sin humano con una lista de herramientas permitidas (`CLAUDE_ALLOWED_TOOLS`); hay `rm -rf` de su carpeta temporal del sandbox y `npm install -g` dentro del sandbox E2B.
- **Sin verificar:** no se leyó cada archivo de cada repo (por ejemplo, tests, `website/` ni `docs-lab/` de OpenSpec). Lo leído fueron los skills, comandos, plantillas, READMEs y los scripts de instalación y de bucle.

## 3. Tabla: fase del repo → fase de nuestro ciclo → qué nos falta copiar

Las etapas numeradas son las de `ciclo-objetivo.md` §2 (1 Investigar … 12 Decidir); P1 a P5 son sus puertas.

| Fase del repo (archivo) | Etapa nuestra | Qué hace el repo | Qué nos falta copiar |
|---|---|---|---|
| superpowers `brainstorming/SKILL.md`: `<HARD-GATE>` | 1 y 2 (Investigar, Estructurar) | No se diseña ni se codea hasta que la persona aprueba un diseño corto | Ya tenemos P3 para lo visible. Falta la puerta **antes** del plan para lo no visible: spec aprobado por el dueño o marcado «sin dudas abiertas». |
| spec-kit `/speckit.specify` + `[NEEDS CLARIFICATION]` | 2 Estructurar | Toda ambigüedad se marca con un rótulo en vez de inventar un supuesto | Rótulo `[DUDA: …]` en cada spec; una fase no pasa a la etapa 3 si queda alguno abierto. |
| spec-kit `constitution-template.md` («Test-First (NON-NEGOTIABLE)») | 2 Estructurar | Principios MUST que después `/speckit.analyze` trata como CRITICAL si se violan | Nuestra «constitución» ya es `CLAUDE.md` + las reglas globales. Falta listarlas con MUST/SHOULD numerados para poder chequear contra ellos. |
| superpowers `writing-plans/SKILL.md` («Task Right-Sizing», pasos «escribí el test que falla», «corrélo y mirá que falla») | 2 → 3 | Plan en tareas chicas; cada paso tiene su comando y el resultado esperado | Cada tarea del spec con **comando y salida esperada**; hoy el criterio medible está por fase, no por tarea. |
| spec-kit `/speckit.tasks` + `/speckit.analyze` (solo lectura, tope de 50 hallazgos) | 2 → 3 | Revisa spec, plan y tareas entre sí antes de implementar: huecos, duplicados, requisitos sin tarea | Un paso de **cobertura**: cada criterio del spec tiene al menos un test y cada test apunta a un criterio. |
| superpowers `test-driven-development/SKILL.md` («NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST», «Verify RED») | 3 Tests primero (P1) | Código antes del test: se borra. Hay que ver el rojo por la razón correcta | **Ya lo tenemos** (P1). Falta la regla de borrar el código escrito antes del test. |
| superpowers `verification-before-completion/SKILL.md` («NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE») | 5, 11 (Probar, Documentar) | Para afirmar algo hay que correr el comando en ese mensaje y leer la salida completa; «debería funcionar» no vale | Nuestro `cierre-con-evidencia` lo cubre. Falta: «regresión = rojo-verde», o sea revertir el arreglo, ver que el test falla y restaurar. |
| superpowers `systematic-debugging/SKILL.md` («3+ Fixes Failed: Question Architecture») | 6 Corregir | Causa raíz antes de arreglar; al tercer arreglo fallido se frena y se cuestiona el diseño | Ya tenemos «2 vueltas, a la tercera se vuelve a 1». Falta la pregunta obligatoria «¿es el diseño?» al frenar. |
| superpowers `subagent-driven-development/SKILL.md` + `task-reviewer-prompt.md` (revisión en 2 etapas: spec y después calidad) y `references/fix-loop.md` (máximo 5 rondas) | 7 Revisar | Un revisor nuevo por tarea, sin heredar contexto; ronda de arreglo = un arreglo + una re-revisión acotada; al llegar al tope se frena | Separar la revisión en **primero «¿cumple el spec?» y después «¿está bien hecho?»**. Tope propio de 3 rondas (no 5). |
| superpowers `finishing-a-development-branch/SKILL.md` («Step 1: Verify Tests») | 9 Publicar | No se ofrece integrar si la suite no está en verde | Ya cubierto por P4. |
| OpenSpec `verify-change` (Completeness, Correctness, Coherence; CRITICAL/WARNING/SUGGESTION) | 7 y 10 | Verifica que cada tarea y cada requisito tengan evidencia en el código; lo no verificable se marca «no verificado» con el motivo | Marcar en la tabla de evidencia lo **«no verificado»** con su motivo, en vez de callarlo. |
| OpenSpec `archive-change` (carpeta `changes/archive/<fecha>-<nombre>`) | 11 Documentar | El cambio terminado se archiva con su fecha y el spec vivo se actualiza | Ya hacemos continuidad y specs fechados. Falta pasar a «histórico» el spec de una fase terminada. |
| ralph `lib/circuit_breaker.sh` (`CB_NO_PROGRESS_THRESHOLD=3`, `CB_SAME_ERROR_THRESHOLD=5`, enfriamiento 30 min) | Freno total | Abre el circuito tras N vueltas sin avance o con el mismo error | Medir «avance» (archivos cambiados, tests nuevos en verde) y frenar a las **3** vueltas sin avance o a la **2.ª** con el mismo error. |
| ralph `ralph_loop.sh` (`MAX_CONSECUTIVE_TEST_LOOPS=3`, `MAX_CONSECUTIVE_DONE_SIGNALS=2`, README: «Dual-condition exit gate») | 12 Decidir | Para salir exige **dos** cosas: indicadores de terminado **y** una señal explícita `EXIT_SIGNAL: true` | Salida con doble condición: puertas medibles en verde **y** la línea «FASE TERMINADA» escrita por quien revisa. Un bucle que solo corre tests sin cambiar código se corta. |
| ralph `MAX_CALLS_PER_HOUR=100` y detección del límite de 5 h | Freno total | Tope de llamadas por hora y espera automática | Ya tenemos `get_usage` (≥ 70 % y ≥ 85 %). Nada que copiar. |
| OpenSpec `apply-change` («si `state: blocked`: pausar la implementación») | 4 Implementar | Si faltan artefactos, no se implementa | Cubierto por «sin spec no hay código». |

Lo que **no** copiamos: la inyección de contexto por hook al abrir la sesión (superpowers), la ejecución de hooks desde un YAML (spec-kit), el bucle sin humano (ralph) y las cinco rondas de arreglo (sobrepasan el tope de 3 que ya usamos).

## 4. Ciclo adoptado

Es nuestro ciclo de `ciclo-objetivo.md` §2 con cinco reglas más duras. No agrega etapas.

### Reglas

1. **Evidencia fresca o no se afirma.** Para decir «funciona», «pasa» o «listo» hay que correr el comando en ese mismo mensaje, leer la salida completa y pegarla. Lo que no se pudo verificar se escribe como «no verificado», con el motivo. *(superpowers: verification-before-completion; OpenSpec: verify-change)*
2. **Rojo visto antes de código y rojo-verde en cada arreglo.** Test que falla por la razón correcta antes de implementar (P1). Para un bug: arreglo, test en verde, se revierte el arreglo, el test **tiene que fallar**, se restaura y vuelve a verde. Código escrito antes del test: se borra. *(superpowers: test-driven-development)*
3. **Revisión en dos etapas, de a un agente.** Primero «¿cumple el spec?» y recién después «¿está bien hecho?» (`code-reviewer`, `security-auditor`, `silent-failure-hunter`, cada uno con el objetivo escrito). Cada hallazgo alto abierto vuelve a la etapa 6. *(superpowers: task-reviewer-prompt; OpenSpec: Correctness y Coherence)*
4. **Tope de 3 intentos por fase y freno medible.** Un intento es una pasada completa de la etapa 4 a la 5. Al **tercero** fallido, o a la **segunda** vez con el mismo error, o a la tercera vuelta sin avance (ningún test nuevo en verde ni archivo cambiado), se frena: se anota «BLOQUEADO POR EL DUEÑO» en `docs/continuidad.md` junto con la pregunta «¿es el diseño?» y se vuelve a la etapa 1. *(superpowers: systematic-debugging y fix-loop; ralph: circuit_breaker)*
5. **Datos reales, pruebas reales, salida con doble condición.** Una fase sale solo si se cumplen **las dos**: (a) todas las puertas P1 a P5 en verde y (b) la línea «FASE TERMINADA» escrita por la persona que revisa, no por quien implementó. *(ralph: dual-condition exit gate)*

### Puertas medibles por etapa

| Etapa | Puerta | Se mide con |
|---|---|---|
| 2 Estructurar | 0 marcas `[DUDA]` abiertas; cada criterio con su comando | `rg "\[DUDA" docs/specs/<fase>.md` sin resultados |
| 3 Tests primero (P1) | Rojo visto por la razón correcta | Salida en rojo pegada en el PR |
| 5 Probar (P2) | Suite en verde, 0 errores de consola, **clic real** | `node --test "tests/js/*.test.js"` y `tests/e2e/acciones.py` |
| 7 Revisar | 0 hallazgos altos abiertos | Resumen de los 3 agentes en el PR |
| 9 Publicar (P4) | Todos los checks en verde | `gh pr checks N --watch` sin tubería |
| 10 Verificar en vivo (P5) | 100 % | `python tools/verificar_vivo.py verificar.json` y `humo_vivo.mjs` |
| 12 Decidir | Doble condición de la regla 5 | Línea en `docs/continuidad.md` |

### Regla de datos reales y pruebas reales

- **Nada se da por probado sin clic real en un navegador.** Es el criterio de `ciclo-objetivo.md` §9: `tests/e2e/acciones.py` en 390x844 y 1366x768, con y sin service worker, una línea por botón (`OK <botón> -> <host/ruta> [viewport][sw]`), 0 errores de consola y 0 popups al propio host. Una prueba de función sin pantalla no alcanza para algo visible.
- **Nada se da por verificado sin datos reales con fuente y fecha.** Cada precio, distancia, horario, teléfono o enlace que aparece en la app o en un spec lleva su fuente (URL o archivo) y la fecha en que se leyó. Un dato sin fuente se marca «sin verificar» y no se usa como ejemplo en pruebas ni en capturas.
- **Los datos de prueba no se hacen pasar por reales.** Si un test usa datos inventados (host `ruta.test`, `/ir` simulado), se rotula como simulado en el nombre del test y en la salida.
- **Lo externo se anota.** Toda salida a un servicio de terceros que se aborta en la prueba queda listada; nada se da por andando por haberla simulado.
- **Los datos personales reales no entran al repo** (regla de `CLAUDE.md`): la verificación real se hace en vivo con `verificar_vivo.py`, no pegando datos del dueño en `docs/`.

## 5. Fichas por si el dueño decide instalar alguno

Formato de `decision-del-dueno`. **No se instaló ninguno.** Antes de instalar: versión fija en copia, `--ignore-scripts`, leer los archivos y anotar en `decisiones.md`.

### superpowers (plugin)

- **Costo:** $0 de licencia. Gasta contexto en cada sesión por el hook `SessionStart`; cada skill cargada suma texto. Cifra de tokens: sin medir.
- **Riesgo:** medio. Un hook escribe en el contexto al abrir, limpiar y compactar. Se superpone con nuestras skills (`spec-primero`, `cierre-con-evidencia`, `tdd`, `karpathy-guidelines`); dos conjuntos de reglas pueden contradecirse.
- **Prueba de 1 día:** instalar en una copia o perfil aparte, correr una tarea chica ya hecha y comparar contra el ciclo actual: ¿encontró algo que el nuestro no? Medir el contexto usado al arrancar.
- **Salida:** si no aporta nada que no tengamos o si pisa nuestras reglas en el primer día, se desinstala.
- **Deshacer:** desinstalar el plugin y borrar su caché; no toca el repo.
- **Recomendación:** no instalar. Con la tabla de §3 ya tenemos lo útil.

### spec-kit (herramienta de línea de comandos)

- **Costo:** $0. Pide Python y crea `.specify/` y comandos dentro del repo. El método exacto de instalación: sin verificar.
- **Riesgo:** medio. Agrega carpetas y plantillas propias que chocan con `docs/specs/`. Los hooks de `.specify/extensions.yml` ejecutan comandos.
- **Prueba de 1 día:** inicializar en un repo descartable, no en `ruta-2027`, y escribir un spec de una función chica.
- **Salida:** si el spec generado no es mejor que el de `spec-primero`, se descarta.
- **Deshacer:** borrar el repo descartable y desinstalar la herramienta.
- **Recomendación:** no instalar. Copiar solo `[NEEDS CLARIFICATION]` y el paso de cobertura.

### OpenSpec (herramienta de línea de comandos)

- **Costo:** $0; requiere Node (el README pide 22.20 o más nuevo, a confirmar). Es lo más parecido a nuestro flujo por cambio.
- **Riesgo:** bajo a medio. Crea `openspec/` y skills en el repo; si se compila desde fuente corre `prepare`.
- **Prueba de 1 día:** versión fija, `--ignore-scripts`, en un repo descartable; proponer, aplicar y verificar un cambio chico.
- **Salida:** si duplica `docs/specs/` y `continuidad.md` sin ganar nada, se descarta.
- **Deshacer:** desinstalar y borrar `openspec/`.
- **Recomendación:** no instalar por ahora; se toma la idea de `verify-change`.

### ralph-claude-code (bucle autónomo)

- **Costo:** $0 de licencia, pero **gasta límite de uso sin parar**: cada vuelta es una llamada (tope por defecto 100 por hora). Choca con las reglas de ahorro del dueño.
- **Riesgo:** alto. Corre Claude sin humano; son scripts de bash (en Windows hace falta Git Bash o WSL), con una lista de herramientas permitidas que habría que revisar línea por línea.
- **Prueba de 1 día:** solo con `--sandbox docker` y un tope de 3 vueltas, en un repo descartable.
- **Salida:** cualquier cambio fuera de la carpeta de prueba o un gasto de uso ≥ 70 % en 5 h.
- **Deshacer:** `uninstall.sh` (a revisar antes de correrlo) y borrar `~/.local/bin/ralph*`.
- **Recomendación:** no instalar. Se copia solo el tope y la doble condición de salida a mano.

## 6. Lo que queda sin verificar

- Si estas reglas bajan de verdad los errores: se mide en las próximas 3 fases (intentos usados por fase y hallazgos altos en la etapa 7).
- La cifra de 3 intentos es una propuesta; los repos usan 3 (`systematic-debugging`, `CB_NO_PROGRESS_THRESHOLD`) y 5 (`fix-loop.md`).
- El número de estrellas cambia día a día; las cifras son del 3/12/2026.
