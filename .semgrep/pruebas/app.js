// Casos de prueba de .semgrep/reglas.yml (no es codigo de la app; semgrep --test los lee).
// ruleid: r27-eval
eval("1+1");
// ruleid: r27-eval
const f = new Function("return 1");
// ruleid: r27-eval
setTimeout("alerta()", 10);
// ok: r27-eval
setTimeout(() => 1, 10);
// ruleid: r27-html-crudo
document.write("<p>x</p>");
// ruleid: r27-html-crudo
el.insertAdjacentHTML("beforeend", texto);
// ok: r27-html-crudo
el.textContent = texto;
