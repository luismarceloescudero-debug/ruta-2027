# Candado de recursos del Worker (auditoría 2/12/2026, mejora 2 de 3)

## Objetivo
Que nadie pueda inventarse un código de sincronización y gastar los recursos gratis de la app: espacio de D1, el cupo diario
de OpenRouteService y las escrituras de KV. Si pasara, al dueño se le cortaría el guardado y los mapas.

## Hallazgos que cubre (`security-auditor`, 2/12)
1. `PUT /api/datos/:id` acepta cualquier código bien formado (130 bits; inventar uno es gratis). El único tope es por IP o /64,
   y con una IPv6 /48 hay miles de /64.
2. `POST /api/ruta`: el tope de 100 por día es por código, así que cada código inventado trae 100 más, y cada ruta nueva
   escribe en KV.
3. `GET /api/salud` muestra el detalle interno (conteos y errores) a cualquier código.

## Regla nueva
«Habilitado» = el `u` está en `IA_USUARIOS`, o la persona entró con GitHub (cookie; ya filtrada por `GITHUB_PERMITIDOS`).
- `PUT /api/datos/:id` sin habilitar → 403 `{code:"no_habilitado"}`. Leer (`GET`) y borrar lo propio siguen abiertos.
- `POST /api/ruta` sin habilitar → 403 `{code:"no_habilitado"}` (el cliente sigue con OSRM, que es el principal).
- `GET /api/salud`: el detalle solo para habilitados; el resto ve el semáforo.
- La app muestra «Tu código todavía no está habilitado para guardar en la nube…» (`AVISOS_GUARDADO.no_habilitado`).

## Criterio de éxito
- Tests en `tests/js/worker.test.js` que fallan hoy: PUT con código fuera de la lista = 403; con cookie de GitHub = 200;
  `/api/ruta` fuera de la lista = 403 sin llamar a ORS; `/api/salud` con código fuera de la lista no muestra el detalle.
- La prueba en vivo de `publicar.yml` comprueba que un código inventado NO escribe (403) y sí lee (200, vacío).
- `verificar_vivo.py verificar.json` en verde después del deploy.

## Invariantes
- El dueño (su ID está en `IA_USUARIOS`) guarda igual que antes.
- Los topes por IP siguen; la huella `/version` cambia y la CI redespliega el Worker con `CLOUDFLARE_API_TOKEN`.

## Fuera de alcance (pendiente)
- Login bloqueable llenando `oauth_estados` (contar por /48, desalojar el más viejo).
- `frame-ancestors` con `localhost` (lo usa la app móvil en desarrollo).
- Que `/api/estado` diga si el código escribe, para mostrarlo en Cuentas antes de fallar.

## REA
Firebase y Supabase separan «leer lo propio» de «escribir» con reglas por usuario y listas de permitidos en apps chicas;
se toma la idea, no código.
