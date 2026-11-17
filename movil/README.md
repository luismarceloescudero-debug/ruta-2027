# Ruta 2027 — app móvil

Envoltorio nativo (Expo / React Native) de la web publicada en https://ruta-2027.mescudero.workers.dev.
La app muestra exactamente la web (WebView a pantalla completa) con una barra de pestañas nativa abajo: Planear, Lugares, Viajes, Tips, Cuentas. La barra de la web se oculta dentro de la app y ambas quedan sincronizadas. Las pantallas se pasan a nativo de a una (ver `migration-progress.md`).

Qué hace el envoltorio: abre afuera del WebView los links externos (Booking, Airbnb, Maps, `/ir`) con el navegador o
el sistema (`src/destino.ts`), botón Atrás de Android, tirar para refrescar y pantalla de "Reintentar" sin conexión.

## Cómo se usa

Tocá una pestaña de la barra inferior: la app cambia de sección en la web (`src/pestanas.ts`: `jsIrA`, `parseMensaje`) y
vibra suave. Si cambiás de sección desde la propia web, la barra nativa lo sigue.

## Probarlo en el celular (Expo Go)

```
cd movil
npm install
npx expo start --tunnel
```

Escaneá el QR con Expo Go (Android) o con la cámara (iOS).

## Tests

```
npx tsc --noEmit
npm test
```

## APK / Play Store

Falta una cuenta gratis de Expo (EAS) del dueño para `eas build`. No hace falta tener ninguna clave en este repo.
