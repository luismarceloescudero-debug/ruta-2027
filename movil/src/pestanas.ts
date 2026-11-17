// Lógica pura de la barra de pestañas nativa (mismas 5 secciones que `nav.tabs` de la web).
export type PestanaId = "planear" | "lugares" | "viajes" | "tips" | "cuentas";

// `d`: paths SVG copiados de index.html (viewBox 0 0 24 24); `c`: círculos [cx, cy, r].
export const PESTANAS: { id: PestanaId; titulo: string; d: string; c?: [number, number, number] }[] = [
  { id: "planear", titulo: "Planear", d: "M4 19h16M7 19V9l5-4 5 4v10M10 19v-5h4v5" },
  { id: "lugares", titulo: "Lugares", d: "M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z", c: [12, 9.5, 2.5] },
  { id: "viajes", titulo: "Viajes", d: "M3 17l6-10 4 6 3-4 5 8z" },
  { id: "tips", titulo: "Tips", d: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z" },
  { id: "cuentas", titulo: "Cuentas", d: "M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6", c: [12, 8, 4] },
];

const esId = (x: unknown): x is PestanaId => typeof x === "string" && PESTANAS.some((p) => p.id === x);

export function jsIrA(id: string): string | null {
  if (!esId(id)) return null;
  return `document.querySelector('nav.tabs [data-tab="${id}"]')?.click();true;`;
}

export const cssOcultarNav =
  "nav.tabs{display:none!important}body{padding-left:0!important;padding-bottom:0!important}:root{--rail:0px!important}.go{bottom:16px!important}.fab{bottom:16px!important}";

// Antes de cargar el contenido: el <style> va a documentElement (el head puede no existir todavía).
export const JS_ANTES = `(function(){var css=${JSON.stringify(cssOcultarNav)};function poner(){if(document.getElementById('rn-ocultar-nav'))return;var s=document.createElement('style');s.id='rn-ocultar-nav';s.textContent=css;(document.head||document.documentElement).appendChild(s);}if(document.documentElement)poner();document.addEventListener('DOMContentLoaded',poner);})();true;`;

// Después de cargar: avisa la pestaña activa al nativo (inicial, click y cambios de aria-current).
export const JS_SINCRONIA = `(function(){if(window.__rnTabs)return;window.__rnTabs=1;var nav=document.querySelector('nav.tabs');if(!nav)return;function enviar(){var b=nav.querySelector('button[aria-current="page"]');var t=b&&b.getAttribute('data-tab');if(t&&window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({tab:t}));}nav.querySelectorAll('button').forEach(function(b){b.addEventListener('click',function(){setTimeout(enviar,0);});});new MutationObserver(enviar).observe(nav,{attributes:true,attributeFilter:['aria-current'],subtree:true});enviar();})();true;`;

export function parseMensaje(s: string): PestanaId | null {
  try {
    const o = JSON.parse(s);
    return o && typeof o === "object" && esId(o.tab) ? o.tab : null;
  } catch {
    return null;
  }
}
