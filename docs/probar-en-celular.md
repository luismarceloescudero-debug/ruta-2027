# Probar Ruta 2027 en tu celular (Android y iPhone)

Esta guía es para vos, sin vueltas técnicas. Es como probar un auto nuevo: lo prendés, tocás todo y anotás qué no anda.
Ni el APK ni Safari se probaron nunca en un celular real. Tu ayuda es lo único que falta.

Tiempo total: ~15 min para Android, ~10 min para iPhone.

---

## A) Android: el APK

### A1. Bajar el APK

El último build exitoso es del **18/11/2026** (corrida de GitHub Actions `44364907064`, build de EAS `9e0570fd`).

1. Abrí **desde el celular** este enlace (descarga directa):
   <https://expo.dev/artifacts/eas/ujMkFH_j2DYwNnqJCb17kpyZlN-Vp5OEZx5bmu6JFKU.apk>
2. Vas a ver un aviso tipo «Este tipo de archivo puede dañar tu dispositivo». Tocá **Descargar de todos modos** (es tu propia app, hecha por tu cuenta de Expo).
3. Esperá a que termine. El archivo se llama `application-….apk` y queda en **Descargas**.

Si el enlace dice que venció (Expo borra los builds a los ~30 días): en la compu entrá a
<https://expo.dev/accounts/mescudero/projects/ruta-2027/builds/9e0570fd-5397-4269-bfbc-22ce02a4fea9>
y tocá **Install** / **Download**. Si tampoco está, generá uno nuevo: <https://github.com/luismarceloescudero-debug/ruta-2027/actions/workflows/apk.yml> → **Run workflow** → **Run workflow** (verde). Tarda de 30 min a 1 h 30 (cola gratis) y gasta 1 de las 15 compilaciones gratis del mes. El enlace sale en el resumen de la corrida.

Nota: este APK es del 18/11. No tiene el arreglo de seguridad de links del 19/11 (`destino.ts`). Para probar eso hace falta un APK nuevo.

### A2. Instalarlo (permitir «orígenes desconocidos»)

Es como dejar entrar a un invitado que no está en la lista: se lo permitís solo a una app, solo esta vez.

1. Tocá el archivo `.apk` (desde la notificación de descarga o desde la app **Archivos** → **Descargas**).
2. Android dice «Por seguridad, el teléfono no puede instalar apps desconocidas desde esta fuente». Tocá **Ajustes**.
3. Activá el interruptor **Permitir de esta fuente** (es el del navegador que usaste: Chrome, Firefox, etc.).
4. Volvé con la flecha atrás y tocá **Instalar**.
5. Si aparece «Google Play Protect: app no verificada», tocá **Más detalles** → **Instalar de todos modos**.
6. Tocá **Abrir**. Esperás ver el escudo «27».
7. Al terminar, desactivá el permiso: Ajustes → Apps → tu navegador → **Instalar apps desconocidas** → apagado.

### A3. Los 10 chequeos (tildá con `x`)

Antes de empezar: conectate a wifi o datos.

- [ ] **1. Abre.** Tocá el ícono «Ruta 2027». Ves el escudo y después la app con la barra de pestañas abajo. (Si ves «Reintentar», anotá qué dice.)
- [ ] **2. Pestañas.** Tocá cada pestaña de abajo (Planear, Lugares, Tips, Viajes, Cuentas). Cambian y la pestaña activa queda marcada. Ves **una sola** barra de pestañas, no dos.
- [ ] **3. Guarda un lugar.** En **Lugares** agregá uno (nombre cualquiera) y tocá guardar. Aparece en la lista.
- [ ] **4. Sigue guardado.** Cerrá la app del todo (deslizá hacia arriba en apps recientes) y abrila. El lugar sigue ahí.
- [ ] **5. Cuentas dice «La IA está activa».** Entrá a **Cuentas**. Ves «La IA está activa para tu código». Si no, copiá el ID que muestra y anotalo abajo.
- [ ] **6. Planear con IA.** En **Planear** completá fechas y personas y tocá el botón de armar. Esperá hasta 2 min. Aparecen los 3 presupuestos (Económico, etc.).
- [ ] **7. Un link externo.** Tocá un link de un presupuesto (ej. un alojamiento). Se abre en el navegador del celular, no dentro de la app.
- [ ] **8. Botón Atrás.** Con el botón o gesto de atrás de Android volvés a la pantalla anterior; no se cierra la app de golpe.
- [ ] **9. Rotar pantalla.** Girá el celular de costado y volvé. Nada se corta ni se tapa. (Si no gira, activá «Rotación automática» en el panel rápido.)
- [ ] **10. Modo avión.** Activá modo avión y abrí la app. Sale «Reintentar» o un aviso claro, sin pantalla blanca. Desactivalo, tocá **Reintentar** y vuelve a cargar. Además: deslizá hacia abajo en cualquier pestaña para recargar.

---

## B) iPhone: la web en Safari

No hace falta instalar nada: es la misma web.

1. Abrí **Safari** (la brújula azul).
2. Escribí arriba: <https://ruta-2027.mescudero.workers.dev> y tocá **Ir**.

### B1. Los chequeos (tildá con `x`)

- [ ] **1. Carga.** Se ve el diseño completo, sin nada cortado a los costados y sin tener que mover la pantalla de izquierda a derecha.
- [ ] **2. Pestañas.** La barra de abajo cambia de pantalla al tocar, y no queda tapada por la barra de Safari ni por la línea de abajo del iPhone.
- [ ] **3. Teclado.** Tocá un campo de texto (ej. nombre de un lugar). El teclado sube, el campo se ve y la pantalla **no** hace zoom sola. Cerrá el teclado: la pantalla vuelve a su lugar.
- [ ] **4. Zoom.** Pellizcá con dos dedos: ¿hace zoom? Soltá y volvé a pellizcar hacia adentro. Anotá si se rompe el diseño.
- [ ] **5. Gestos.** Deslizá hacia arriba y abajo en cada lista: se mueve suave y los botones responden al primer toque (sin tocar dos veces).
- [ ] **6. Deslizar desde el borde izquierdo** (gesto de «atrás» de Safari): vuelve a la página anterior sin romper la app.
- [ ] **7. Girar el iPhone** de costado y volver: nada se corta.
- [ ] **8. Guardar y volver.** Guardá un lugar, cerrá Safari del todo y volvé a entrar: el lugar sigue.
- [ ] **9. Cuentas y Planear con IA.** Misma prueba que en Android (chequeos 5 y 6). Si no dice «La IA está activa», copiá el ID de Cuentas y anotalo.
- [ ] **10. Instalar en la pantalla de inicio.** Tocá el botón **Compartir** (cuadrado con flecha hacia arriba, abajo en el medio) → bajá y tocá **Agregar a inicio** → **Agregar**. Aparece un ícono. Abrilo desde ahí: se ve a pantalla completa, sin la barra de Safari.

Si no tenés iPhone, saltá toda esta sección y escribí «sin iPhone» en la línea final.

---

## C) Anotá lo que falló

Copiá esta tabla, completá solo las filas que fallaron:

| Dónde (Android/iPhone) | N.º de chequeo | Qué pasó | Qué esperabas | Captura (sí/no) |
|---|---|---|---|---|
| | | | | |
| | | | | |
| | | | | |

Para sacar captura: Android, botón de encendido + bajar volumen; iPhone, botón lateral + subir volumen.

### Línea para pegar en el chat

Completá y pegá esto:

```
Android: __/10 bien (modelo y versión: ____). iPhone: __/10 bien (modelo e iOS: ____). Fallaron: Android #__, iPhone #__. Detalle: ____.
```

Ejemplo: `Android: 9/10 bien (Samsung A54, Android 14). iPhone: sin iPhone. Fallaron: Android #10. Detalle: en modo avión queda pantalla blanca.`
