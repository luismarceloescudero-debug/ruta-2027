#!/usr/bin/env python3
"""Verifica un sitio EN VIVO contra una lista de chequeos (JSON) y deja evidencia. Solo libreria estandar.
Uso: python tools/verificar_vivo.py verificar.json [--evidencia evidencia]
Cada chequeo: {"nombre", "ruta", "metodo"?, "estado"?, "sin_redirigir"? (true: no sigue redirecciones; el estado es el del 302), "tipo_contiene"?, "cuerpo_contiene"?,
               "cabecera_contiene": {"nombre-cabecera": "texto"}, "cabecera_no_contiene": {"nombre-cabecera": "texto"}, "json_igual": {"campo": "valor"}}
Un valor "@sha256:ruta/al/archivo" se reemplaza por el sha256 (hex) de ese archivo con saltos LF; con un comodin
("@sha256:worker/*.js") es la huella de todos esos archivos juntos (tools/huella_worker.py), asi la CI detecta un Worker
desplegado con codigo viejo. Sale con codigo 1 si algo falla.
Escribe <evidencia>/<fecha>.json y, en GitHub Actions, la tabla en el resumen del job."""
import hashlib, json, os, sys, time, urllib.request, urllib.error

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from huella_worker import huella


def sha256_archivo(ruta):
    with open(ruta, "rb") as f:
        return hashlib.sha256(f.read().replace(b"\r\n", b"\n")).hexdigest()


def resolver(valor):
    if isinstance(valor, str) and valor.startswith("@sha256:"):
        ruta = valor[len("@sha256:"):]
        return huella(ruta) if "*" in ruta else sha256_archivo(ruta)
    return valor


class _SinRedireccion(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None  # la redireccion llega como HTTPError con su estado (302) y su cabecera location


def pedir(base, ch):
    req = urllib.request.Request(base.rstrip("/") + ch["ruta"], method=ch.get("metodo", "GET"),
                                 headers={"User-Agent": "verificar-vivo/1", "Cache-Control": "no-cache"})
    abrir = urllib.request.build_opener(_SinRedireccion).open if ch.get("sin_redirigir") else urllib.request.urlopen
    try:
        with abrir(req, timeout=20) as r:
            return r.status, dict((k.lower(), v) for k, v in r.headers.items()), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict((k.lower(), v) for k, v in e.headers.items()), e.read()


def pedir_con_reintento(base, ch, intentos=3):
    """Un timeout o un corte suelto de red no es una falla del sitio: se reintenta (solo errores de red, nunca un estado distinto)."""
    for n in range(intentos):
        try:
            return pedir(base, ch)
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
            if n == intentos - 1:
                raise
            time.sleep(2 * (n + 1))


def verificar(base, ch):
    fallas = []
    try:
        estado, cab, cuerpo = pedir_con_reintento(base, ch)
    except Exception as e:
        return [f"sin respuesta: {e}"], None
    if estado != ch.get("estado", 200):
        fallas.append(f"estado {estado} (esperado {ch.get('estado', 200)})")
    if "tipo_contiene" in ch and ch["tipo_contiene"].lower() not in cab.get("content-type", "").lower():
        fallas.append(f"content-type '{cab.get('content-type')}' no contiene '{ch['tipo_contiene']}'")
    texto = cuerpo.decode("utf-8", "replace")
    if "cuerpo_contiene" in ch and ch["cuerpo_contiene"] not in texto:
        fallas.append(f"el cuerpo no contiene '{ch['cuerpo_contiene']}'")
    for nombre, esperado in (ch.get("cabecera_contiene") or {}).items():
        if esperado not in cab.get(nombre.lower(), ""):
            fallas.append(f"cabecera {nombre} no contiene '{esperado}'")
    for nombre, prohibido in (ch.get("cabecera_no_contiene") or {}).items():
        if prohibido in cab.get(nombre.lower(), ""):
            fallas.append(f"cabecera {nombre} contiene '{prohibido}' y no deberia")
    if "json_igual" in ch:
        try:
            j = json.loads(texto)
            for campo, valor in ch["json_igual"].items():
                esperado = resolver(valor)
                if j.get(campo) != esperado:
                    fallas.append(f"json.{campo} = {str(j.get(campo))[:20]!r} (esperado {str(esperado)[:20]!r}): el servicio en vivo no es el del repo")
        except Exception as e:
            fallas.append(f"no es JSON: {e}")
    return fallas, estado


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    cfg = json.load(open(sys.argv[1], encoding="utf-8"))
    carpeta = sys.argv[sys.argv.index("--evidencia") + 1] if "--evidencia" in sys.argv else "evidencia"
    base = cfg["base"]
    filas, malos = [], 0
    for ch in cfg["chequeos"]:
        fallas, estado = verificar(base, ch)
        ok = not fallas
        malos += 0 if ok else 1
        filas.append({"chequeo": ch["nombre"], "ruta": ch["ruta"], "estado": estado, "ok": ok, "fallas": fallas})
        print(("OK   " if ok else "FALLA"), ch["nombre"], "" if ok else "-> " + "; ".join(fallas))
    os.makedirs(carpeta, exist_ok=True)
    ev = {"base": base, "fecha": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "ok": malos == 0, "chequeos": filas}
    with open(os.path.join(carpeta, time.strftime("%Y-%m-%d") + ".json"), "w", encoding="utf-8") as f:
        json.dump(ev, f, ensure_ascii=False, indent=1)
    resumen = os.environ.get("GITHUB_STEP_SUMMARY")
    if resumen:
        with open(resumen, "a", encoding="utf-8") as f:
            f.write(f"### Verificacion en vivo de {base}\n\n| Chequeo | Resultado | Detalle |\n|---|---|---|\n")
            for r in filas:
                f.write(f"| {r['chequeo']} | {'OK' if r['ok'] else 'FALLA'} | {'; '.join(r['fallas'])} |\n")
    print(f"\n{len(filas) - malos}/{len(filas)} chequeos en verde")
    return 1 if malos else 0


sys.exit(main())
