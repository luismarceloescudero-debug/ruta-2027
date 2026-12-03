# M0a — el service worker deja de tragarse los enlaces (3/12/2026)

Parte de la fase M0 de `ciclo-objetivo.md`. M0b (humo de Playwright con y sin service worker, `humo_vivo.mjs`) queda
**BLOQUEADO POR EL DUEÑO**: falta la ficha de Playwright (R1).

## Problema
`sw.js` atendía toda navegación del mismo sitio. `/ir?u=` y `/auth/github/login` responden 302; dentro del service worker
eso llega como `opaqueredirect` (`ok=false`) y se devolvía la portada guardada: Booking, Airbnb y «Entrar con GitHub» abrían
otra Ruta 2027. Ningún test lo vio porque los e2e corren en `localhost`, donde `irLink()` no usa `/ir`.

## REA
Workbox y los patrones de «service worker de PWA» excluyen del manejo las rutas de API y de auth y dejan pasar las
redirecciones. Se toma la idea (sin librería ni código).

## Criterio de éxito (medible)
1. `node --test tests/js/sw.test.js`: 6/6. Antes del cambio fallaban 2 (rutas excluidas, redirección).
2. `node --test "tests/js/*.test.js"`: fail 0.
3. `python tools/verificar_vivo.py verificar.json`: 19/19 en vivo, con `/ir` → 302 hacia booking, `/ir` con host ajeno → 400
   y `/auth/github/login` → 302.

## Invariantes
- El service worker no resuelve `/ir`, `/auth/*`, `/api/*`, `/version` ni `/_publicar` (ni navegando ni con `fetch`).
- Una redirección de navegación se entrega tal cual.
- Sin red (o con error 5xx) navegar devuelve la portada guardada; el caché del OCR no cambia.
- `verificar_vivo.py` reintenta solo errores de red (3 intentos), nunca un estado distinto del esperado.

## Qué se toca / qué no
Toca: `sw.js`, `tests/js/sw.test.js`, `tools/verificar_vivo.py`, `verificar.json`. No toca `index.html` ni `worker/`.

## Después de publicar
Los celulares con el `sw.js` viejo lo reemplazan en la próxima navegación (`no-cache`, `skipWaiting` + `clients.claim`).
Falta la prueba en el celular del dueño (M8).
