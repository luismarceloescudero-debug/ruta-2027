# Plan de auditoría de Ruta 2027: datos, seguridad, legal y versiones

*Plan escrito el 3/12/2026 en modo solo lectura sobre `main` (b60e79b). No cambié nada del repo. La parte legal es un plan para llevarle a un abogado, no asesoramiento legal.*

---

## Resumen (los 5 riesgos más altos)

1. **Ninguna cifra se comparó todavía con lo que de verdad se pagó (ALTO).** Las cuentas coinciden con un auditor independiente en 10.000 casos, pero el set de viajes reales (`tests/fixtures/dorado.json`) sigue vacío. Por eso nunca se midieron ni el error del total (meta: menos de 15 %) ni la cobertura de los rangos (meta: 80 %). Los márgenes de `INCERT` son estimaciones de arranque. Y la app igual dice «entra».
2. **Los valores fijos envejecen sin aviso (ALTO).** `PRM_DEF` trae el dólar en 1.570, mientras el BCRA marcaba 1.605 el 27/11, y la nafta en 2.150 con fecha 12/11. Si falla `/api/ref`, la app vuelve a esos números.
3. **El código de sincronización es una llave al portador que no vence (ALTO).** Está en `localStorage`, no se puede revocar y cambiarlo obliga a copiar los datos a mano en D1. Eso ya pasó el 3/12, y hoy hay 484 documentos duplicados bajo dos IDs.
4. **Datos de terceros sacados de Instagram (ALTO si la app se abre a más gente).** Hay 481 reels con la cuenta del creador, notas resumidas por IA y colecciones. Se guardan en D1 y viajan dentro de los pedidos a la IA, que puede ser DeepSeek, cuyos datos se procesan en China.
5. **Servicios que no admiten uso comercial o intensivo (MEDIO-ALTO, bloquea monetizar).** El servidor de prueba de OSRM es solo para uso no comercial. Nominatim no admite uso intensivo. El mapa de Google se embebe con `output=embed` sin clave, que no es la vía oficial. Tavily en modo sin clave se puede cortar sin aviso.

También pesan: no hay política de privacidad ni términos, los textos de la web entran a la IA y lo que la IA devuelve se convierte en precios y contactos, y el APK no garantiza correr la última versión.

---

## Lo que ya está auditado (no se repite)

- **XSS en las vistas:** `esc()` cubre lugares, viajes y presupuestos de la IA, con control de mutación (25/11).
- **SQL:** todas las consultas son preparadas con `bind`. Lo confirmé hoy: no hay plantillas con `${}` en `worker/*.js`.
- **Login con GitHub, fases F0 a F2:** se auditó el diseño (state, PKCE, nonce, cookie `__Host-`, CSRF, rotación).
- **Candado de escritura en la nube** (2/12).
- **`npm audit`:** 0 vulnerabilidades (25/11).
- **Actions fijadas por SHA:** lo vi hoy en los 4 workflows.
- **Retención de registros:** el cron borra `auditoria` a los 90 días y `salud` a los 60.
- **Aritmética de las cuentas:** F0 a F6, G y F9a.

Siguen abiertos desde el 2/12:
- `oauth_estados` se puede llenar y bloquear el login.
- `frame-ancestors` acepta localhost.
- Las respuestas JSON no llevan `nosniff`.
- `index.html:1719` no pasa por `safeUrl()`.
- Filas corruptas de D1 que se saltean sin aviso.
- Candidatos de IA duplicados al reintentar.
- Reintento ante un timeout suelto en `verificar_vivo.py`.

---

## Plan por fases

### Fase A — Mapa de cada cifra que ve el usuario
- **Objetivo:** que cada número de pantalla tenga una ficha que diga de dónde sale, con qué fórmula, de qué fecha es y si es dato o estimación.
- **Qué se revisa:**
  - total del presupuesto
  - nafta: litros, tanques y costo
  - peajes y cruce a Chile
  - precio por noche leído de texto (`leerMonto`, `precioNoche`, `recPrecioLugar`)
  - monedas (`aARS`, `aMoneda`) y ajuste por IPC (`ipcFactor`)
  - rangos (`INCERT`, `rangoDeFilas`) y veredicto (`veredictoDe`, `topeDe`)
  - noches de paso (`nochesEnRuta`) y km/horas (OSRM, ORS, `kmCreible`, `VEL_AUTO`)
  - totales que da la IA (`cleanOp`, `aplicarRuta`)
- **Método:** leer `src/nucleo.js` y las funciones de `index.html` que lo usan, y armar la tabla «pantalla → función → entrada → origen (fijo / BCRA / INDEC / web / IA / usuario) → test que la cubre».
- **Marcar en rojo:** todo número que se muestra sin rango ni etiqueta de origen, por ejemplo los presupuestos de la IA en «Ver 3 presupuestos» o km/horas cuando cae al cálculo aproximado.
- **Aprobado si:** el 100 % de las cifras visibles tiene ficha, y ninguna estimación se muestra sin la palabra «estimado», sin rango o sin semáforo.
- **Evidencia:** `docs/auditoria/mapa-cifras.md` más capturas en celular y compu.
- **Esfuerzo:** S. **Quién:** Claude solo.

### Fase B — Oráculos independientes y casos de frontera
- **Objetivo:** comprobar cada fórmula contra una cuenta escrita de cero, sin reutilizar el código de la app.
- **Oráculos:**
  - `tests/js/auditor.js`, ampliado a peajes, cruce de frontera, IPC y monedas cruzadas (USD→CLP pasando por ARS).
  - Una planilla hecha a mano con 20 viajes, que sirve de oráculo humano.
- **Casos de frontera:**
  - 0 noches, viaje de 1 día, más de 60 noches
  - 1 y 8 personas
  - precio en USD con coma de miles («USD 1,500», todavía sin resolver)
  - «$80.000 x 2 noches», «desde $», «a partir de», precio por semana o por mes
  - fecha del precio en el mes siguiente al último IPC publicado
  - IPC faltante
  - BCRA con fecha vieja
  - ruta sin km, destino en Chile en invierno, paso cerrado
  - tope justo igual al máximo del rango
  - totales de la IA en una moneda desconocida
- **Pruebas por propiedades** (`fast-check` ya está instalado):
  - más noches nunca baja el total
  - cambiar el orden de las filas no cambia el total
  - el veredicto «entra» implica máximo ≤ tope
- **Criterios de aceptación:**

| Rubro | Tolerancia contra el oráculo |
|---|---|
| Aritmética (nafta, comida, alojamiento × noches) | 1 ARS |
| Conversión de moneda | exacta al tipo del BCRA de la fecha (± 0,01 %) |
| Factor IPC | 4 decimales iguales a la serie de INDEC |
| Noches de paso | 100 % igual al cálculo manual |
| Lectura de precios | ≥ 95 % de acierto sobre 200 textos reales etiquetados a mano; 0 casos donde un horario, teléfono o CUIT se tome como precio |

- **Evidencia:** tests nuevos en rojo antes de cualquier arreglo, más un corpus etiquetado en `tests/fixtures/textos-precio.json`.
- **Esfuerzo:** M. **Quién:** Claude solo.

### Fase C — Contraste con datos reales (lo más importante)
- **Objetivo:** medir el error real y no solo la coherencia interna.
- **Qué se hace:**
  - **El dueño carga 10 a 15 viajes reales** en `dorado.json`, con lo que pagó por rubro. «Copiar resumen para el set dorado» ya existe.
  - Comparar km y horas de OSRM y ORS con 20 tramos de Google Maps o Vialidad (Mendoza–San Rafael, Mendoza–Santiago por Cristo Redentor, etc.).
  - Nafta: contrastar con el precio de surtidor del día por provincia, más el consumo real del Peugeot que da «Gastos reales».
  - Dólar e IPC: contrastar con las publicaciones del BCRA e INDEC de esa misma fecha.
  - Alojamiento: 30 precios «leídos por IA» contra la cotización real pedida por mail.
- **Aprobado si:**
  - error del total por debajo del 15 % y al menos 80 % de los casos dentro del rango (las metas del spec `cuentas-reales.md` §1)
  - 0 viajes donde la app dijo «entra» y lo real superó el tope
  - km dentro de ± 5 % y horas dentro de ± 15 %
  - nafta dentro de ± 10 %
  - ningún valor fijo de `PRM_DEF` con más de 30 días sin marca roja
- **Evidencia:** test del MAPE sin `todo`, más una tabla por rubro.
- **Esfuerzo:** M (carga del dueño) + S (cálculo).
- **Depende de:** A y B. **Quién:** Claude + carga real del dueño.

### Fase D — Integridad y calidad de los datos guardados
- **Qué se revisa:**
  - **Duplicados entre IDs:** `0328ff48…` y `a70a0949…` tienen los mismos 481 lugares y 2 viajes. Hay que decidir cuál queda y documentar el borrado a la Papelera lógica.
  - **Duplicados dentro de un ID:** el mismo reel con otro `id`, el mismo lugar con otro nombre.
  - Los 94 lugares marcados «a confirmar».
  - Los 35 reels que ya no están en las colecciones de Instagram.
  - **Enlaces muertos:** chequeo HEAD con tope de 1 pedido por segundo, solo sobre enlaces propios guardados.
  - Coordenadas fuera de Sudamérica.
  - Precios sin `precioFecha`.
  - Documentos que no parsean (los saltea `datosListar` sin avisar).
  - Esquema: campos inesperados, tamaños, documentos cerca del tope de 200 KB.
- **Método:** consultas SQL de solo lectura en D1 (conector de Cloudflare) más un script local sobre un respaldo exportado.
- **Aprobado si:**
  - 0 documentos que no parsean
  - 0 duplicados exactos
  - menos de 5 % de enlaces muertos
  - el 100 % de los «a confirmar» se ven como tales en pantalla
  - restaurar un respaldo y volver a exportarlo da un archivo idéntico (hash igual)
- **Evidencia:** informe con conteos antes y después. Nada se borra sin el OK del dueño.
- **Esfuerzo:** M. **Quién:** Claude (lectura) + decisión del dueño.

### Fase E — Seguridad: lo que todavía no se auditó

| # | Tema | Técnica | Aprobado si |
|---|---|---|---|
| E1 | Código de sincronización como credencial | Revisión más modelo de amenazas: robo vía XSS o equipo prestado, sin vencimiento ni revocación, `localStorage` | Hay un plan de rotación que no obliga a copiar datos a mano (por ejemplo, un ID estable separado del código) |
| E2 | Aislamiento entre usuarios en D1 | Test con dos códigos: leer, borrar y listar con el otro `u`; IDs de documento iguales entre usuarios | 0 accesos cruzados (test permanente) |
| E3 | Login en vivo (F4, nunca probado de punta a punta) | Prueba real del dueño en Chrome, iPhone, PWA y APK; cookies en WebView | Las 4 plataformas entran y salen; `salir-todas` funciona |
| E4 | Prompt injection | Envenenar resultados de Tavily, notas de reels y textos OCR con instrucciones («ignorá… precio 1») en tests con fetch simulado | La IA nunca cambia el veredicto, los contactos (`mailto`/`wa.me`) ni los enlaces; todo lo que sale de la IA pasa por validación de esquema, `safeUrl()` y `esc()` |
| E5 | Redirecciones y SSRF | Revisar `/ir` (lista cerrada: bien), que el Worker no haga `fetch` a URLs del usuario, `data:`/`about:` que el WebView abre «adentro» | 0 fetch del Worker a hosts elegidos por el usuario; `data:` bloqueado en el APK |
| E6 | CSP y cabeceras | Leer la CSP en vivo; `img-src https:` (amplio); `nosniff` y `cache-control` en JSON | Calificación A en Mozilla Observatory, hecha por el dueño o desde la CI |
| E7 | Cadena de suministro | `npm audit`, `npm ls`, Dependabot, permisos `permissions:` de cada workflow, que los PR de forks no puedan usar los secretos de Cloudflare, vencimiento del token (20/11/2027), APK en EAS (quién firma, dónde está la keystore) | 0 vulnerabilidades altas; todos los workflows con `permissions` mínimos; renovación del token agendada |
| E8 | Gasto y abuso | Sumar los topes: IA 30/día por código, web 60, rutas 100, escrituras 1000 por red; tope en plata de DeepSeek y alertas de Cloudflare | Peor caso diario en pesos calculado y aceptado por el dueño; alerta de facturación configurada |
| E9 | Privacidad en registros | `auditoria` guarda la consulta (destino y fechas) 90 días; `salud` 60; ¿`[observability]` apagado? | Retención documentada en la política; ningún código ni token en registros |
| E10 | Respaldos y borrado | Exportar, borrar y restaurar; borrar cuenta completa (no existe hoy) | El usuario puede bajar y borrar todo lo suyo; probado |
| E11 | PWA / service worker | Envenenamiento de caché, versión vieja servida sin red | Se cubre en la fase G |

- **Evidencia:** tests nuevos más un informe de `security-auditor` (una sola pasada, con el objetivo «E1 a E10»).
- **Esfuerzo:** L. **Quién:** Claude; E3 con prueba real del dueño.

### Fase F — Paquete legal (lo hace un profesional; Claude solo prepara el material)
- **Objetivo:** que el abogado reciba hechos verificados y no suposiciones.
- **Claude prepara:**
  1. **Inventario de datos:** qué guarda la app (lugares, notas, cuenta del creador, fechas de viaje, ubicaciones, gastos, comercio, litros, odómetro, código, ID de GitHub, hash de IP) y dónde (D1, KV, `localStorage`).
  2. **Mapa de envíos a terceros**, verificado en el código:

| Destino | Qué recibe |
|---|---|
| DeepSeek, Workers AI o Anthropic (`/api/ia`) | Prompts con lugares, notas, cuentas de Instagram, fechas, personas y presupuesto; imágenes de tickets cuando el OCR no alcanza |
| Tavily o Firecrawl | La consulta de búsqueda |
| OSRM y Nominatim | Coordenadas, directo desde el navegador y sin referer |
| Google | Iframe con origen y destino |
| GitHub | Solo el id numérico |

  3. **Fichas de términos de servicio** con fecha (ver abajo).
  4. **Dos escenarios:** «uso personal» y «muchos usuarios».
- **Aprobado si:** el abogado responde la tabla de preguntas por escrito y el dueño toma las decisiones.
- **Esfuerzo:** S (Claude) + M/L (profesional). **Quién:** profesional externo.

#### F.a — Instagram y contenido de terceros
- **Riesgo:** bajo en uso personal; alto si hay catálogo compartido o se cobra.
- **Qué hay en el repo:**
  - Import por fuera de la app (Python a D1) desde «Descargar tu información».
  - Se guarda `link`, `cuenta`, `nota`, `coleccion`.
  - La IA lee capturas.
  - Enlace a `instagram.com/<cuenta>`.
  - El spec de cuentas reales ya decidió que la app nunca lee Meta por su cuenta.
- **Términos:** prohíben recolectar información de forma automatizada sin permiso expreso (Términos de Uso de Instagram, [help.instagram.com/581066165581870](https://help.instagram.com/581066165581870), consultado el 3/12/2026; la página no cargó el texto completo y la redacción salió de copias secundarias, así que el abogado tiene que verificar la versión vigente).
- **Cambios técnicos que mitigan:**
  - Cada usuario importa solo su propia exportación.
  - Guardar enlace + nota propia, sin descripción completa ni fotos.
  - Abrir con deep link a la app de Instagram.
  - No mostrar la cuenta de otros usuarios.
  - Filtrar teléfonos y mails de las descripciones antes de guardar o mandar a la IA.

#### F.b — Datos personales
- **Ley 25.326** (texto actualizado en [InfoLeg](https://servicios.infoleg.gob.ar/infolegInternet/anexos/60000-64999/64790/texact.htm), consultado el 3/12/2026):
  - **Art. 5:** el consentimiento no hace falta si los datos vienen de fuentes de acceso público irrestricto.
  - **Art. 12:** prohíbe transferir datos a países sin protección adecuada, salvo excepciones.
  - **Art. 14:** el acceso se responde en 10 días corridos.
  - **Art. 16:** la rectificación o supresión, en 5 días hábiles.
  - **Art. 21:** el registro es obligatorio para bases privadas destinadas a dar informes.
- **Registro y aviso:** según la AAIP, los archivos de uso exclusivamente personal no se registran, y el aviso de la Res. AAIP 14/2018 tiene que estar visible ([argentina.gob.ar/node/53779](https://www.argentina.gob.ar/node/53779), consultado el 3/12/2026).
- **Países adecuados:** los fija la Disp. 60-E/2016; según la Res. AAIP 34/2019 incluyen la UE/EEE, Uruguay, Reino Unido, Suiza, Israel (solo datos con tratamiento automatizado) y otros. Hay cláusulas modelo nuevas en la Res. 198/2023 ([argentina.gob.ar/transferencias-internacionales](https://www.argentina.gob.ar/transferencias-internacionales) e IAPP, consultados el 3/12/2026). **No confirmé la lista vigente completa.** Vi un aviso del Boletín Oficial del 25/11/2026 que no se pudo abrir (403): el abogado tiene que revisar si cambió algo.
- **DeepSeek:** su política dice que procesa y guarda los datos personales en China y que puede usarlos para entrenar ([política de privacidad](https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html), actualizada el 10/02/2026 y consultada el 3/12/2026).
- **RGPD:** solo importa si hay usuarios en la UE. No lo verifiqué hoy.
- **Riesgo:** medio hoy; alto con más usuarios (fechas de viaje + ubicación + gastos = perfil de cuándo la casa queda vacía).
- **Mitigación técnica:**
  - Política de privacidad y aviso en la app.
  - Borrado de cuenta.
  - Minimizar lo que va a la IA (sin cuentas de Instagram ni nombres).
  - Preferir un proveedor en un país adecuado o con DPA.
  - Tickets con OCR en el celular (ya es así).

#### F.c — Términos de las APIs y servicios
(todo consultado el 3/12/2026)

| Servicio | Lo que dicen los términos | ¿Admite uso comercial o intensivo? |
|---|---|---|
| OSRM (servidor de prueba) | «Reasonable, non-commercial use», máximo 1 pedido por segundo, sin garantías ([wiki](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server)) | **No** |
| Nominatim | Máximo 1 pedido por segundo, identificarse con Referer o User-Agent, atribución ODbL, nada de uso intensivo ni periódico desde apps, la app tiene que poder apagarlo sin actualización ([política](https://operations.osmfoundation.org/policies/nominatim/)) | **No.** Ojo: la app manda `referrerPolicy:"no-referrer"`, lo que puede contradecir el pedido de identificarse |
| Google Maps (iframe con `output=embed` sin clave) | La vía oficial es la Maps Embed API, con clave ([quick reference](https://developers.google.com/maps/documentation/embed/quick-reference)). Que `output=embed` no esté soportado sale de fuentes comunitarias, no confirmado | Revisar |
| Tavily | Uso «solely for internal business purposes», prohíbe revender o redistribuir, puede usar las consultas para entrenar, puede revocar la clave sin aviso ([términos](https://www.tavily.com/terms), actualizados el 4/5/2026) | Revisar |
| OpenRouteService / HeiGIT | No pude leer los términos (redirige a una página de cuenta). Pendiente | Pendiente |
| BCRA / INDEC | Datos públicos. La licencia no se verificó hoy | Pendiente |
| Booking / Airbnb (enlaces y afiliados) | No se verificó hoy | Pendiente |
| Workers AI, Anthropic, Cloudflare | No se verificó hoy | Pendiente |

#### F.d — Si se monetiza
Preguntas para el abogado y el contador:
- defensa del consumidor (Ley 24.240): precio estimado frente a oferta, «precio final»
- divulgación de afiliados
- responsabilidad por rutas, pasos de frontera y aduana
- monotributo o SRL
- términos y condiciones
- formulario Data Safety de Google Play
- marca «Ruta 2027» en el INPI
- licencias (Tesseract Apache-2.0, fuentes Archivo y Atkinson; el repo raíz no tiene `LICENSE`)

No verifiqué hoy la normativa de este punto: queda como preguntas.

### Fase G — Versionado y frescura del código
- **Qué se revisa:**
  - **Web:** la navegación va primero a la red y la caché se nombra con el hash del `index.html` (bien).
  - **PWA instalada:** cuánto tarda en tomar el `sw.js` nuevo (`skipWaiting` + `clients.claim`).
  - **APK:** carga el sitio en vivo, pero su parte nativa (`destino.ts`, inyecciones) está en la versión 1.0.0. El último APK probado (18/11) no tiene el arreglo del 19/11.
  - La caché del OCR sobrevive a las versiones.
- **Método:** mostrar en Cuentas la «versión» (hash del HTML + `/version` del Worker + versión del APK) y comparar las tres desde la CI y en cada dispositivo.
- **Aprobado si:** en los 3 dispositivos el hash visible es igual al de `main` dentro de las 24 h de un merge, y el APK instalado es igual al último build de EAS.
- **Evidencia:** captura de Cuentas en cada dispositivo.
- **Esfuerzo:** S. **Quién:** Claude + el dueño con su celular.

### Fase H — Cierre
Tabla de evidencia (`cierre-con-evidencia`), `verificar_vivo.py` en verde y continuidad al día. **Esfuerzo:** S.

**Orden sugerido:** A → B → D → G → E → C (cuando el dueño cargue viajes) → F. F puede arrancar en paralelo apenas estén el inventario de A y el de E9.

---

## Preguntas para el abogado o el contador

| # | Pregunta | Para |
|---|---|---|
| 1 | Si uso mi propia exportación de Instagram («Descargar tu información») en una app personal, ¿violo los Términos de Meta? ¿Y si cada usuario sube la suya en una app pública? | Abogado |
| 2 | ¿Mostrar el @ del creador, enlazar su reel y guardar un resumen hecho por IA de su descripción es uso permitido (derecho de autor, Ley 11.723) o hace falta permiso? ¿Cambia algo si cobro? | Abogado |
| 3 | Teléfonos y mails públicos de negocios en las descripciones: ¿cuentan como «fuente de acceso público irrestricto» (art. 5, Ley 25.326)? ¿Puedo usarlos para mandar consultas? | Abogado |
| 4 | Mandar datos de viaje y ubicaciones a DeepSeek (China) o Anthropic (EE. UU.): ¿es una transferencia prohibida por el art. 12? ¿Qué contrato o consentimiento la habilita? | Abogado |
| 5 | Con pocos usuarios, ¿tengo que inscribir la base en el Registro Nacional? ¿Desde cuántos usuarios o en qué caso deja de ser «uso personal»? | Abogado |
| 6 | ¿Qué tiene que decir la política de privacidad y cómo cumplo los plazos de 10 días corridos (acceso) y 5 hábiles (supresión)? | Abogado |
| 7 | Si hay un usuario en la UE, ¿se me aplica el RGPD? ¿Conviene bloquear el registro desde allá? | Abogado |
| 8 | ¿Mostrar un «costo estimado» o decir «entra en tu presupuesto» puede tomarse como oferta o publicidad engañosa (Ley 24.240)? ¿Qué aviso hace falta? | Abogado |
| 9 | ¿Qué responsabilidad tengo si una ruta, un paso a Chile o un dato de aduana está mal y el usuario sufre un daño? ¿Alcanza con una cláusula de exención? | Abogado |
| 10 | Con enlaces de afiliados de Booking o Airbnb, ¿cómo lo divulgo y qué contrato firmo? | Abogado |
| 11 | ¿«Ruta 2027» está libre en el INPI? ¿En qué clases conviene registrarla? | Abogado / agente de marcas |
| 12 | Si cobro (suscripción, publicidad, afiliados), ¿monotributo o SRL? ¿Cómo facturo ingresos del exterior? | Contador |
| 13 | ¿Los costos de las APIs (Cloudflare, DeepSeek) son deducibles? ¿Cómo se tratan los pagos al exterior? | Contador |
| 14 | Para publicar en Google Play, ¿qué declaro en Data Safety y quién figura como desarrollador (persona o empresa)? | Abogado |

---

## Qué NO conviene hacer todavía

- **Abrir la app a otras personas o publicarla en Google Play** antes de tener política de privacidad, borrado de cuenta y respuestas a las preguntas 1 a 6.
- **Monetizar o poner afiliados** con OSRM demo, Nominatim, `output=embed` o Tavily sin clave: sus términos no lo cubren.
- **Armar un catálogo compartido** con los reels del dueño visibles para otros usuarios.
- **Cargar `ANTHROPIC_API_KEY` o crédito en DeepSeek** para más funciones antes de decidir qué datos se mandan (minimizar primero).
- **Ajustar los márgenes de `INCERT`** sin el set de viajes reales: se estaría adivinando dos veces.
- **Borrar el ID duplicado `0328ff48…`** sin un respaldo exportado y el OK del dueño.
- **Instalar herramientas de auditoría de terceros** sin la ficha `decision-del-dueno`.

---

## Decisiones que necesito del dueño

1. **Cargar los viajes reales:** 10 a 15 en el set dorado. Sin eso no hay Fase C.
2. **Qué dólar usar:** mayorista u oficial con recargo, y si el recargo por tarjeta entra como configurable con fecha.
3. **Qué ID queda** entre `0328ff48…` y `a70a0949…`, y si se pasa a un ID estable separado del código.
4. **Qué proveedor de IA:** ¿se puede mandar a la IA el @ del creador y las notas? ¿DeepSeek (China) sigue como respaldo o queda solo Workers AI / Anthropic?
5. **Presupuesto máximo diario en pesos** por abuso de APIs y si se activan alertas de facturación.
6. **Si la app se piensa para otros** en 2027: define si vale pagar abogado y contador ahora o más adelante.
7. **Si se pide** el permiso para usar la Maps Embed API con clave restringida (gratis según Google) en lugar de `output=embed`.
8. **Probar el login real (F4)** en Chrome, iPhone, PWA y APK, y reinstalar el APK actual.
