export type Destino = "adentro" | "navegador" | "sistema";

// Dónde abrir una URL que quiere cargar el WebView.
// adentro: el propio sitio; navegador: web externa (expo-web-browser); sistema: Linking (mailto:, geo:, intent:...).
export function destino(url: string, sitio: string): Destino {
  const esquema = /^([a-z][a-z0-9+.-]*):/i.exec(url)?.[1].toLowerCase();
  if (!esquema) return "sistema";
  if (esquema === "about" || esquema === "data" || esquema === "blob") return "adentro";
  if (esquema !== "http" && esquema !== "https") return "sistema";

  const host = (u: string) => /^https?:\/\/([^/?#:]+)/i.exec(u)?.[1].toLowerCase();
  if (host(url) !== host(sitio)) return "navegador";
  // /ir redirige a un sitio externo: que lo abra el navegador, no el WebView.
  const ruta = /^https?:\/\/[^/?#]+(\/[^?#]*)?/i.exec(url)?.[1] ?? "/";
  return ruta === "/ir" || ruta.startsWith("/ir/") ? "navegador" : "adentro";
}
