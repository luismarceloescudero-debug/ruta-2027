# Login con GitHub + cookie de sesión («recordar este dispositivo»)

Estado: **spec del 27/11/2026. SIN código de la app.** Decisión del dueño (27/11): combinar (1) cookie segura puesta por el
Worker y (3) «Entrar con GitHub», dejando el código de 26 letras como **llave de rescate**. El QR de un solo uso queda para después.
Falta: visto bueno del dueño a este spec y la ficha `decision-del-dueno` (sección 12) antes de cualquier fase de código.

## 0. En simple (para el dueño)

Hoy tu código de 26 letras es **usuario y contraseña a la vez**, y vive solo en `localStorage` del navegador. Si el navegador
lo borra (limpiás datos, Safari lo expira, cambiás de celular, abrís la app desde otra dirección), la app te pide «asociar el
dispositivo» otra vez, y para eso tenés que tener el código a mano y copiarlo (y al copiarlo se puede filtrar).

La idea nueva, con una comparación: hoy andás con **la llave de tu casa en el bolsillo** (el código). Si la perdés, no entrás.
Con esto la casa te **reconoce la cara** (GitHub dice «sí, es Marcelo») y te da un **pase de visitante que dura 400 días** (la
cookie). La llave de casa queda guardada en un cajón por si el reconocimiento falla (el código = rescate).

## 1. Objetivo y criterio de éxito (medible)

Objetivo: que el dueño no tenga que pegar su código en cada dispositivo ni después de que el navegador pierda `localStorage`,
sin debilitar la seguridad de los datos.

| # | Criterio | Cómo se mide |
|---|---|---|
| C1 | **Cero pedidos de «asociar dispositivo»** tras vaciar `localStorage` mientras la cookie viva | e2e (Playwright, Worker de prueba): iniciar sesión → `localStorage.clear()` → recargar → `GET /api/datos` = 200 y no aparece el formulario «Usar código» |
| C2 | **Dispositivo nuevo entra solo con GitHub**: contexto de navegador vacío → «Entrar con GitHub» → ve sus datos | e2e con GitHub simulado; ≤ 3 toques y 0 veces el código |
| C3 | **0 regresiones con el código actual**: el header `Authorization: Clave …` sigue igual (web, APK, tests) | los 214 tests actuales pasan **sin editarlos** + test explícito «código viejo sigue andando» |
| C4 | Los datos son **los mismos**: tras vincular, `GET /api/datos` con cookie devuelve exactamente los mismos docs que con el código | test: mismo `u` (hash del código) por ambas vías |
| C5 | **0 secretos** (client secret, ids permitidos, tokens, cookies) en `index.html`, el repo o los logs | test que busca patrones en `index.html`/`worker.js` + revisión de `console`/`resp()` |
| C6 | La cookie sale con `HttpOnly; Secure; Path=/; SameSite=Lax`, prefijo `__Host-`, `Max-Age` ≤ 400 días | test sobre el header `Set-Cookie` |
| C7 | Costo de autenticar por cookie: **1 lectura de D1 por pedido**, sin servicios pagos nuevos (US$ 0) | test que cuenta consultas + ficha de decisión |

## 2. Qué existe hoy (no duplicar)

- `worker/worker.js:53-59`: `claveValida` = `/^[A-Z2-7]{26}$/`; `usuario(req)` lee `Authorization: Clave …` y devuelve
  `u = SHA-256("ruta2027:"+código)` en hexa. **Todo** se guarda bajo `u`: `docs(u,id,data)`, `ia_uso`, `auditoria`, `IA_USUARIOS`
  (lista de `u` permitidos para IA/web).
- `api()` (`worker.js:223`): `/api/estado` y `/api/salud` aceptan visitante sin clave; el resto exige `u` (si no, 401 `sin_clave`).
- `index.html:530-559`: `CLAVE_K="ruta2027_clave"`, `claveGuardada()`, `apiFetch` (manda el header en cada pedido),
  `fueraDeClaude()` (si no hay clave guardada, la app queda sin sincronizar), `syncHTML`/`activarClave`/`bindRespaldo`
  («Tus dispositivos»: crear código / usar código / dejar de sincronizar). `claveGuardada()` también decide si se muestran la IA,
  la búsqueda web y las recomendaciones (`recPuede`, `puedeWeb`, líneas ~908, ~979, ~1252, ~1556).
- `movil/` (APK) es un WebView del mismo sitio (`Web.tsx`, `SITIO = https://ruta-2027.mescudero.workers.dev`): comparte el
  origen, así que cookie y código funcionan igual que en el navegador.
- CSP (`cspPara`): `connect-src 'self' …`, `form-action 'self'`, `frame-ancestors 'self' localhost`. El login es una **navegación
  de la ventana** (no un fetch ni un formulario), así que la CSP no cambia.
- Tests del Worker: `tests/js/worker.test.js` (D1 falsa `dbFalsa()`, `pedir(w, env, ruta, {clave})`, `cargarWorker()`).
- Cron `17 8 * * *` (`correrChequeos`) ya purga tablas viejas: se le suma la purga de sesiones.

## 3. Supuestos y dudas (Karpathy 1)

- Supuesto: un solo dueño (hoy 1 usuario real). La lista de permitidos admite varios ids por si se suma alguien.
- Supuesto: GitHub OAuth Apps admite PKCE (`code_challenge`, S256) — anunciado en 2025. **No verificado en vivo**: en la fase del
  Worker se confirma con la doc de GitHub. Si no lo aceptara, la defensa contra robo del `code` queda en `state` + cookie de
  nonce + `client_secret` (suficiente para un cliente confidencial) y se deja PKCE apagado con un test que lo documente.
- Supuesto: Safari/iOS borra `localStorage` de sitios sin uso a los 7 días (ITP), pero **no** cookies `HttpOnly` puestas por el
  servidor en contexto propio. Es justo el síntoma del dueño. **No verificado en un iPhone real**: lo confirma el dueño (§13).
- Duda para la fase de cliente: WebView del APK y PWA instalada en iOS tienen su propio almacén de cookies; el primer ingreso
  se hace **dentro** de cada una. GitHub podría pedir verificación extra en un WebView. Si falla en el APK, ahí se usa el código.

## 4. Flujo OAuth de GitHub en el Worker (paso a paso)

Rutas nuevas (todas bajo `/auth/`, atendidas **antes** de la caída a `index.html`; el Service Worker no las cachea):

| Ruta | Método | Para qué |
|---|---|---|
| `/auth/github/login` | GET | empieza el ingreso |
| `/auth/github/callback` | GET | vuelve GitHub; crea la sesión |
| `/auth/vincular` | POST | vinculación **única** (sección 6) |
| `/auth/sesion` | GET | «¿tengo sesión? ¿vinculada?» (sin datos personales) |
| `/auth/salir` | POST | cierra **esta** sesión |
| `/auth/salir-todas` | POST | cierra todas las sesiones de ese usuario |

### 4.1 `GET /auth/github/login`

1. Si falta `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` o `LOGIN_GITHUB="no"` → `503 {code:"login_no_configurado"}` (HTML mínimo
   si es navegación: vuelve a `/?login=config`).
2. Tope por red: `usoHoy(env, "auth:"+hash(red /64))` > `AUTH_TOPE_DIA` (30) → `429` (reutiliza `redIP` y la tabla `ia_uso`).
3. Genera `state` (32 bytes aleatorios, base64url), `verifier` (PKCE, 32 bytes) y `nonce` (32 bytes).
4. Guarda en D1 `oauth_estados(sh = SHA-256(state), verif, nh = SHA-256(nonce), vence = ahora + 10 min)`. Nunca guarda `state` en claro.
5. Responde `302` a `https://github.com/login/oauth/authorize` con `client_id`, `redirect_uri` **fijo**
   (`https://ruta-2027.mescudero.workers.dev/auth/github/callback`, nunca tomado del pedido), `state`, `code_challenge`
   (S256 del verifier), `code_challenge_method=S256`, **sin `scope`** (solo identidad pública; no pedimos email ni repos) y
   `allow_signup=false`.
6. Pone la cookie `__Host-r27_o=<nonce>; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600` (liga el inicio con **este** navegador:
   evita que alguien te haga entrar a la cuenta de otro, «login CSRF»). Lax es necesario: el regreso desde github.com es una
   navegación de primer nivel.

### 4.2 `GET /auth/github/callback?code&state` (o `?error`)

Cada falla = `302` a `/?login=<código>` (nunca se refleja texto de GitHub ni del pedido) y **borra** la cookie de nonce:

1. `error` presente (el dueño apretó «Cancelar») → `cancelado`.
2. `state` y `code` obligatorios, largo acotado; si no → `estado_invalido`.
3. **Consumo único**: `DELETE FROM oauth_estados WHERE sh = ? AND vence > ? RETURNING verif, nh`. Sin fila (inventado, vencido o ya
   usado = **replay**) → `estado_invalido`. Después de este punto el `state` ya no sirve nunca más.
4. La cookie `__Host-r27_o` tiene que existir y su SHA-256 = `nh`, si no → `estado_invalido`.
5. Intercambio: `POST https://github.com/login/oauth/access_token` (Accept JSON, `client_id`, `client_secret`, `code`,
   `redirect_uri`, `code_verifier`), `AbortSignal.timeout(10000)`. Timeout / red / 5xx → `github_caido`. Respuesta con
   `error` (code ya usado o vencido) o sin `access_token` → `estado_invalido`.
6. Lectura de identidad: `GET https://api.github.com/user` con `Authorization: Bearer <token>` (timeout 10 s). Se toma **solo
   `id` numérico** (entero positivo, `Number.isSafeInteger`). **Nunca** `login`, nombre, email ni avatar: el `login` se puede
   cambiar y reasignar a otra persona; el `id` no. El token de GitHub se descarta en seguida: **no se guarda en ningún lado**.
7. `id` ∉ `GITHUB_PERMITIDOS` → `no_permitido` (no se crea nada; no se dice si el id existe en alguna lista).
8. Busca `vinculos(gh)`:
   - **hay vínculo** → `u` = el del vínculo → crea sesión **completa**.
   - **no hay** → crea sesión **pendiente** (`u = NULL`): solo sirve para `/auth/vincular`, `/auth/sesion` y `/auth/salir`.
9. Crea sesión (sección 7), pone la cookie de sesión, borra la de nonce y `302` a `/` (a `/?login=vincular` si quedó pendiente).

Errores en pantalla (textos fijos en la app, por `esc()`): `cancelado` «Cancelaste el ingreso», `estado_invalido` «El ingreso venció
o ya se usó, probá de nuevo», `no_permitido` «Esa cuenta de GitHub no tiene acceso», `github_caido` «GitHub no responde ahora.
Podés entrar con tu código», `config` «El ingreso con GitHub todavía no está activado».

## 5. Lista de permitidos (por id numérico)

- Secreto del Worker `GITHUB_PERMITIDOS`: ids numéricos de GitHub separados por coma (mismo estilo que `IA_USUARIOS` y la función
  `permitidos(env)`, con su propio parser: solo `^\d{1,12}$`; cualquier otra cosa se ignora).
- **Sin lista (o vacía) = nadie entra** (cerrado por defecto, igual que la IA).
- Se revisa en **dos** momentos: en el callback y **en cada pedido con cookie** (en memoria, sin costo). Sacar un id de la lista
  mata sus sesiones al instante, aunque sigan en D1 (el cron las limpia después).

## 6. Vinculación única (para que los datos sigan siendo los mismos)

Problema: los datos están bajo `u = hash(código)`. GitHub no conoce ese código. Hay que unir `github_id → u` **una sola vez**.

1. El dueño entra con GitHub por primera vez → sesión **pendiente** → la app muestra «Pegá tu código actual una sola vez».
2. La app (que ya tiene el código en `localStorage`, o lo pega el dueño) muestra primero cuántos lugares y viajes tiene ese código
   (con `GET /api/datos` y el header, camino que ya existe) y pide confirmar. Evita vincular un código con un error de tipeo (daría
   una cuenta vacía).
3. `POST /auth/vincular` con `Authorization: Clave <código>` + cookie de sesión pendiente + cabecera anti-CSRF (§8). El Worker:
   `claveValida` → `u`; verifica que la sesión sea pendiente y de un `gh` permitido; hace
   `INSERT INTO vinculos (gh, u, creado) VALUES (?, ?, ?)` con `gh` **PRIMARY KEY** y `u` **UNIQUE** (lo garantiza la base, no el
   código: sin carreras).
4. Éxito → la sesión pasa a completa (`UPDATE sesiones SET u = ?`) y se **rota el token** (§7). Responde `{ok:true}`.
5. **Una sola vez**: si `gh` ya tiene vínculo → `409 {code:"ya_vinculado"}`; si `u` ya está vinculado a otro `gh` →
   `409 {code:"codigo_ya_vinculado"}`. Cambiar un vínculo (cuenta nueva de GitHub, código nuevo) **no** se hace desde la app:
   lo hace el dueño con un `DELETE` en D1, a mano, a propósito (es una operación rara y sensible).
6. Tope de intentos de vincular: 10 por día por red (`usoHoy`), para que nadie pruebe códigos.

**Si GitHub falla** (caído, bloqueado, cuenta suspendida): nada se rompe. El header `Authorization: Clave …` sigue siendo
aceptado exactamente igual que hoy (§9). La app siempre deja a la vista «Entrar con mi código».

## 7. Cookie de sesión

- **Token**: 32 bytes aleatorios (`crypto.getRandomValues`), base64url. En D1 se guarda solo `SHA-256(token)`: si alguien lee la
  tabla, no puede armar una cookie. (Elegido sobre HMAC: se puede **revocar** una sesión borrando una fila.)
- **Cookie**: `__Host-r27_s=<token>; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=34560000` (400 días: el máximo que aceptan los
  navegadores actuales). `__Host-` obliga a `Secure`, `Path=/` y **sin `Domain`**: ningún subdominio puede pisarla.
- **¿Por qué Lax y no Strict?** El pase se usa en pedidos del mismo sitio (`fetch` a `/api/*`), donde Strict también serviría; pero
  Lax no cambia la seguridad real porque las escrituras exigen además el chequeo de §8, y Strict puede hacer que la **primera**
  carga desde un enlace (WhatsApp, mail) se vea «sin sesión». Se documenta y se deja Lax.
- **Tabla** `sesiones(th TEXT PK, gh INTEGER NOT NULL, u TEXT, creada INTEGER, ultimo INTEGER, vence INTEGER)`.
- **Vencimiento**: `vence = ahora + 90 días de inactividad`, hasta un tope absoluto de 400 días desde `creada`. Al usarla se
  extiende (deslizante) **como máximo una vez por día** (evita una escritura a D1 por pedido).
- **Rotación**: al vincular, y cada 30 días de uso, se emite un token nuevo y la cookie nueva; el token viejo queda válido 2 minutos
  (para dos pestañas que pidan a la vez) y luego se borra. Un token robado y ya rotado deja de servir.
- **Cierre de sesión**: `POST /auth/salir` borra la fila y devuelve la cookie con `Max-Age=0`. `POST /auth/salir-todas` borra todas las
  filas del mismo `gh` (botón «Cerrar sesión en todos mis dispositivos»). Revocar = borrar fila; el token ya no vale **en el
  acto**. Tope de 10 sesiones por `gh`: al crear la 11ª se borra la más vieja.
- **Interruptores de emergencia**: `LOGIN_GITHUB="no"` apaga login **y** aceptación de cookies (vuelve a ser solo código);
  `DELETE FROM sesiones` corta todo; sacar el id de `GITHUB_PERMITIDOS` corta a esa persona.

### 7.1 Cómo `usuario(req)` acepta cookie **o** header «Clave» sin romper nada

Orden fijo y simple:

1. Si hay `Authorization: Clave <código válido>` → **igual que hoy** (devuelve `u`). El header **gana** sobre la cookie.
2. Si no, y `LOGIN_GITHUB !== "no"`, y hay cookie `__Host-r27_s` → busca `sesiones` por `SHA-256(token)`; válida si existe,
   `vence > ahora`, `u` no es NULL y su `gh` sigue en `GITHUB_PERMITIDOS` → devuelve `u`.
3. Si no → `null` (los endpoints que hoy dan 401 `sin_clave` siguen igual).

La función pasa a `usuario(req, env)` (necesita D1) y devuelve `u` como hoy: **`api()`, `IA_USUARIOS`, `docs`, `ia_uso` no cambian**,
porque el `u` es el mismo hash. Una sesión **pendiente** (sin `u`) en `/api/datos` etc. da `401 {code:"sin_vinculo"}`.
`/api/estado` suma `{via:"cookie"|"clave"}` y `{sesion:true}` sin quitar nada de lo que ya devuelve (`ia`, `id`).

## 8. CSRF, CORS, CSP y XSS

- **CSRF** (solo importa para pedidos que llegan con cookie; con header «Clave» no hay problema porque el navegador no lo manda solo):
  cualquier `POST/PUT/DELETE` autenticado por cookie debe cumplir las **tres**:
  (a) cabecera propia `x-r27: 1` (no es «simple» → un formulario de otro sitio no puede mandarla y un `fetch` de otro sitio
  dispara un preflight que el Worker **no** autoriza);
  (b) si viene `Origin`, igual al origen del Worker (`new URL(req.url).origin`);
  (c) si viene `Sec-Fetch-Site`, es `same-origin` o `none`. Si falla algo → `403 {code:"csrf"}`.
  Además `SameSite=Lax` frena el envío de la cookie en `POST` entre sitios. Tres capas a propósito.
- **GET con cookie**: solo lecturas JSON con `cache-control: no-store`; sin CORS, otro sitio no puede leer la respuesta.
- **CORS**: el Worker **no** manda `Access-Control-Allow-*` nunca (hoy tampoco). Se agrega un test que lo exige para `/api/*` y `/auth/*`.
  El `OPTIONS` no se maneja (cae al 405 actual).
- **CSP**: no cambia (el login es una navegación). El test existente de CSP sigue pasando; se agrega uno que exige que
  `script-src` siga sin `unsafe-inline` ni `unsafe-eval`, que es lo que sostiene a XSS afuera.
- **¿Por qué XSS no puede leer la cookie?** Es `HttpOnly`: `document.cookie` y cualquier script **no la ven**. Un XSS todavía podría
  *usar* la sesión (mandar pedidos desde la página), por eso siguen el `esc()` en todo `innerHTML`, `safeUrl()` en los enlaces y la
  CSP por hash. Lo que mejora respecto de hoy: un XSS hoy puede **robar el código** de `localStorage` y usarlo desde cualquier lado
  para siempre; con la cookie, solo puede actuar mientras la víctima tiene la página abierta, y el código ya no hace falta
  guardarlo (§10). Mejora real, no perfección.
- **Redirección abierta**: el único destino posible después del login es `/` (o `/?login=…`). Nada de `?volver=` libre.
- **Cabeceras**: las respuestas de `/auth/*` llevan `cache-control: no-store`, `referrer-policy: no-referrer` y
  `x-content-type-options: nosniff`.
- **Logs**: no se escribe ni `code`, ni `state`, ni token, ni cookie en ningún `console.*` ni en la respuesta.

## 9. Compatibilidad (invariante principal)

- El header `Authorization: Clave …` queda **intacto** (web vieja, APK viejo, los 214 tests, `tools/verificar_vivo.py`).
- Sin las variables de GitHub cargadas, el Worker nuevo se comporta **igual que el actual** salvo por las rutas `/auth/*`, que
  responden `config`. Por eso se puede desplegar y mergear **antes** de que el dueño cree la OAuth App.
- Las tablas nuevas son **aditivas** (`CREATE TABLE IF NOT EXISTS`): desplegar el Worker viejo encima no las rompe.

## 10. Cliente (`index.html`)

- `apiFetch`: sigue mandando el header **solo si hay código en `localStorage`**; con sesión por cookie no manda header, pone
  `x-r27: 1` y deja el `fetch` en `credentials: "same-origin"` (el valor por omisión para el mismo origen: se escribe explícito).
- Nueva `haySesion()` = hay código guardado **o** el Worker dijo `sesion:true` en el arranque (`GET /auth/sesion`, una vez, con
  pista de `localStorage` `ruta2027_sesion=1` **que no es credencial** y solo evita el parpadeo). Todos los usos de
  `claveGuardada()` que significan «¿está sincronizado?» pasan a `haySesion()`; los que necesitan el código (mostrarlo) no.
- «Tus dispositivos» (`syncHTML`): botón **Entrar con GitHub** (un `<a href="/auth/github/login">`, navegación de la ventana),
  «Entrar con mi código» (lo de hoy, queda), estado «Sesión iniciada en este dispositivo», «Cerrar sesión» y «Cerrar sesión en
  todos». Una vez vinculado, la app **recomienda** guardar el código en un gestor de contraseñas y deja de ser obligatorio tenerlo en
  `localStorage`.
- Todo texto que sale del Worker (códigos de error) se traduce con un mapa fijo y pasa por `esc()`; ningún enlace nuevo sale de datos.

## 11. Invariantes y tests (deben FALLAR antes del código)

Archivo nuevo `tests/js/login.test.js` (D1 falsa con `sesiones`, `vinculos`, `oauth_estados`; `fetch` falso de GitHub). Ningún test
toca la red real ni un secreto real.

| # | Test | Falla hoy porque… |
|---|---|---|
| T1 | cookie de sesión **sin** fila en D1 → `401` en `/api/datos` | no existe soporte de cookie |
| T2 | cookie válida de un `gh` permitido → `200` en `/api/datos`, mismos docs que con el código (C4) | idem |
| T3 | `gh` **no permitido** en el callback → `no_permitido`, no crea sesión (el contrato 403 se da en `/auth/*`) | no existe `/auth/github/callback` |
| T4 | `state` inventado, vencido o con cookie de nonce distinta → `estado_invalido`, sin llamar a GitHub | idem |
| T5 | **replay**: el mismo `state` dos veces → la 2ª falla y no crea segunda sesión | idem |
| T6 | `code` rechazado por GitHub → `estado_invalido`; GitHub caído/timeout → `github_caido` | idem |
| T7 | se lee solo `id` numérico: un `login` raro (`<script>`, otro nombre) no se guarda ni se refleja; id no entero → rechazado | idem |
| T8 | el código viejo (header «Clave») sigue andando con y sin cookie; el header gana sobre una cookie ajena | (hoy pasa; queda como guardia de regresión) |
| T9 | **vinculación única**: 1ª vez ok; 2ª del mismo `gh` → `ya_vinculado`; mismo código con otro `gh` → `codigo_ya_vinculado` | no existe `/auth/vincular` |
| T10 | sesión **pendiente** (sin vínculo) no lee ni escribe datos: `401 sin_vinculo` | idem |
| T11 | `POST /auth/salir` revoca: el mismo token después → `401`; `salir-todas` revoca todas | idem |
| T12 | sacar el id de `GITHUB_PERMITIDOS` mata la sesión existente en el siguiente pedido | idem |
| T13 | `Set-Cookie`: `__Host-`, `HttpOnly`, `Secure`, `Path=/`, `SameSite=Lax`, sin `Domain`, `Max-Age` ≤ 34 560 000 (C6) | idem |
| T14 | CSRF: `PUT /api/datos/x` con cookie y sin `x-r27`, o con `Origin` ajeno, o `Sec-Fetch-Site: cross-site` → `403 csrf`; con header «Clave» no se exige | idem |
| T15 | rotación: tras 30 días el token viejo sigue 2 min y luego `401`; el nuevo sirve | idem |
| T16 | sesión vencida (inactividad > 90 d o > 400 d absolutos) → `401`; el cron la borra | idem |
| T17 | en D1 solo se guarda `SHA-256(token)` y `SHA-256(state)`, nunca el valor en claro | idem |
| T18 | sin `GITHUB_CLIENT_ID/SECRET` o con `LOGIN_GITHUB=no` → `/auth/github/login` = `login_no_configurado`; cookies ignoradas con `no` | idem |
| T19 | tope por red en `/auth/github/login` y en `/auth/vincular` → `429` | idem |
| T20 | `/api/*` y `/auth/*` jamás devuelven `Access-Control-Allow-*`; `/auth/*` lleva `no-store` | (guardia) |
| T21 | C5: ningún `GITHUB_CLIENT_SECRET`, id numérico real ni token en `index.html`, `worker.js`, `docs/` ni `tests/` (patrones, con control que lo detecta) | (guardia) |
| T22 | cliente: con sesión por cookie y `localStorage` vacío, `fueraDeClaude()` NO queda en «sin clave» y `apiFetch` no manda `Authorization` vacío (cargar el script sin DOM como `esc-vistas.test.js`) | idem |
| T23 | cliente: los textos de error pasan por `esc()` (extender `esc-vistas.test.js` con un `?login=<img onerror>`) | idem |
| T24 | e2e (Playwright + Worker de prueba con GitHub falso): C1 y C2 | idem |

Invariantes que no se rompen en ninguna fase: `u` = hash del código (nunca cambia), `usuario()` sin cookie ni header = `null`,
`/api/estado` sin credenciales = `{ia:false}`, `safeUrl()`/`esc()` en todo lo nuevo, sin dependencias nuevas, sin claves en el cliente.

## 12. Riesgos, REA, decisión

### 12.1 Riesgos y respuesta

| Riesgo | Qué pasa | Defensa |
|---|---|---|
| **GitHub caído** o bloqueado | no se puede entrar con GitHub | el código sigue sirviendo (rescate); `github_caido` lo dice claro; las sesiones ya iniciadas siguen andando (no dependen de GitHub) |
| **Cuenta de GitHub comprometida** | el atacante entraría a los datos | 2FA obligatoria (§13), lista de **un** id, vínculo único, `salir-todas`, interruptor `LOGIN_GITHUB=no`, sacar el id de la lista. Riesgo nuevo y real: hoy hace falta el código; después, quien tome tu GitHub. Se acepta con 2FA/passkey |
| **Pérdida del código de rescate** | si GitHub falla *y* no tenés código, quedás sin entrar | guardarlo en gestor de contraseñas (la app lo recomienda); el código no se puede «recuperar» desde el hash. Mejora futura (no esta spec): rotar el código re-asignando los docs a un `u` nuevo |
| **Robo de la cookie** (equipo ajeno) | sesión usable hasta revocar | HttpOnly, 90 d de inactividad, rotación 30 d, `salir-todas` |
| **Safari/PWA/WebView** con otro almacén de cookies | hay que entrar una vez por cada uno | documentado; el APK y la PWA se prueban a mano (§13) |
| **Cron/`/api/estado` filtra** | — | `id` es el hash (no revierte al código de 130 bits); no se agrega nada nuevo sensible |
| **Redeploy** | el CI compara `/version` con el sha del archivo | las tablas se crean **antes**; redeploy **antes** de mergear (regla del repo) |
| **GitHub cambia PKCE/endpoint** | el intercambio falla | `github_caido`/`estado_invalido`, no rompe la app; chequeo en el cron opcional (fase 5) |

### 12.2 REA (de memoria, **no verificado en vivo**; se copia la idea, nunca código ni textos)

- **Vercel, Netlify, Linear, Notion**: «Continuar con GitHub/Google», cookie de sesión larga HttpOnly puesta por el servidor, lista de
  sesiones activas con «cerrar todas». Se copia: cookie de servidor + cierre en todos. Se descarta: cuentas por email y contraseña.
- **TripIt, Wanderlog, Polarsteps**: ingreso social y «mantener sesión iniciada»; el dato vive en su servidor, no en la llave del
  usuario. Se copia: separar identidad de datos. Se descarta: registro abierto (acá hay lista cerrada).
- **GitHub («recordar este dispositivo») y bancos**: sesión larga + pedir de nuevo para lo sensible. Se copia: revocación y rotación.
  Se descarta: reautenticación por acción (un solo dueño; sobra).
- **Home Assistant / Syncthing**: token de larga duración como «llave de rescate» además del login. Se copia: el código queda como rescate.
- **Dropbox / Signal («vincular dispositivo» con QR)**: es la opción 2 que el dueño dejó para después (QR de un solo uso).

### 12.3 Ficha `decision-del-dueno` (integración nueva; para firmar antes de la fase de código)

| Campo | Respuesta |
|---|---|
| Qué se agrega | login con GitHub OAuth (App del propio dueño) + cookie de sesión en el Worker |
| Costo máximo | **US$ 0** (OAuth de GitHub gratis; D1/Workers dentro del plan actual; 1 lectura de D1 por pedido) |
| Prueba de 1 día | el dueño entra con GitHub desde el celular y la compu; vacía los datos del navegador; confirma que sigue adentro. Un día de uso normal |
| Criterio de salida (volver atrás) | cualquiera: no entra desde iPhone/APK, o aparece una sesión que no es suya, o GitHub cambia las reglas |
| Cómo se deshace | (1) `LOGIN_GITHUB=no` en el Worker (instantáneo, vuelve a ser solo código); (2) borrar las tablas `sesiones/vinculos/oauth_estados`; (3) borrar la OAuth App en GitHub; (4) revertir el PR. Los datos **no se tocan nunca**: siguen bajo el código |
| Datos que se guardan | solo el id numérico de GitHub y el hash de la sesión; ni nombre, ni email, ni token de GitHub |
| Terceros nuevos en el código | **ninguno** (sin librerías); GitHub es un proveedor de identidad, no una dependencia |

## 13. Fases y qué toca cada una

| Fase | Contenido | Archivos | ¿Redeploy del Worker? |
|---|---|---|---|
| F0 | `tests/js/login.test.js` con T1-T21 **fallando** + esquema D1 en `schema.sql` | tests, `schema.sql` | no |
| F1 | **Worker, sesiones sin GitHub**: tablas, `usuario(req, env)` con cookie o header, `/auth/sesion`, `/auth/salir`, `/auth/salir-todas`, CSRF, rotación, purga en el cron (T1, T2, T8, T10-T20) | `worker/worker.js`, `schema.sql` | **sí, ANTES de mergear** (crear las tablas en D1 primero) |
| F2 | **Worker, OAuth**: `/auth/github/login`, `/callback`, `/vincular`, lista de permitidos (T3-T7, T9, T12). Inerte hasta que el dueño cargue los secretos (§9) | `worker/worker.js` | **sí, ANTES de mergear** |
| F3 | **Cliente** (T22-T24): botones, `haySesion()`, mensajes, vinculación guiada, cerrar sesión | `index.html` | no (lo publica la CI al mergear); **después** de F2 vivo |
| F4 | Prueba real del dueño: Chrome, iPhone/Safari, PWA instalada, APK (§14) y 1 día de uso | — | no |
| F5 | Cierre: README, `docs/continuidad.md`, `/api/salud` suma el chequeo `login` (config presente), tabla de evidencia | docs, `worker.js` | sí (si se suma el chequeo) |

Una fase por sesión y por PR. F1 y F2 pueden mergearse sin que el dueño haya hecho nada (quedan inertes). El deploy de Worker usa la
CI (`wrangler deploy --var WORKER_SHA`, `publicar.yml`) o el conector de Cloudflare con `WORKER_SHA` = sha256 del archivo.

## 14. Lo que le toca al dueño (paso a paso, con enlaces)

**Nada de esto lo hace Claude: ni crear la OAuth App, ni tocar secretos de Cloudflare o GitHub.** No pegues el `Client secret` en un
chat ni en un archivo del repo: solo en Cloudflare (paso C).

**A. Activar la verificación en dos pasos (2FA) en tu GitHub** (importante: tu GitHub pasa a ser la puerta)
1. Abrí https://github.com/settings/security
2. En «Two-factor authentication» tocá **Enable two-factor authentication**.
3. Elegí **Passkey** (huella/cara del celular) o **Authenticator app**. Seguí los pasos y **guardá los códigos de recuperación** que te da.
4. Resultado esperado: la página dice «Two-factor authentication: Enabled».

**B. Crear la OAuth App**
1. Abrí https://github.com/settings/developers → pestaña **OAuth Apps** → botón **New OAuth App**.
2. Completá: **Application name** `Ruta 2027` · **Homepage URL** `https://ruta-2027.mescudero.workers.dev` · **Authorization callback URL**
   `https://ruta-2027.mescudero.workers.dev/auth/github/callback` (exacta, sin barra al final; si falta una letra, GitHub rechaza el ingreso).
3. Dejá **Enable Device Flow** sin tildar. Tocá **Register application**.
4. En la pantalla siguiente copiá el **Client ID** (es un texto largo; no es secreto, pero lo cargamos igual como secreto).
5. Tocá **Generate a new client secret** y copiá el valor **ahora**: GitHub no lo vuelve a mostrar.

**C. Cargar los secretos en el Worker**
1. Abrí https://dash.cloudflare.com → **Workers & Pages** → **ruta-2027** → **Settings** → **Variables and Secrets** → **Add**.
2. Cargá estos tres, con **Type = Secret** (no «Text»: los «Text» se pisan en cada deploy):
   - `GITHUB_CLIENT_ID` = el Client ID del paso B4
   - `GITHUB_CLIENT_SECRET` = el secreto del paso B5
   - `GITHUB_PERMITIDOS` = tu **id numérico** de GitHub (ver D)
3. Tocá **Deploy**. Resultado esperado: los tres aparecen como «Secret» (valor oculto).

**D. Tu id numérico de GitHub** (es un número, no tu nombre de usuario)
1. Abrí en el navegador `https://api.github.com/users/TU_USUARIO` (poné tu usuario de GitHub en lugar de `TU_USUARIO`).
2. Buscá la línea `"id": 12345678,` y copiá solo el número. (Es público; igual no lo escribimos en el repo.)

**E. Probar (cuando Claude avise que F3 está publicada)**
1. Abrí la app en tu celular → **Cuentas** → **Entrar con GitHub**. GitHub te pide autorizar: tocá **Authorize**.
2. La app te pide pegar tu código **una sola vez**: copialo del dispositivo donde hoy funciona (Cuentas → «Tus dispositivos»).
3. Mirá que diga «Tenés N lugares y viajes» y confirmá.
4. Probá que anda: borrá los datos del sitio en el navegador y abrí la app de nuevo. Tendría que seguir adentro.
5. **Guardá el código en tu gestor de contraseñas.** Es tu rescate si GitHub falla.
6. Probalo también en **iPhone/Safari**, en la **app instalada** y en el **APK**; anotá si alguno no entra (eso decide si se ajusta algo).

## 15. Revisión de seguridad (agente `security-auditor`)

Ver sección 16 (se completa tras la revisión).

## 16. Hallazgos de la revisión y cómo se resolvieron

(pendiente: se completa abajo)
