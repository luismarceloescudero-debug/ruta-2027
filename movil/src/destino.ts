export type Destino = "adentro" | "navegador" | "sistema" | "app" | "bloqueado";

// Esquemas que se pasan al sistema (Linking). El resto (intent:, file:, javascript:...) no se abre.
const SISTEMA = new Set(["mailto", "tel", "sms", "geo", "whatsapp"]);

// Hosts que Android entrega a su app (App Links): Instagram, Maps y WhatsApp.
const APP_HOSTS = new Set(["instagram.com", "www.instagram.com", "maps.google.com", "maps.app.goo.gl", "wa.me"]);
const esApp = (host: string, ruta: string) =>
  APP_HOSTS.has(host) || ((host === "google.com" || host === "www.google.com") && (ruta === "/maps" || ruta.startsWith("/maps/")));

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
  const ruta = /^https?:\/\/[^/?#]+(\/[^?#]*)?/i.exec(url)?.[1] ?? "/";
  if (a.includes("@")) return "navegador";
  if (a !== autoridad(sitio)) return esApp(a, ruta) ? "app" : "navegador";
  // /ir redirige a un sitio externo: que lo abra el navegador, no el WebView.
  return ruta === "/ir" || ruta.startsWith("/ir/") ? "navegador" : "adentro";
}
