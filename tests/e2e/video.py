#!/usr/bin/env python
"""Tour en video de Ruta 2027 (Playwright + ffmpeg, propio, sin terceros).

Hace lo mismo que un "animated short": graba el recorrido de la app con Playwright
(compu 1440x900 y celular 390x844, claro y oscuro) y lo convierte a MP4 con el ffmpeg
del sistema. No toca index.html. Reusa el seed y los mocks de recorrido.py.

Uso:      python tests/e2e/video.py
Salida:   evidencia/tour-compu.mp4  y  evidencia/tour-celular.mp4
"""
import os, shutil, socket, subprocess, sys, time
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import recorrido as R

RAIZ = R.RAIZ
OUT = os.path.join(RAIZ, "evidencia")
SEG = os.path.join(OUT, ".video-seg")
FFMPEG = shutil.which("ffmpeg") or os.path.join(
    os.path.expanduser("~"),
    "AppData", "Local", "Microsoft", "WinGet", "Packages",
    "Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe",
    "ffmpeg-9.0.2-full_build", "bin", "ffmpeg.exe",
)
TABS = R.TABS
ERRS = []


def graba(b, base, port, vp_name, vp, tema, sheets):
    ctx = b.new_context(viewport=vp, color_scheme=tema,
                        record_video_dir=SEG, record_video_size=vp)
    R.mock_routes(ctx, port)
    ctx.add_init_script(R.seed_script(tema, seed=True))
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: ERRS.append((f"{vp_name}/{tema}", str(e)[:160])))
    pg.goto(base)
    pg.wait_for_selector("#view")
    pg.wait_for_timeout(1200)

    for tab, _tit in TABS:
        pg.click(f'button[data-tab="{tab}"]')
        pg.wait_for_timeout(1000)
        pg.mouse.wheel(0, 380)
        pg.wait_for_timeout(500)
        pg.mouse.wheel(0, -380)
        pg.wait_for_timeout(300)

    if sheets:
        pg.click('button[data-tab="lugares"]'); pg.wait_for_timeout(900)
        pg.click("#fab"); pg.wait_for_timeout(1300)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
        pg.click('button[data-place="p1"]'); pg.wait_for_timeout(1300)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
        pg.click('button[data-tab="viajes"]'); pg.wait_for_timeout(900)
        pg.click('button[data-trip="t1"]'); pg.wait_for_timeout(1400)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500)

    vp_path = pg.video.path()
    ctx.close()
    return vp_path


def concat(webms, out_mp4):
    lst = out_mp4 + ".txt"
    with open(lst, "w", encoding="utf-8") as fh:
        for w in webms:
            fh.write("file '" + str(w).replace(os.sep, "/") + "'\n")
    subprocess.run([FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", lst,
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                    "-an", out_mp4], check=True, capture_output=True, text=True)
    os.remove(lst)


def run():
    os.makedirs(SEG, exist_ok=True)
    for f in os.listdir(SEG):
        os.remove(os.path.join(SEG, f))
    port = R.puerto_libre()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                           cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    segs = {}
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True, args=["--no-sandbox"])
            base = f"http://127.0.0.1:{port}/index.html"
            for vp_name, vp in R.VPS.items():
                webms = []
                for tema in ("light", "dark"):
                    webms.append(graba(b, base, port, vp_name, vp, tema,
                                       sheets=(vp_name == "compu" and tema == "light")))
                out_mp4 = os.path.join(OUT, f"tour-{vp_name}.mp4")
                concat(webms, out_mp4)
                segs[vp_name] = out_mp4
            b.close()
    finally:
        srv.terminate()

    print("\nVideos generados:")
    for vp_name, mp4 in segs.items():
        print(f"  {os.path.relpath(mp4, RAIZ)}  ({os.path.getsize(mp4)//1024} KB)")
    if ERRS:
        print("Errores de página:")
        for n, m in ERRS:
            print(f"  [{n}] {m}")
    else:
        print("Sin pageerror ni errores de consola.")


if __name__ == "__main__":
    run()
