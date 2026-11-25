# Arreglo: búsquedas que caen en otra ciudad o en otro país (24/11/2026)

Origen: Marcelo vio que «Noche de paso ida, Santa Rosa, La Pampa» llevaba a hoteles de Santa Rosa, California.
Plan aprobado por él el 22/11 (`claude/plan-fix-santa-rosa.md` en el proyecto) + pedido de revisar rutas, cálculos y mapas.

## Errores reproducidos (con evidencia)

| # | Dónde | Qué pasa | Evidencia |
|---|-------|----------|-----------|
| 1 | Reseñas en «Dónde dormir» | `cityQ = loc.split(",")[0]` deja «mejores hoteles Santa Rosa opiniones de huéspedes» | Auditoría D1 21/11: TripAdvisor *Santa_Rosa_Sonoma_County_California* |
| 2 | «Buscar precios publicados» (viaje guardado) | Mismo corte: `"Hotel X" Santa Rosa precio…` | Código |
| 3 | Reels de la zona | Sin país; vuelven páginas `instagram.com/popular/…` y de Antioquia (Colombia) | Auditoría D1 17 y 21/11 |
| 4 | Booking/Airbnb | Solo texto. «Santa Rosa, Argentina» (IA sin provincia) → Booking abre **Santa Rosa de Calamuchita** | Playwright 24/11 |
| 5 | Noche de paso en Chile | Nominatim devuelve «Temuco, Araucanía» sin país y la app le pega «, Argentina» → Booking **0 resultados** | Playwright 24/11 |
| 6 | Noche de paso sin nombre | La fila se llama «Noche de paso, km 420 desde Mendoza»: Booking, Airbnb, Google Maps y reseñas buscan ese texto | Código (`lugarNoche` + `alojDeRuta`) |
| 7 | «Ver la ida/vuelta en Google Maps» | `gmDir` manda nombres: ambiguos y el «km N» no existe | Código |
| 8 | Fechas de Booking/Airbnb por fila | Se asignan en el orden en que la IA listó las filas (si pone la base antes que la noche de paso de ida, las fechas quedan corridas) y una fila con 0 noches igual pide 1 | Código |
| 9 | Auditoría y chequeo diario | Marcan «ok» cualquier resultado no vacío, aunque sea de otro país | D1: 16 de 16 «ok» con resultados de California y Colombia |

## Criterio de éxito (tests en `tests/js/lugares.test.js` y `tests/js/web.test.js`, fallan antes del arreglo)

- `lugarQ` conserva la provincia y suma el país solo si falta (Argentina por defecto; Chile, Uruguay, etc. se respetan).
- Reseñas, precios y reels arman la consulta con la localidad completa + país.
- `busquedaAloj` con coordenadas: Booking lleva `latitude/longitude` (`dest_type=latlong`) y Airbnb una caja
  `ne/sw` con `search_by_map=true`; sin coordenadas, el texto completo como hoy. Un texto de Chile no recibe «, Argentina».
- `coordsAloj` toma las coordenadas de la fila (noches de paso), del lugar guardado o de la caché de ubicaciones.
- `alojDeRuta` copia lat/lng de cada noche de paso a su fila.
- `nombreNominatim` agrega el país cuando no es Argentina.
- `gmDir` usa coordenadas cuando todas las paradas las tienen.
- `fechasAloj` ordena: noches de paso de ida, base(s), noches de paso de vuelta; 0 noches = sin fechas.
- Worker: `fueraDeZona` descarta resultados de otro país (título o URL), `normalizarWeb` descarta `instagram.com/popular|explore`,
  `/api/web` acepta `pais`, la auditoría registra `ok_filtrado`/`fuera_de_zona` y `resumenAuditoria` alerta. Chequeo diario
  `busqueda_zona` con «Santa Rosa, La Pampa».

## Invariantes

- Nunca se inventa una ciudad ni un país: sin dato, se deja el texto como está.
- Todo link sigue pasando por `/ir` (hosts permitidos sin cambios) y `safeUrl`.
- Sin cambios de diseño: solo cambian destinos de enlaces y resultados.

## Verificado en vivo (Playwright, 24/11)

- Booking `ss=Santa Rosa, La Pampa, Argentina` → La Pampa (OK); `ss=Santa Rosa, Argentina` → Calamuchita (mal);
  con `latitude/longitude` → «Santa Rosa, La Pampa, Argentina: 57 alojamientos».
- Airbnb con caja `ne/sw` → «110 alojamientos dentro de la zona del mapa» (Santa Rosa, LP).
- Booking `ss=Temuco, Araucanía, Argentina` → 0 propiedades.
