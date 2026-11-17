export type Destino = "adentro" | "navegador" | "sistema" | "bloqueado";

// Esquemas que se pasan al sistema (Linking). El resto (intent:, file:, javascript:...) no se abre.
const SISTEMA = new Set(["mailto", "tel", "sms", "geo", "whatsapp"]);

// Dónde abrir una URL que quiere cargar el WebView.
// adentro: el propio sitio; navegador: web externa (expo-web-browser); sistema: Linking; bloqueado: nada.
export function destino(url: string, sitio: string): Destino {
  const esquema = /^([a-z][a-z0-9+.-]*):/i.exec(url)?.[1].toLowerCase();
  if (!esquema) return "bloqueado";
  if (esquema === "about" || esquema === "data" || esquema === "blob") return "adentro";
  if (esquema !== "http" && esquema !== "https") return SISTEMA.has(esquema) ? "sistema" : "bloqueado";

  // Autoridad completa (usuario@host:puerto): con "@" el host real es otro, así que nunca es el sitio.
  const autoridad = (u: string) => /^https?:\/\/([^/?#]*)/i.exec(u)?.[1].toLowerCase() ?? "";
  const a = autoridad(url);
  if (a.includes("@") || a !== autoridad(sitio)) return "navegador";
  // /ir redirige a un sitio externo: que lo abra el navegador, no el WebView.
  const ruta = /^https?:\/\/[^/?#]+(\/[^?#]*)?/i.exec(url)?.[1] ?? "/";
  return ruta === "/ir" || ruta.startsWith("/ir/") ? "navegador" : "adentro";
}
