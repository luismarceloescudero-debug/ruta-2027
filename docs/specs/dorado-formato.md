# Set dorado: formato de cada viaje real

Archivo `tests/fixtures/dorado.json` (público en el repo: **nada de datos personales ni nombres de alojamientos de contacto**; solo lo necesario para medir el error).
Un caso por viaje que el dueño ya hizo:

```json
{
  "id": "mza-sanrafael-2026-07",
  "origen":  { "nombre": "Mendoza", "lat": -32.89, "lng": -68.85, "pais": "Argentina" },
  "destino": { "nombre": "San Rafael", "lat": -34.62, "lng": -68.33, "pais": "Argentina" },
  "desde": "2026-07-10", "hasta": "2026-07-14", "personas": 2, "transporte": "auto",
  "alojamientoTexto": "$120.000 la noche",
  "real": { "moneda": "ARS", "km": 410, "nafta": 52000, "peajes": 6000, "alojamiento": 480000, "comida": 300000, "actividades": 80000, "total": 918000 }
}
```

- `real.*` es lo que se pagó de verdad (ARS al cambio del día; si fue en otra moneda, anotarlo en `real.moneda` y el total ya convertido).
- `alojamientoTexto` es lo que decía el reel o la publicación (la app lo lee con `precioNoche`).
- El test mide, por rubro y total, el error porcentual medio (MAPE) y cuántos casos caen dentro del rango. Falla si el MAPE empeora más de 2 puntos respecto de `dorado-linea-base.json`.
