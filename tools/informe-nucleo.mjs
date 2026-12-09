// Informe visual de comparar-nucleo.mjs: un solo HTML, SVG en linea, sin librerias, claro y oscuro, celular y compu.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const COLOR = { "igual": "var(--ok)", "redondeo aceptado": "var(--info)", "error de JS: PN-NOCHES": "var(--mal)", "sin explicar": "var(--alerta)" };
const pesos = c => c == null || c === "null" ? "sin dato" : "$" + (Number(c) / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 });

export function informe(d) {
  const fns = [...new Set(d.porClase.map(r => r.fn))];
  const barras = fns.map((fn, i) => {
    const filas = d.porClase.filter(r => r.fn === fn), tot = filas.reduce((a, r) => a + r.n, 0); let x = 0;
    const seg = filas.map(r => { const w = r.n / tot * 100, s = `<rect x="${x}%" y="${i * 34 + 20}" width="${w}%" height="18" rx="3" fill="${COLOR[r.clase] || "var(--mute)"}"><title>${esc(fn)}: ${esc(r.clase)}, ${r.n} casos</title></rect>`; x += w; return s; }).join("");
    return `<text x="0" y="${i * 34 + 14}" class="et">${esc(fn)} · ${tot} casos</text>${seg}`;
  }).join("");
  const max = Math.max(...d.hist.map(h => h.n), 1), orden = ["0", "1", "2-100", "101-100000", "mas"];
  const hist = orden.map((k, i) => { const n = (d.hist.find(h => h.cubo === k) || { n: 0 }).n, h = Math.max(n ? 3 : 0, n / max * 110);
    return `<g><rect x="${i * 74 + 8}" y="${130 - h}" width="58" height="${h}" rx="4" fill="var(--acento)"/><text x="${i * 74 + 37}" y="${126 - h}" text-anchor="middle" class="et">${n}</text><text x="${i * 74 + 37}" y="148" text-anchor="middle" class="et mute">${k}</text></g>`; }).join("");
  const leyenda = Object.entries(COLOR).map(([k, c]) => `<span><i style="background:${c}"></i>${esc(k)}</span>`).join("");
  const errores = d.errores.length ? d.errores.map(e => `<tr><td>${esc(e.nota)}</td><td class="n">${pesos(e.js)}</td><td class="n">${pesos(e.py)}</td></tr>`).join("")
    : `<tr><td colspan="3" class="mute">Sin errores reales en esta corrida.</td></tr>`;
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Núcleo: JS contra cuenta exacta</title>
<style>:root{color-scheme:light dark;--bg:light-dark(#f6f7f9,#0f1216);--card:light-dark(#fff,#181c22);--ink:light-dark(#14181f,#eef1f5);--mute:light-dark(#5b6573,#9aa5b4);--line:light-dark(#e3e7ec,#262c35);
--acento:light-dark(#2f6fed,#6b9bff);--ok:light-dark(#1f9d6b,#3ecf94);--info:light-dark(#2f6fed,#6b9bff);--mal:light-dark(#d6453d,#ff7a72);--alerta:light-dark(#c47f00,#ffc24a)}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;padding:clamp(16px,4vw,48px)}
main{max-width:1000px;margin:auto;display:grid;gap:16px}h1{font-size:clamp(24px,4vw,34px);margin:0;letter-spacing:-.02em}p{margin:4px 0;color:var(--mute)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px}
.kpi b{display:block;font-size:30px;line-height:1.1;font-variant-numeric:tabular-nums}.kpi span,.mute{color:var(--mute);font-size:14px}h2{font-size:17px;margin:0 0 10px}
svg{width:100%;height:auto;overflow:visible}.et{font:13px system-ui;fill:var(--ink)}.et.mute{fill:var(--mute)}.leg{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:14px;margin-top:8px}.leg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:8px 6px;border-bottom:1px solid var(--line);text-align:left}.n{text-align:right;font-variant-numeric:tabular-nums}.cero b{color:var(--ok)}.pos b{color:var(--alerta)}</style>
<main><header><h1>Núcleo de cuentas: JS contra cuenta exacta</h1><p>${esc(d.fecha)} · semilla ${d.semilla} · datos reales privados, no van al repo</p></header>
<section class="kpis"><div class="card kpi"><b>${d.total}</b><span>casos (${d.reales} reales)</span></div>
<div class="card kpi ${d.sinExp ? "pos" : "cero"}"><b>${d.sinExp}</b><span>diferencias sin explicar</span></div>
<div class="card kpi"><b>${d.errores.length}</b><span>errores reales de JS</span></div>
<div class="card kpi"><b>${d.msJs.toFixed(0)} ms</b><span>JS · exacto en Python: ${d.msPy.toFixed(0)} ms</span></div></section>
<section class="card"><h2>Resultado por cuenta</h2><svg viewBox="0 0 360 ${fns.length * 34 + 10}" role="img" aria-label="Casos por cuenta y clase de diferencia">${barras}</svg><div class="leg">${leyenda}</div></section>
<section class="card"><h2>Tamaño de la diferencia (centavos)</h2><svg viewBox="0 0 380 156" role="img" aria-label="Histograma de diferencias en centavos">${hist}</svg><p>Hasta 1 centavo por fila se acepta como redondeo de coma flotante.</p></section>
<section class="card"><h2>Errores reales encontrados en JS</h2><table><tr><th>Texto del precio</th><th class="n">JS</th><th class="n">Exacto</th></tr>${errores}</table></section>
<p class="mute">Cifras de control (San Rafael 2.510.646 y Villa Traful 3.038.391): pendientes hasta cargar las entradas de las escapadas.</p></main></html>`;
}
