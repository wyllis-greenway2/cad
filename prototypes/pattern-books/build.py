"""Make a sharp PDF of an Internet Archive book from its page images.

    python3 -I build.py books.tsv OUTDIR [NAME ...]

books.tsv: one "NAME <tab> identifier" per line. Needs Pillow and numpy, and network access to
archive.org and the item's ia######.us.archive.org server. A book already built is skipped.
Blank pages are left out; NAME_left_out.png shows the most marked of them, for checking.
"""
import io, json, os, shutil, sys, urllib.parse, urllib.request, zipfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

UA = {"User-Agent": "generic-research-client/1.0"}
PART = 240e6  # bytes of page images per PDF


def fetch(url, timeout=900):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout)


def ink(im):
    g = im.convert("L")
    g = g.resize((600, int(600 * g.height / g.width)))
    w, h = g.size
    g = g.crop((int(w * .12), int(h * .1), int(w * .88), int(h * .9)))
    d = np.array(g.filter(ImageFilter.GaussianBlur(3)), float) - np.array(g, float)
    return float((d > 14).mean())


def write_pdf(path, pages):
    offsets = []
    with open(path, "wb") as f:
        def obj(num, body, stream=None):
            offsets.append((num, f.tell()))
            f.write(b"%d 0 obj\n" % num + body)
            if stream is not None:
                f.write(b"\nstream\n" + stream + b"\nendstream")
            f.write(b"\nendobj\n")
        f.write(b"%PDF-1.5\n")
        obj(1, b"<</Type/Catalog/Pages 2 0 R>>")
        kids = b" ".join(b"%d 0 R" % (3 + 3 * k) for k in range(len(pages)))
        obj(2, b"<</Type/Pages/Count %d/Kids[%s]>>" % (len(pages), kids))
        for k, (w, h, data) in enumerate(pages):
            p, pw, ph = 3 + 3 * k, w * 72 / 250, h * 72 / 250
            draw = b"q %.2f 0 0 %.2f 0 0 cm /I Do Q" % (pw, ph)
            obj(p, b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 %.2f %.2f]/Contents %d 0 R"
                   b"/Resources<</XObject<</I %d 0 R>>>>>>" % (pw, ph, p + 1, p + 2))
            obj(p + 1, b"<</Length %d>>" % len(draw), draw)
            obj(p + 2, b"<</Type/XObject/Subtype/Image/Width %d/Height %d/ColorSpace/DeviceRGB"
                       b"/BitsPerComponent 8/Filter/DCTDecode/Length %d>>" % (w, h, len(data)), data)
        x = f.tell()
        offsets.sort()
        f.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(offsets) + 1))
        f.write(b"".join(b"%010d 00000 n \n" % o for _, o in offsets))
        f.write(b"trailer\n<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF\n" % (len(offsets) + 1, x))


def build(name, ident, out):
    if os.path.exists(f"{out}/{name}.done"):
        return "already built"
    meta = json.load(fetch("https://archive.org/metadata/" + ident, 120))
    zips = [f["name"] for f in meta["files"]
            if f["name"].endswith("_jp2.zip") and "raw" not in f["name"] and "orig" not in f["name"]]
    if not zips or meta["metadata"].get("access-restricted-item"):
        return "no open page images"
    zpath = f"{out}/{name}.zip"
    url = f"https://{meta['d1']}{meta['dir']}/{urllib.parse.quote(zips[0])}"
    with fetch(url) as r, open(zpath, "wb") as o:
        shutil.copyfileobj(r, o)
    parts, size, left, kept = [[]], 0, [], 0
    with zipfile.ZipFile(zpath) as z:
        for member in sorted(n for n in z.namelist() if n.endswith(".jp2")):
            im = Image.open(io.BytesIO(z.read(member))).convert("RGB")
            score = ink(im)
            if score < 0.004:
                t = im.copy()
                t.thumbnail((200, 280))
                left.append((score, member[-8:-4], t))
                continue
            if max(im.size) > 3200:
                f = 3200 / max(im.size)
                im = im.resize((int(im.width * f), int(im.height * f)), Image.LANCZOS)
            b = io.BytesIO()
            im.save(b, "JPEG", quality=80)
            data = b.getvalue()
            if parts[-1] and size + len(data) > PART:
                parts.append([])
                size = 0
            parts[-1].append((im.width, im.height, data))
            size += len(data)
            kept += 1
    os.remove(zpath)
    for k, pages in enumerate(parts):
        write_pdf(f"{out}/{name}" + (f"_part{k + 1}" if len(parts) > 1 else "") + ".pdf", pages)
    left = sorted(left, key=lambda v: -v[0])[:20]
    sheet = Image.new("RGB", (2000, 600), "white")
    draw = ImageDraw.Draw(sheet)
    for k, (score, page, t) in enumerate(left):
        x, y = k % 10 * 200, k // 10 * 300
        sheet.paste(t, (x, y))
        draw.text((x + 4, y + 284), f"{page} {score:.4f}", fill="black")
    sheet.save(f"{out}/{name}_left_out.png")
    every = [p for part in parts for p in part]
    sample = Image.new("RGB", (2000, 720), "white")
    for k in range(10):
        t = Image.open(io.BytesIO(every[int(len(every) * (.08 + .09 * k))][2]))
        t.thumbnail((400, 360))
        sample.paste(t, (k % 5 * 400, k // 5 * 360))
    sample.save(f"{out}/{name}_kept.png")
    open(f"{out}/{name}.done", "w").close()
    return f"kept {kept}, parts {len(parts)}"


if __name__ == "__main__":
    listing, out, only = sys.argv[1], sys.argv[2], sys.argv[3:]
    os.makedirs(out, exist_ok=True)
    for line in open(listing):
        if not line.strip() or line.startswith("#"):
            continue
        name, ident = line.split()
        if only and name not in only:
            continue
        try:
            print(name, build(name, ident, out), flush=True)
        except Exception as e:  # one bad book must not stop the night
            print(name, "FAILED", repr(e)[:200], flush=True)
