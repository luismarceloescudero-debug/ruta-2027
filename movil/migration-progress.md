# Migración a Expo: progreso

Método: skill `expo-web-to-native` (en `.claude/skills/`). Primero un shell nativo con la web publicada, después se
nativizan pantallas por valor. Inventario hecho por `lector-haiku` el 17/11 (líneas de `index.html` aproximadas).

## Pantallas
- **Planear** (`viewPlanear()` ~1250): presupuesto, origen, fechas con calendario propio de findes largos, 3 presupuestos con IA, mapa y alojamiento. Estado en localStorage (`ruta2027_plan`).
- **Lugares** (`viewLugares()` ~614): lista con búsqueda y filtros (región, tipo, estado, colección).
- **Viajes** (`viewViajes()` ~737): viajes armados con itinerario; botón flotante "Nuevo viaje".
- **Tips** (`viewTips()` ~632): lugares de tipo tip con búsqueda.
- **Cuentas** (`viewCuentas()` ~641): perfiles de Instagram, copia de seguridad, sincronización, auditoría.

## Idiomas web que no pasan directo a nativo
- localStorage (13 usos: tema, caché, clave, plan, geocoding) → AsyncStorage o expo-sqlite/kv.
- Enlaces `target=_blank` y deep links a Google Maps → `Linking` / expo-web-browser (ya resuelto en el shell).
- iframe de Google Maps embebido (~1556) → WebView o react-native-maps al nativizar.
- `navigator.clipboard` → expo-clipboard.
- FileReader / input file (imágenes para IA, importar respaldo) → expo-image-picker / expo-document-picker.
- `<dialog>` + `showModal()` (sheet de toda la app) → Modal o `@expo/ui` BottomSheet.
- `location.reload()`, `prefers-color-scheme`, `prefers-reduced-motion` → estado, `useColorScheme`, `AccessibilityInfo`.
- Shim tipo Firestore sobre `/api/datos` (~520) → cliente de datos real.

## Backend (Worker, sin cambios para el shell)
`/api/estado`, `/api/salud`, `/api/auditoria`, `/api/web`, `/api/datos(/:id)`, `/api/ia`, `/ir`. Auth: `authorization: Clave <código>`.
Al nativizar, las llamadas dejan de ser relativas: base `https://ruta-2027.mescudero.workers.dev` (revisar CORS).

## Worklist
- [ ] Shell: probar en Expo Go (WebView + barra nativa).
- [ ] Shell: confirmar que localStorage (clave de sincronización) persiste entre aperturas.
- [x] Shell con pestañas nativas (17/11): WebView del sitio a pantalla completa + barra inferior nativa con las 5 secciones de la web (Planear, Lugares, Viajes, Tips, Cuentas; mismos íconos SVG). Tocar una pestaña hace click en `nav.tabs [data-tab=ID]` + háptico; la web avisa la pestaña activa por `postMessage` (click + MutationObserver de `aria-current`). La barra de la web se oculta solo dentro de la app. Lógica en `src/pestanas.ts` (tests en `tests/pestanas.test.ts`). Falta probar en dispositivo.
- [ ] Planear: vuelve a ser web hasta nativizarlo completo (calendario de findes largos + 3 presupuestos). Se retiró la versión nativa a medias (Planear.tsx, plan.ts, AsyncStorage).
- [ ] Lugares: nativize-now.
- [ ] Viajes: nativize-later (mapa embebido).
- [ ] Tips: port-as-is.
- [ ] Cuentas: port-as-is.
- [ ] Transversal: `<dialog>` → BottomSheet; shim de datos → cliente real; clipboard y pickers.
- [ ] Publicar: cuenta gratis de Expo (EAS) del dueño → APK interno → Play Store (eas-app-stores).
