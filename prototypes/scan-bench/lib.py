import json, os, subprocess, sys, math
from PIL import Image, ImageDraw, ImageOps
H = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get("SCAN_BENCH", "/tmp/scan-bench"); WORK = ROOT + "/work"; DL = ROOT + "/dl"  # pictures and results: never in the repository
os.makedirs(WORK, exist_ok=True)
def prep(path, name, work=WORK):
    """what platform/photo.ts readPhoto does"""
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGBA")
    k = min(1, 1600 / max(im.size))
    if k < 1: im = im.resize((max(8, round(im.width * k)), max(8, round(im.height * k))), Image.BILINEAR, reducing_gap=2.0)
    a = im.getchannel("A")
    if a.getextrema()[0] < 128:
        solid = [sum(p[:3]) / 3 for p in im.getdata() if p[3] >= 128]
        bg = (0, 0, 0, 255) if solid and sum(solid) / len(solid) > 128 else (255, 255, 255, 255)
        base = Image.new("RGBA", im.size, bg); base.alpha_composite(im); im = base
    base = f"{work}/{name}"
    open(base + ".rgba", "wb").write(im.tobytes()); open(base + ".dim", "w").write(f"{im.width} {im.height}")
    im.convert("RGB").save(base + ".png")
    return base
def trace(bases, levels="0,1,2,3", scan=None, jobs=8):
    env = dict(os.environ, LEVELS=levels, **({"SCAN": scan} if scan else {}))
    procs = [subprocess.Popen(["node", "--experimental-strip-types", "--no-warnings", H + "/trace.ts", *bases[i::jobs]], env=env) for i in range(jobs) if bases[i::jobs]]
    for p in procs: p.wait()
def load(base): return json.load(open(base + ".json"))
def overlay(base, level=1, out=None, side=False):
    d = load(base); im = Image.open(base + ".png").convert("RGB")
    s = max(1, round(1100 / max(im.size)))
    big = im.resize((im.width * s, im.height * s))
    faded = Image.blend(big, Image.new("RGB", big.size, "white"), 0.55)
    g = ImageDraw.Draw(faded)
    lv = next((l for l in d["levels"] if l["level"] == level), None)
    if lv:
        for p, line in zip(lv["pieces"], lv["lines"]):
            col = {"seg": (0, 90, 220), "arc": (220, 60, 0), "circle": (0, 140, 40)}[p["k"]]
            pts = [(x * s, y * s) for x, y in line]
            g.line(pts, fill=col, width=max(2, s))
            if p["k"] != "circle":
                for q in (pts[0], pts[-1]): g.ellipse([q[0] - 3, q[1] - 3, q[0] + 3, q[1] + 3], fill=(0, 0, 0))
    g.text((5, 5), f'{os.path.basename(base)} L{level} {len(lv["pieces"]) if lv else 0} pieces', fill="black")
    if side:
        both = Image.new("RGB", (faded.width * 2 + 8, faded.height), "red"); both.paste(big, (0, 0)); both.paste(faded, (big.width + 8, 0)); faded = both
    faded.save(out or base + f".L{level}.png")
    return out or base + f".L{level}.png"
def summary(base):
    d = load(base)
    if d.get("error"): return d["error"]
    if not d["levels"]: return "nothing found"
    return f'trace {d["traceMs"]/1000:.1f}s ' + " | ".join(f'L{l["level"]} {l["ms"]/1000:.1f}s ' + "/".join(str(sum(p["k"]==k for p in l["pieces"])) for k in ("seg","arc","circle")) for l in d["levels"])
