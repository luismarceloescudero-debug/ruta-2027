# Fase 3 — IA fuera de Claude y "investigador" en segundo plano

Spec con REA (Reverse Engineer Apps): lo que se copia, lo que se descarta y por que. Se toma la idea, nunca codigo,
marcas ni textos de otra app.

## 1. Motor de IA: comparacion hecha el 16/11/2026

Mismo pedido a cada modelo, 3 itinerarios, via el Worker en vivo (el gratuito, por la API de Workers AI).
Chequeo automatico: JSON valido, dias pedidos, campos completos por parada, horas de manejo por dia, presupuesto
coherente con la suma de paradas. Calidad de contenido: lectura mia (subjetiva).

| Modelo | JSON valido | Tiempo | Resultado |
| --- | --- | --- | --- |
| Workers AI `llama-3.3-70b-instruct-fp8-fast` (gratis) | 2 de 3 | 13–31 s | Poco detalle (4 paradas en 4 dias), presupuestos irreales (ARS 15.000 por 4 dias), un dia de 7 h de manejo con tope de 5 h, un JSON cortado. No sirve para armar itinerarios. |
| DeepSeek `deepseek-chat` (Flash) | 3 de 3 | 9–13 s | 14–22 paradas por itinerario, 4 tipos de parada, manejo dentro del tope (max 3,2 h). Fallas: un campo faltante, un lugar inventado ("Zuccardi en Uspallata"), presupuesto total que no siempre cierra con la suma de paradas. |
| DeepSeek `deepseek-v4-pro` | 1 de 4 | 74–117 s | Con tope de 8.000 tokens devuelve vacio (`fin: length`: gasta los tokens "pensando"). Con 24.000 funciona: lugares reales y mas especificos (Termas de Cacheuta, Puente del Inca, Manzano Historico, Domaine Bousquet, Andeluna), presupuesto que cierra (794.000 = 397.000 x 2), 14 de 14 paradas completas. Solo se midio 1 itinerario. |

Decision: **`deepseek-chat` por defecto** (rapido y barato). **Pro solo en segundo plano** ("itinerario premium", 2 minutos de
espera), con `IA_MAX_TOKENS=24000`. Workers AI gratuito descartado para itinerarios (queda para tareas chicas como
clasificar o resumir). Antes de confiar en un itinerario, la app debe verificar lo que se pueda con codigo (distancias con
OSM, tiempos, suma del presupuesto), no con el modelo.

Configuracion del Worker (secretos opcionales): `IA_MODELO` (por defecto `deepseek-chat`), `IA_MAX_TOKENS` (por defecto 8000,
tope 32000), `IA_TOPE_DIA` (30), `IA_USUARIOS` (ids permitidos).

## 2. Fuentes: que se puede usar y que no

| Fuente | Que da | Limites / reglas | Uso |
| --- | --- | --- | --- |
| OpenStreetMap (Overpass, Nominatim) | Lugares, rutas, senderos, geocodificar | Servicios publicos: 1 pedido por segundo en Nominatim, sin carga masiva; Overpass con consultas acotadas; cachear | Si: base de lugares y distancias, con cache en D1 |
| Wikivoyage | Guias y lugares con licencia abierta (CC BY-SA) | Hay que citar la fuente | Si: texto de guias y "que ver" |
| Open-Meteo | Clima y pronostico, sin clave | Pedir con moderacion | Si: avisos por epoca |
| Sitios de turismo oficiales y de prestadores | Horarios, tarifas, condiciones | Respetar robots.txt y terminos; leer solo paginas publicas y solo lo que el usuario guarda | Si, bajo demanda (Firecrawl, con credito) |
| Booking.com | Precios y disponibilidad | Los terminos prohiben el acceso automatico; la API es solo para socios aprobados y no permite cachear precios | **No scrapear.** Solo link de afiliado o API si algun dia hay acuerdo |
| Instagram | Fotos e ideas por hashtag | Solo API oficial: cuenta Business/Creator, revision de Meta, maximo 30 hashtags por 7 dias, sin historias ni reels | **No scrapear.** Alternativa: el usuario pega links de reels y la app guarda el link (ya existe) |

Lo que no se hace (decision): scraping de plataformas con login o contra sus terminos (Instagram, Booking, Agent-Reach).

## 3. Apps de referencia (REA, solo paginas publicas)

| App | Que hace | Se copia | Se descarta |
| --- | --- | --- | --- |
| Wanderlog | Ordena la ruta, tiempos entre puntos, presupuesto y gastos compartidos, importa reservas por mail, offline, colaboracion | Ruta ordenada con tiempos; presupuesto por viaje; offline (Fase 4) | Lectura de Gmail (privacidad), flight deals |
| Roadtrippers | Origen y destino, paradas en el camino, planes por limite de viajes y paradas | Paradas sugeridas a lo largo de la ruta; idea de limites por plan si algun dia se monetiza | Navegacion, RV GPS |

No se hizo ingenieria inversa de binarios ni trafico de red de estas apps: no hace falta para lo que se copia (ideas de flujo)
y la skill REA es para binarios o instancias propias.

## 4. El "investigador" en segundo plano

Objetivo: que la app revise sola las opciones guardadas y avise cuando cambian precios o condiciones.

Realidad de los limites (plan gratuito de Cloudflare): hasta 5 Cron Triggers por cuenta, 50 llamadas salientes por ejecucion
y 10 ms de CPU. Por eso:

- **No es "minuto a minuto".** Ningun prestador de turismo cambia precios por minuto, scrapear a ese ritmo viola sus reglas y
  se banea. Frecuencia propuesta: cada 6 h para hasta 20 items vigilados por codigo, y bajo demanda con un boton "revisar ahora".
- **Que vigila:** solo lo que el usuario marca ("vigilar precio") y que tiene un link publico: el Worker lee la pagina,
  extrae precio y condiciones con el modelo (Flash) y guarda en D1 la serie (fecha, precio, moneda, condiciones).
  Se avisa en la app si el cambio pasa un umbral (ya existe `precioCambio`).
- **Arquitectura:** un Cron Trigger cada hora toma un lote chico (menos de 40 items) de la tabla `vigilados`, ordenado por
  "ultima revision", lo procesa y reprograma. Tablas nuevas en D1: `vigilados (u, id, url, ultima, proxima)` y
  `precios (u, id, ts, precio, moneda, detalle)`. Tope por codigo y por dia, igual que la IA.
- **Quien paga:** la lectura de paginas usa Firecrawl (cuenta tuya, con credito) o `fetch` directo si la pagina es simple.
  Solo corre para codigos permitidos (`IA_USUARIOS`).
- **Armado de combinaciones:** el Worker guarda en D1 los lugares de OSM/Wikivoyage ya consultados (cache), y la app combina
  con codigo (distancias, tiempos, presupuesto) y le pide al modelo solo el orden y el texto. Menos tokens y menos errores.

Orden de trabajo sugerido: (a) cache de OSM + distancias reales en la app, (b) "vigilar precio" con lectura bajo demanda,
(c) cron cada 6 h, (d) itinerario premium con Pro en segundo plano.
