# Ruta 2027 — app móvil

Envoltorio nativo (Expo / React Native) de la web publicada en https://ruta-2027.mescudero.workers.dev.
Dos pestañas inferiores: **Planear** (formulario nativo) y **App** (WebView a pantalla completa); las pantallas se pasan a nativo de a una (ver `migration-progress.md`).

Qué hace el envoltorio: abre afuera del WebView los links externos (Booking, Airbnb, Maps, `/ir`) con el navegador o
el sistema (`src/destino.ts`), botón Atrás de Android, tirar para refrescar y pantalla de "Reintentar" sin conexión.

## Cómo se usa

En Planear completás monto, moneda, personas, salida, transporte, países/zonas y un finde largo 2027. Abajo, siempre
visible, "Ver 3 presupuestos": guarda el plan (AsyncStorage) y abre la pestaña App con el plan ya cargado; ahí tocás
el botón de la web para armar los presupuestos. Faltan monto, salida o fecha: avisa en el formulario.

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
