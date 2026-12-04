# M9 — Seguridad (Fase E de `auditoria-3-12-plan.md`)

Fecha: 4/12/2026. Rama `fase/m9-seguridad`. Fuente de los criterios: `docs/specs/auditoria-3-12-plan.md` (tabla E1 a E10)
y `docs/specs/ciclo-objetivo.md` (fila M9 y fila de Seguridad de la tabla de pruebas).

## Objetivo y criterio de éxito

- Cerrar los 4 pendientes chicos de la auditoría 2/12 con un test que falle antes del arreglo.
- `tests/js/inyeccion.test.js` (E4) y la prueba de aislamiento entre dos códigos (E2) en verde.
- `npm audit` con 0 altas y Semgrep con 0 hallazgos, los dos en la CI (job «Seguridad»).
- Huella de `/version` igual al repo y `verificar_vivo.py verificar.json` N/N después de publicar.

## Invariantes (tests)

| Invariante | Test |
|---|---|
| Toda respuesta JSON del Worker lleva `x-content-type-options: nosniff` | `seguridad-m9.test.js` + chequeo en vivo |
| Solo el mismo sitio puede meter la app en un iframe (ni `localhost`) | `seguridad-m9.test.js`, `worker.test.js` + chequeo en vivo |
| Llenar `oauth_estados` no bloquea el ingreso y la tabla no pasa de 500 | `seguridad-m9.test.js`, `login.test.js` (T30) |
| Los resultados de Firecrawl (camino de Claude) pasan por `safeUrl()` | `seguridad-m9.test.js` |
| Un código no ve, no pisa ni borra los datos de otro aunque el id sea igual | `seguridad-m9.test.js` (E2) |
| Texto envenenado no cambia enlaces, contactos ni veredicto | `inyeccion.test.js` (E4) |
| Las reglas de Semgrep detectan sus casos y el código da 0 hallazgos | job «Seguridad» + `tools/semgrep_casos.py` |

## Lo que se hizo

1. **`nosniff` en JSON:** `resp()` de `worker/comun.js` suma la cabecera (todas las rutas `/api/*` y `/version`).
2. **`frame-ancestors 'self'`:** se sacaron `http://localhost:*` y `http://127.0.0.1:*`. Cualquier página local (un
   servidor de desarrollo cualquiera o algo malicioso en la PC) podía enmarcar la app en vivo. Consecuencia: la vista
   **web** de Expo (`movil/src/Web.web.tsx`, solo para desarrollo) ya no muestra el sitio en vivo; el APK usa WebView y no cambia.
3. **`oauth_estados`:** con 500 estados vivos ya no responde 429. Descarta los que vencen primero y deja entrar.
   Antes, 17 redes distintas (30 ingresos por red y por día) bloqueaban el login de todos durante 10 minutos.
   Ahora, para tirar el ingreso de alguien hay que crear 500 estados en el minuto que tarda en volver de GitHub (con IPv6
   cada /64 cuenta como una red, así que es posible pero unas 14 veces más caro que antes; el dueño igual entra con su código).
4. **El viejo `index.html:1719` (hoy `webBuscar`, camino de Firecrawl dentro de Claude):** los enlaces pasan por `safeUrl()`
   como en el camino del Worker. Antes se guardaba `String(x.url)` crudo (por ejemplo `https://intranet/admin` o con comillas).
5. **CI:** job «Seguridad (npm audit y Semgrep)» en `tests.yml`. `npm audit --audit-level=high`. Semgrep CE 1.186.0
   (18/11/2026, LGPL-2.1, versión fija) solo con las reglas propias de `.semgrep/reglas.yml`, sin registro ni métricas
   (`--metrics=off`): `eval`/`new Function`, HTML crudo (`document.write`, `insertAdjacentHTML`, `outerHTML`), `fetch` del
   Worker a una dirección que sale del pedido (SSRF) y `Math.random` en el Worker. Cada regla tiene casos en `.semgrep/pruebas/`. `setTimeout("...")` se detecta solo con el texto escrito ahí mismo, no guardado en una variable.
   El HTML sin `esc()` lo siguen cubriendo los tests de node (una regla de Semgrep sobre el HTML minificado daba mucho ruido).
6. **`verificar_vivo.py`:** acepta `cabecera_no_contiene`; dos chequeos nuevos en `verificar.json` (28 en total).

**Ficha de Semgrep (regla del dueño «instalar de terceros»):** fuente github.com/semgrep/semgrep (ficha R6 de
`ciclo-objetivo.md`), LGPL-2.1, US$ 0. Se instala SOLO en la CI con `pip install semgrep==1.186.0`, nunca en la PC ni en la
app. Prueba: el job de este PR. Salida: borrar el job y `.semgrep/`. No baja reglas de terceros (las de su registro tienen
otra licencia).

## E1 a E10: estado

| # | Qué | Resultado | Queda |
|---|---|---|---|
| E1 | Código de sincronización como credencial | Revisado. El código vive en `localStorage`; no vence ni se revoca. La sesión de GitHub sí vence (90 días sin uso, 400 máximo) y se cierra con «salir de todas». | **Plan, sin código:** para rotar un código hoy hay que crear otro y volver a guardar los datos. La rotación sin copiar datos necesita separar «id estable» de «código» en D1 (cambio de esquema). Queda para después del viaje real; mientras, el código solo lo tienen los habilitados en `IA_USUARIOS`. |
| E2 | Aislamiento entre usuarios en D1 | **Hecho:** test permanente con dos códigos y el mismo id de documento. Todas las consultas de `datos.js` filtran por `u`; la clave primaria es `(u, id)`. | — |
| E3 | Login en vivo en 4 plataformas | Fuera de M9 (es M8, prueba del dueño). | Dueño |
| E4 | Inyección de instrucciones | **Hecho:** `inyeccion.test.js` (6 casos). Los enlaces del buscador salen del resultado y no del texto; contactos solo del guardado; el veredicto sale de los números; el detalle de la IA se sanea; todo texto va por `esc()`. | — |
| E5 | Redirecciones y SSRF | **Revisado:** `/ir` con lista cerrada (sin cambios). Todos los `fetch` del Worker van a hosts fijos, menos dos: `ref.js` (lista fija de fuentes oficiales) y el chequeo diario «enlaces» de `salud.js`, que hace `HEAD` a hasta 15 enlaces https que devolvió el **buscador** (no el usuario directamente) en los últimos 3 días. Riesgo bajo (sale de Cloudflare, sin cuerpo). Semgrep vigila desde ahora que ningún `fetch` use datos del pedido, con dos límites: sigue los datos solo dentro de una misma función (Semgrep CE) y reconoce el pedido solo si se llama `req` o `url`, como en todo el Worker. | `data:` en el APK: no verificado en el WebView (no hay APK nuevo en M9). |
| E6 | CSP y cabeceras | **Hecho** `nosniff` y `frame-ancestors`. `img-src https:` sigue amplio a propósito: lo usan las teselas del mapa; acotarlo a `tile.openstreetmap.org` es una idea abierta de M4a. | Calificación de Mozilla Observatory: **no verificada** (es una web externa; la puede correr el dueño en observatory.mozilla.org). |
| E7 | Cadena de suministro | **Hecho:** `npm audit` 0 (también en la CI desde ahora). Los 5 workflows tienen `permissions: contents: read`; solo `publicar.yml` suma `id-token: write` y corre en `push` a `main` o a mano (`workflow_dispatch`); el Worker igual exige la ref `main`. Las acciones están fijadas por SHA. Los PR desde forks no reciben secretos (regla de GitHub para `pull_request`). Dependabot ya abre PR (el 70 sigue abierto). | **Dueño:** el token de Cloudflare vence el 20/11/2027 (anotarlo en el calendario). El APK lo firma EAS con la keystore guardada en Expo: si se pierde la cuenta de Expo, se pierde la firma. |
| E8 | Gasto y abuso | Ver «Peor caso diario» abajo. | **Dueño:** aceptar el número y configurar la alerta de facturación de Cloudflare (si el plan es pago). |
| E9 | Privacidad en registros | `auditoria` guarda consulta, destino y enlaces 90 días; `salud` 60; `ia_uso` 30 (con el `u`, que es un hash, y la IP solo como hash). Ningún código ni token en claro. `wrangler.toml` no prende `[observability]`. | Pasar estas retenciones a la política de privacidad (M11, documentos para el abogado). |
| E10 | Respaldos y borrado | Hoy el usuario puede exportar (respaldo JSON) y borrar documento por documento. **No existe** «borrar mi cuenta entera» (todos los documentos, vínculo de GitHub y sesiones). | Pendiente: ruta `DELETE /api/cuenta` con su test. No se hizo en M9 para no abrir un cambio de datos sin spec propio. |

## Peor caso diario (E8)

Topes del código: IA 30 por código y por día, web 60 por código, rutas 100 por usuario, escrituras 1000 por red.
Solo los códigos de `IA_USUARIOS` (o la sesión de GitHub vinculada a uno de ellos) usan IA, web y rutas.

- **IA (lo único que se paga):** 30 pedidos × (hasta ~20.000 tokens de entrada + 8.000 de salida) por código.
  Con el precio publicado de `deepseek-chat` (US$ 0,28 por millón de entrada y US$ 0,42 por millón de salida,
  **precio a confirmar por el dueño en platform.deepseek.com**): unos **US$ 0,27 por código por día**.
  Con un dólar de $ 1.500, unos **$ 400 por código por día**; con 3 códigos habilitados, unos $ 1.200.
  DeepSeek es saldo prepago: el gasto nunca pasa de lo cargado.
- **Web (Tavily sin clave o plan gratis), rutas (OpenRouteService gratis) y Cloudflare (plan gratis):** al pasar el
  cupo gratis, los pedidos fallan; no se cobran. Si el plan de Cloudflare es pago, hace falta la alerta de facturación.

**Lo decide el dueño:** si acepta ese peor caso. No verificado: el precio actual de DeepSeek y cuántos códigos hay en `IA_USUARIOS`.

## Fuera de M9 (abierto)

De la revisión de `security-auditor` (nada bloqueaba el merge):
- **Media, ya existía:** `usoHoy` escribe en D1 antes de rechazar; muchos `GET /auth/github/login` podrían gastar las
  100.000 escrituras diarias del plan gratis de D1. Arreglo: el limitador de pedidos de Workers antes de tocar D1.
- **Baja:** el tope `auth:` podría agrupar IPv6 por /48 en vez de /64.
- **Baja:** `pip install semgrep==1.186.0` fija Semgrep pero no sus dependencias; pasar a un archivo con hashes
  (`--require-hashes`). El job no tiene secretos ni permisos de escritura.
- **Info:** las respuestas de texto fijo de `sitio.js` («enlace no permitido», «no autorizado») no llevan `nosniff`; no reflejan nada del usuario.

- Filas corruptas de D1 que `datosListar` saltea sin aviso; candidatos de IA duplicados al reintentar; reintento de
  `verificar_vivo.py` ante un timeout suelto (ya reintenta 3 veces).
- e2e `reporte.py --caso armar` («4 llamadas justas»): fallaba al azar (3 de 7 corridas) según qué respuesta llegaba
  primero. Se arregló en este PR haciendo que la respuesta de Confort llegue 1,5 s después; las aserciones no cambian.
