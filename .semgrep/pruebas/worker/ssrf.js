// Casos de prueba de las reglas del Worker (no es codigo del Worker).
export async function malo(req, url) {
  const b = await req.json();
  // ruleid: r27-worker-fetch-del-usuario
  await fetch(b.destino);
  // ruleid: r27-worker-fetch-del-usuario
  await fetch("https://" + url.searchParams.get("host") + "/x");
  // ok: r27-worker-fetch-del-usuario
  await fetch("https://api.tavily.com/search", { method: "POST", body: JSON.stringify({ query: b.q }) });
  // ruleid: r27-worker-azar-debil
  return Math.random();
}
