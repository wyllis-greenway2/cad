# Throwaway (dec_scan3d): surfaces from stress.py shaded from the front, beside their photos.
# usage: python stress_show.py workdir out.png "label:variant:sharp:carved:ground" ... -- name ...
import sys, os, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFont
from concurrent.futures import ThreadPoolExecutor
here = os.path.dirname(os.path.abspath(__file__))
work, page_path = sys.argv[1], sys.argv[2]
split = sys.argv.index("--")
ways, names = [a.split(":") for a in sys.argv[3:split]], sys.argv[split + 1:]
WIDE = int(os.environ.get("WIDE", 620))
CROP = [float(v) for v in os.environ.get("CROP", "0,0,1,1").split(",")]

def surface(name, variant, sharp, carved, ground, grid='800'):
    out = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", f"{here}/stress.ts", "make", work, name, variant, sharp, carved, ground, grid], check=True, capture_output=True, text=True).stdout.split()
    w, h = int(out[0]), int(out[1])
    return np.fromfile(f"{work}/{name}.h", np.float32).reshape(h, w).astype(float), out

def shade(height):
    h, w = height.shape
    z = height * 20 * (w - 1) / 300  # the app's size: 300 wide, 20 deep, in grid steps
    gy, gx = np.gradient(z)
    n = np.stack([-gx, gy, np.ones_like(z)], 2); n /= np.linalg.norm(n, axis=2)[..., None]
    light = np.array([-0.45, 0.6, 0.65]); light /= np.linalg.norm(light)
    return Image.fromarray((55 + 185 * np.clip(n @ light, 0, 1)).astype(np.uint8)).convert("RGB")

def cut(im):
    l, t, r, b = CROP
    return im.crop((int(l * im.width), int(t * im.height), int(r * im.width), int(b * im.height)))

def row(name):
    photo = Image.open(f"{work}/{name}.png").convert("RGB")
    cells = [photo] + [shade(surface(name, *way[1:])[0]) for way in ways]
    high = round(WIDE * photo.height / photo.width)
    cells = [cut(c.resize((WIDE, high), Image.LANCZOS)) for c in cells]
    return name, cells

with ThreadPoolExecutor(4) as pool: rows = list(pool.map(row, names))
font = ImageFont.load_default(size=18)
cw = rows[0][1][0].width
page = Image.new("RGB", ((cw + 6) * (len(ways) + 1), 28 + sum(c[0].height + 22 for _, c in rows)), "white"); d = ImageDraw.Draw(page)
for i, label in enumerate(["Photo"] + [w[0] for w in ways]): d.text((i * (cw + 6) + 4, 4), label, fill="black", font=font)
y = 28
for name, cells in rows:
    d.text((4, y), name, fill="black", font=font); y += 22
    for i, c in enumerate(cells): page.paste(c, (i * (cw + 6), y))
    y += cells[0].height
page.save(page_path)
