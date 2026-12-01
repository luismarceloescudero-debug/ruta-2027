"""Huella del Worker: sha256 de la concatenacion de todos los worker/*.js, ordenados por nombre, con los \r quitados.
La misma regla corre en la CI (publicar.yml: `cat` ordenado + `tr -d '\r'` + `sha256sum`), en /version (WORKER_SHA) y en
tests/js/huella-worker.test.js. Uso: python tools/huella_worker.py [carpeta]  (por defecto, worker/ junto a tools/)."""
import glob, hashlib, os, sys


def huella(patron):
    archivos = sorted(glob.glob(patron), key=lambda p: os.path.basename(p).encode())
    if not archivos:
        raise FileNotFoundError(patron)
    h = hashlib.sha256()
    for a in archivos:
        with open(a, "rb") as f:
            h.update(f.read().replace(b"\r", b""))
    return h.hexdigest()


if __name__ == "__main__":
    carpeta = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "worker")
    print(huella(os.path.join(carpeta, "*.js")))
