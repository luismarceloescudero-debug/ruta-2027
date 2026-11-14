# Fase 2: la app fuera de Claude

## Objetivo

Que la misma `index.html` funcione dentro de Claude (como hasta ahora) y fuera, en
https://ruta-2027.mescudero-remitos-internos.workers.dev, con los datos sincronizados entre dispositivos.

## REA: cómo lo resuelven otras apps

- Wanderlog, TripIt, Polarsteps: cuenta con email o Google. **Descartado por ahora**: pide mandar correos o configurar
  OAuth, y es una app de una persona.
- Firefox Sync / Signal (vincular dispositivo) y los "códigos de recuperación" de varias apps: un código largo que se
  copia de un dispositivo a otro. **Copiado como idea**: sin cuentas, sin correos, sin claves del lado del dueño.
- Polarsteps y Wanderlog trabajan con copia local y sincronizan después. **Copiado en parte**: sin código, la app
  sigue en modo local como siempre; con código, lee y escribe en el servidor.

## Diseño

- `fueraDeClaude()` en `index.html` devuelve la misma interfaz que `window.claude.use` (`db`, `user`, `sample`).
  El resto del código no cambia.
- Código de sincronización: 26 caracteres base32 al azar (130 bits). El Worker guarda los datos en D1 bajo
  `SHA-256("ruta2027:" + código)`; el código nunca se guarda en el servidor.
- `db`: lectura cada 30 s (si la pestaña está visible) y después de cada cambio.
- `sample` (IA): `/api/ia` del Worker llama a la API de Claude con `ANTHROPIC_API_KEY` (secreto del Worker). Sin ese
  secreto la app oculta las funciones de IA fuera de Claude, igual que en modo local.
- Búsqueda web (Firecrawl), Google Calendar y fotos: siguen solo dentro de Claude (fase 3).

## Criterios de éxito

- Tests de `nuevaClave`, `claveValida`, `primerJSON` en verde.
- Prueba en Chromium con un servidor falso: crear código en A con un lugar local, usar el código en B, B ve el lugar,
  sin errores de JS.
- En la CI, contra el Worker real: `/api/datos` sin código da 401; con un código nuevo, guardar → leer → borrar.
