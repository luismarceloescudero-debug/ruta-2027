#!/usr/bin/env python3
"""Sirve el repo como lo sirve Cloudflare: con gzip en los tipos de texto.

`python -m http.server` manda todo sin comprimir. Medido asi, Lighthouse ve
viajar los 297 441 bytes de `index.html` completos, cuando en el sitio real
viajan comprimidos (~75 KB). El presupuesto de rendimiento tiene que medirse
sobre el camino que existe en produccion, o el numero no se puede comparar con
nada.

Uso:  python tests/e2e/servir.py [puerto]     (por defecto 8080, en 127.0.0.1)

Solo stdlib (http.server + gzip). No se instala nada y no escribe en el repo.
Es para los tests: no manda cabeceras de cache ni atiende Range.
"""
import gzip
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

# Lo mismo que comprime Cloudflare: texto. Las imagenes y las fuentes ya vienen comprimidas.
TIPOS = (
    "text/", "application/javascript", "application/json", "application/manifest+json",
    "image/svg+xml", "application/xml",
)
MINIMO = 1024  # comprimir 200 bytes sale mas grande que el original


class Comprimido(SimpleHTTPRequestHandler):
    def do_GET(self):
        ruta = self.translate_path(self.path)
        if os.path.isdir(ruta):
            ruta = os.path.join(ruta, "index.html")
        tipo = self.guess_type(ruta)
        if (
            not os.path.isfile(ruta)
            or not tipo.startswith(TIPOS)
            or os.path.getsize(ruta) < MINIMO
            or "gzip" not in self.headers.get("Accept-Encoding", "")
        ):
            return super().do_GET()
        with open(ruta, "rb") as fh:
            datos = gzip.compress(fh.read(), 6)
        self.send_response(200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(datos)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(datos)

    def end_headers(self):
        # Sin esto, la segunda y la tercera corrida de Lighthouse reciben 304 y miden una visita
        # repetida en vez de la primera: daba 2843, 2254 y 1154 ms de LCP en el mismo commit.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, formato, *args):  # el run de la CI no necesita una linea por pedido
        pass


def main(puerto=8080):
    servidor = ThreadingHTTPServer(("127.0.0.1", puerto), Comprimido)
    print(f"sirviendo {os.getcwd()} en http://127.0.0.1:{puerto} (gzip en texto)", flush=True)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main(int(sys.argv[1]) if len(sys.argv) > 1 else 8080))
