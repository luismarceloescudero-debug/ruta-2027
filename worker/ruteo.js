// Rutas por caminos con OpenRouteService (respaldo de OSRM): POST /api/ruta.
import { resp, sha, usoHoy, tope, topeResp } from "./comun.js";

const TOPE_RUTA = 100; // rutas por usuario y por dia (RUTA_TOPE_DIA); ORS gratis da 2.000/dia en total

export async function apiRuta(req, env, u) {
  if (!env.ORS_API_KEY) return resp({ code: "sin_ruteo" }, 503);
  let b; try { b = await req.json(); } catch { return resp({ code: "invalido" }, 400); }
  const cs = b && b.coords;
  if (!Array.isArray(cs) || cs.length < 2 || cs.length > 8 || !cs.every((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 90 && Math.abs(c[1]) <= 180)) return resp({ code: "invalido" }, 400);
  const pts = cs.map((c) => [+(+c[1]).toFixed(4), +(+c[0]).toFixed(4)]), clave = "ruta:" + (await sha(JSON.stringify(pts)));
  try { const c = await env.SITIO.get(clave); if (c) return resp(JSON.parse(c)); } catch {}
  if ((await usoHoy(env, u + ":ruta")) > tope(env.RUTA_TOPE_DIA, TOPE_RUTA)) return topeResp("ruta", tope(env.RUTA_TOPE_DIA, TOPE_RUTA));
  try {
    const r = await fetch("https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson", { method: "POST", headers: { authorization: env.ORS_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ coordinates: pts, geometry_simplify: true }), signal: AbortSignal.timeout(15000) });
    if (!r.ok) return resp({ code: "ruteo_error" }, 502);
    const f = (await r.json()).features[0], sm = f.properties.summary, sg = f.properties.segments, co = f.geometry.coordinates;
    if (![sm.distance, sm.duration].every(Number.isFinite) || !Array.isArray(sg) || !sg.length || !sg.every((x) => Number.isFinite(x.distance) && Number.isFinite(x.duration)) || !Array.isArray(co)) return resp({ code: "ruteo_error" }, 502);
    const out = { prov: "ors", atrib: "© openrouteservice.org by HeiGIT | Map data © OpenStreetMap contributors", routes: [{ distance: sm.distance, duration: sm.duration, legs: sg.map((x) => ({ distance: x.distance, duration: x.duration })), geometry: { coordinates: co.slice(0, 3000) } }] };
    try { await env.SITIO.put(clave, JSON.stringify(out), { expirationTtl: 7 * 86400 }); } catch {}
    return resp(out);
  } catch { return resp({ code: "ruteo_error" }, 502); }
}
