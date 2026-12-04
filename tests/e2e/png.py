#!/usr/bin/env python3
"""Lector de PNG en Python puro, sin dependencias, para la regresion visual (M5).

Solo lo que hace falta para comparar capturas de Playwright: 8 bits por canal, sin entrelazar
(lo que producen Chromium, Firefox y WebKit). Devuelve ancho, alto, canales y los bytes crudos.

Uso:  from png import leer, comparar
"""
import struct
import zlib

CANALES = {0: 1, 2: 3, 4: 2, 6: 4}  # gris, RGB, gris+alfa, RGBA


def leer(path):
    """Devuelve (ancho, alto, canales, bytes). Lanza ValueError si el PNG no es de los soportados."""
    with open(path, "rb") as f:
        datos = f.read()
    if datos[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("no es un PNG: " + path)
    pos, idat, w, h, prof, tipo, inter = 8, [], 0, 0, 0, 0, 0
    while pos + 8 <= len(datos):
        (largo,) = struct.unpack(">I", datos[pos:pos + 4])
        clase = datos[pos + 4:pos + 8]
        cuerpo = datos[pos + 8:pos + 8 + largo]
        pos += 12 + largo
        if clase == b"IHDR":
            w, h, prof, tipo, _, _, inter = struct.unpack(">IIBBBBB", cuerpo)
        elif clase == b"IDAT":
            idat.append(cuerpo)
        elif clase == b"IEND":
            break
    if prof != 8 or inter != 0 or tipo not in CANALES:
        raise ValueError(f"PNG no soportado (profundidad={prof} tipo={tipo} entrelazado={inter}): {path}")
    canales = CANALES[tipo]
    ancho_bytes = w * canales
    crudo = zlib.decompress(b"".join(idat))
    if len(crudo) != h * (ancho_bytes + 1):
        raise ValueError(f"PNG truncado o con filas de mas: {path}")
    salida = bytearray(h * ancho_bytes)
    previa = bytearray(ancho_bytes)
    p = 0
    for y in range(h):
        filtro = crudo[p]
        p += 1
        linea = bytearray(crudo[p:p + ancho_bytes])
        p += ancho_bytes
        if filtro == 0:
            pass
        elif filtro == 1:  # Sub
            for i in range(canales, ancho_bytes):
                linea[i] = (linea[i] + linea[i - canales]) & 255
        elif filtro == 2:  # Up
            for i in range(ancho_bytes):
                linea[i] = (linea[i] + previa[i]) & 255
        elif filtro == 3:  # Average
            for i in range(ancho_bytes):
                izq = linea[i - canales] if i >= canales else 0
                linea[i] = (linea[i] + ((izq + previa[i]) >> 1)) & 255
        elif filtro == 4:  # Paeth
            for i in range(ancho_bytes):
                a = linea[i - canales] if i >= canales else 0
                b = previa[i]
                c = previa[i - canales] if i >= canales else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                linea[i] = (linea[i] + pr) & 255
        else:
            raise ValueError(f"filtro PNG desconocido {filtro} en la fila {y} de {path}")
        salida[y * ancho_bytes:(y + 1) * ancho_bytes] = linea
        previa = linea
    return w, h, canales, bytes(salida)


def comparar(a, b, tolerancia=10):
    """Compara dos archivos PNG pixel a pixel.

    tolerancia: diferencia maxima por canal (0-255) que se considera el mismo pixel. Absorbe el
    ruido de los antialias sin tapar un cambio de diseno.
    Devuelve (distintos, total, detalle). distintos=total=None si el tamaño cambio.
    """
    wa, ha, ca, da = leer(a)
    wb, hb, cb, db = leer(b)
    if (wa, ha) != (wb, hb):
        return None, None, f"tamaño distinto: {wa}x{ha} contra {wb}x{hb}"
    total = wa * ha
    distintos, peor, donde = 0, 0, None
    for i in range(total):
        pa = da[i * ca:i * ca + ca][:3]
        pb = db[i * cb:i * cb + cb][:3]
        d = max(abs(x - y) for x, y in zip(pa, pb))
        if d > tolerancia:
            distintos += 1
            if d > peor:
                peor, donde = d, (i % wa, i // wa)
    return distintos, total, f"diferencia maxima {peor}/255 en {donde}" if distintos else ""
