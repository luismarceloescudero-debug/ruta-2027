# M1b: destino "app" en el APK

**Objetivo:** en el APK, Instagram, Google Maps y WhatsApp (`wa.me`) se abren con la app instalada, no en el navegador.

**Cambio (solo `movil/`):**
- `destino()` suma el valor `"app"` para hosts fijos: `instagram.com`, `www.instagram.com`, `maps.google.com`, `maps.app.goo.gl`, `wa.me` y `google.com/maps*` (con o sin `www.`). Se compara el host completo (sin `usuario@`) y, para Google, la ruta es `/maps` o empieza con `/maps/`.
- `Web.tsx` abre `"app"` con `Linking.openURL`; Android entrega el `https` a la app instalada (App Links) y, si no esta, al navegador.
- Booking, Airbnb, GitHub login y cualquier otro host externo siguen en `"navegador"`. `/ir` sigue en `"navegador"`.

**Criterio:** `movil/tests/destino.test.ts` con la lista completa de URLs y destinos, en verde. Hosts parecidos (`instagram.com.malo.com`, `evil.com/instagram.com`, `wa.me@evil.com`) siguen en `"navegador"`.

**Bloqueado por el dueno:** APK nuevo (`EXPO_TOKEN`) y prueba de 5 toques.
