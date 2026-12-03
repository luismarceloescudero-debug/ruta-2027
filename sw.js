// Service worker de Ruta 2027: app shell offline.
// El nombre del cache se deriva del hash del index.html servido: cuando cambia la app,
// cambia el hash, se crea un cache nuevo y en "activate" se borran los anteriores.
// Los archivos del OCR (varios MB) se guardan aparte, la primera vez que se usan, y sobreviven a los cambios de version de la app.
const CACHE_OCR = "ruta-2027-ocr";
const SHELL = ["/", "/manifest.webmanifest",
  "/icons/icon-192.png", "/icons/icon-512.png",
  "/icons/icon-maskable-192.png", "/icons/icon-maskable-512.png", "/icons/apple-touch-icon.png",
  "/fonts/archivo-latin.woff2", "/fonts/atkinson-hyperlegible-400.woff2", "/fonts/atkinson-hyperlegible-700.woff2"];

const RUTAS_DEL_WORKER = /^\/(ir|auth|api|version|_publicar)(\/|$)/;

async function hashDe(buf) {
  const d = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
async function nombreCache() {
  try {
    const r = await fetch("/", { cache: "no-cache" });
    if (!r.ok) return null;
    return "ruta-2027-" + await hashDe(await r.clone().arrayBuffer());
  } catch { return null; }
}

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const nombre = (await nombreCache()) || "ruta-2027-offline";
    const cache = await caches.open(nombre);
    await cache.addAll(SHELL);
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const nombre = (await nombreCache()) || "ruta-2027-offline";
    const claves = await caches.keys();
    await Promise.all(claves.filter((k) => k !== nombre && k !== CACHE_OCR).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  // Rutas dinamicas del Worker: las resuelve el navegador (redirecciones de /ir y de /auth/, API, version).
  // Si el SW las atendiera, una redireccion llegaria como "opaqueredirect" (ok=false) y se serviria la portada.
  if (RUTAS_DEL_WORKER.test(u.pathname)) return;
  // Navegacion: red primero para ver siempre la ultima version; cae al cache sin conexion.
  if (e.request.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const r = await fetch(e.request);
        // Una redireccion (opaqueredirect) es una respuesta valida: se entrega tal cual, nunca se cambia por la portada.
        if (r.ok || r.type === "opaqueredirect") return r;
      } catch { /* sin red */ }
      const c = await caches.match("/");
      return c || Response.error();
    })());
    return;
  }
  // OCR: cache propio, cache primero; lo que baja bien se guarda para la proxima (y para usarlo sin conexion).
  if (u.pathname.startsWith("/ocr/")) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE_OCR);
      const guardado = await cache.match(e.request);
      if (guardado) return guardado;
      const r = await fetch(e.request);
      if (r.ok) cache.put(e.request, r.clone()).catch(() => {});
      return r;
    })());
    return;
  }
  // Estaticos: cache primero, red como respaldo.
  e.respondWith((async () => {
    const c = await caches.match(e.request);
    return c || fetch(e.request);
  })());
});
