// Informe visual de comparar-nucleo.mjs: un solo HTML, SVG en linea, sin librerias, claro y oscuro, celular y compu.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const COLOR = { "igual": "var(--green)", "redondeo aceptado": "var(--lake)", "error de JS": "var(--roca)", "sin explicar": "var(--ruta)" };
const pesos = c => c == null || c === "null" ? "sin dato" : "$" + (Number(c) / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 });

export function informe(d) {
  const fns = [...new Set(d.porClase.map(r => r.fn))];
  const barras = fns.map((fn, i) => {
    const filas = d.porClase.filter(r => r.fn === fn), tot = filas.reduce((a, r) => a + r.n, 0); let x = 0;
    const seg = filas.map(r => { const w = r.n / tot * 100, s = `<rect x="${x}%" y="${i * 34 + 20}" width="${w}%" height="18" rx="3" fill="${COLOR[r.clase.startsWith("error de JS") ? "error de JS" : r.clase] || "var(--mute)"}"><title>${esc(fn)}: ${esc(r.clase)}, ${r.n} casos</title></rect>`; x += w; return s; }).join("");
    return `<text x="0" y="${i * 34 + 14}" class="et">${esc(fn)} · ${tot} casos</text>${seg}`;
  }).join("");
  const max = Math.max(...d.hist.map(h => h.n), 1), orden = ["0", "1", "2-100", "101-100000", "mas"];
  const hist = orden.map((k, i) => { const n = (d.hist.find(h => h.cubo === k) || { n: 0 }).n, h = Math.max(n ? 3 : 0, n / max * 110);
    return `<g><rect x="${i * 74 + 8}" y="${130 - h}" width="58" height="${h}" rx="4" fill="var(--lake)"/><text x="${i * 74 + 37}" y="${126 - h}" text-anchor="middle" class="et">${n}</text><text x="${i * 74 + 37}" y="148" text-anchor="middle" class="et mute">${k}</text></g>`; }).join("");
  const leyenda = Object.entries(COLOR).map(([k, c]) => `<span><i style="background:${c}"></i>${esc(k)}</span>`).join("");
  const errores = d.errores.length ? d.errores.map(e => `<tr><td>${esc(e.nota)}</td><td class="n">${pesos(e.js)}</td><td class="n">${pesos(e.py)}</td></tr>`).join("")
    : `<tr><td colspan="3" class="mute">Sin errores reales en esta corrida.</td></tr>`;
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Núcleo: JS contra cuenta exacta</title>
<style>:root{color-scheme:light dark;--paper:#E9F0F5;--card:#FFFFFF;--card2:#F3F7FA;--ink:#172033;--muted:#55627A;--line:#D3DEE7;--lake:#0E7C86;--lake-soft:#D6EEF0;--ruta:#F2B705;--gas:#B86E00;--roca:#B23A27;--violet:#5A4FA0;--violet-soft:#E7E4F6;--green:#2E7D4F;--green-soft:#DCEFE3;--shadow:0 1px 2px rgba(23,32,51,.06),0 6px 18px rgba(23,32,51,.07)}
@media(prefers-color-scheme:dark){:root{--paper:#142038;--card:#1D2D4D;--card2:#24385E;--ink:#EEF2FA;--muted:#A9B7D4;--line:#33476F;--lake:#4FD1C5;--lake-soft:#1E4A5A;--ruta:#F6C445;--gas:#F2B25C;--roca:#FF8A73;--violet:#ABA0F2;--violet-soft:#33305F;--green:#7BCF9C;--green-soft:#1F4638;--shadow:0 1px 2px rgba(0,0,0,.25),0 8px 22px rgba(0,0,0,.25)}}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:1rem/1.5 "Atkinson Hyperlegible",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;padding:clamp(16px,4vw,48px)}
main{max-width:1000px;margin:auto;display:grid;gap:14px}h1,h2{font-family:Archivo,"Arial Narrow",system-ui,sans-serif}h1{font-size:clamp(26px,4.4vw,38px);margin:6px 0 0;letter-spacing:-.01em;line-height:1.1}p{margin:4px 0;color:var(--muted)}
.pill{display:inline-block;border-radius:999px;padding:3px 12px;font-size:.8rem;font-weight:800;background:var(--violet-soft)}.pill.ok{background:var(--green-soft);color:var(--green)}.pill.mal{background:var(--ruta);color:#172033}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.card{background:var(--card);border:0;border-radius:18px;padding:18px;box-shadow:var(--shadow)}
.kpi b{display:block;font:800 clamp(26px,4vw,34px)/1.1 Archivo,system-ui,sans-serif;font-variant-numeric:tabular-nums}.kpi span,.mute{color:var(--muted);font-size:.875rem}h2{font-size:1.1rem;margin:0 0 10px}
svg{width:100%;height:auto;overflow:visible}.et{font:13px "Atkinson Hyperlegible",system-ui;fill:var(--ink)}.et.mute{fill:var(--muted)}.leg{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:.875rem;margin-top:10px}.leg i{display:inline-block;width:12px;height:12px;border-radius:4px;margin-right:6px}
table{width:100%;border-collapse:collapse;font-size:.875rem}td,th{padding:8px 6px;border-bottom:1px solid var(--line);text-align:left}.n{text-align:right;font-variant-numeric:tabular-nums}.cero b{color:var(--green)}.pos b{color:var(--gas)}</style>
<main><header><span class="pill ${d.sinExp ? "mal" : "ok"}">${d.sinExp ? d.sinExp + " sin explicar" : "Todo coincide"}</span><h1>Núcleo de cuentas: JS contra cuenta exacta</h1><p>${esc(d.fecha)} · semilla ${d.semilla} · datos reales privados, no van al repo</p></header>
<section class="kpis"><div class="card kpi"><b>${d.total}</b><span>casos (${d.reales} reales)</span></div>
<div class="card kpi ${d.sinExp ? "pos" : "cero"}"><b>${d.sinExp}</b><span>diferencias sin explicar</span></div>
<div class="card kpi"><b>${d.errores.length}</b><span>errores reales de JS</span></div>
<div class="card kpi"><b>${d.msJs.toFixed(0)} ms</b><span>JS · exacto en Python: ${d.msPy.toFixed(0)} ms${d.msRs == null ? "" : " · Rust: " + d.msRs.toFixed(0) + " ms"}</span></div></section>
<section class="card"><h2>Resultado por cuenta</h2><svg style="max-width:480px" viewBox="0 0 360 ${fns.length * 34 + 10}" role="img" aria-label="Casos por cuenta y clase de diferencia">${barras}</svg><div class="leg">${leyenda}</div></section>
<section class="card"><h2>Tamaño de la diferencia (centavos)</h2><svg viewBox="0 0 380 156" role="img" aria-label="Histograma de diferencias en centavos">${hist}</svg><p>Hasta 1 centavo por fila se acepta como redondeo de coma flotante.</p></section>
<section class="card"><h2>Errores reales encontrados en JS</h2><table><tr><th>Texto del precio</th><th class="n">JS</th><th class="n">Exacto</th></tr>${errores}</table></section>
<p class="mute">Cifras de control (San Rafael 2.510.646 y Villa Traful 3.038.391): pendientes hasta cargar las entradas de las escapadas.</p></main></html>`;
}
