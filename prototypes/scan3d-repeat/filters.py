# Throwaway (dec_scan3d): four filters on the depth the model has already read.
# usage: python filters.py model.onnx outdir name:photo:x0,y0,x1,y1 ...
import sys, numpy as np, onnxruntime as ort
from numpy.lib.stride_tricks import sliding_window_view as windows
from PIL import Image, ImageDraw, ImageFont

sess = ort.InferenceSession(sys.argv[1], providers=["CPUExecutionProvider"])
MEAN, STD = np.array([.485, .456, .406], np.float32), np.array([.229, .224, .225], np.float32)

def depth(crop, long=770):
    k = long / max(crop.size)
    w, h = (14 * max(2, round(s * k / 14)) for s in crop.size)
    a = (np.asarray(crop.resize((w, h), Image.BILINEAR), np.float32) / 255 - MEAN) / STD
    d = sess.run(None, {sess.get_inputs()[0].name: a.transpose(2, 0, 1)[None]})[0][0]
    d = np.asarray(Image.fromarray(d).resize(crop.size, Image.BICUBIC), np.float32)
    yy, xx = np.mgrid[0:d.shape[0], 0:d.shape[1]]
    A = np.stack([xx.ravel(), yy.ravel(), np.ones(d.size)], 1)
    d = d - (A @ np.linalg.lstsq(A, d.ravel(), rcond=None)[0]).reshape(d.shape)
    lo, hi = np.percentile(d, [1, 99])
    return ((d - lo) / (hi - lo)).astype(np.float32)  # (nothing clipped: a high boss keeps its dome)

def box(a, r):
    p = np.pad(a, r, mode="edge").astype(np.float64).cumsum(0).cumsum(1); p = np.pad(p, ((1, 0), (1, 0))); n = 2 * r + 1
    return ((p[n:, n:] - p[:-n, n:] - p[n:, :-n] + p[:-n, :-n]) / (n * n)).astype(np.float32)

def extreme(a, r, f):
    for axis in (0, 1):
        pad = [(r, r) if i == axis else (0, 0) for i in range(2)]
        a = f(windows(np.pad(a, pad, mode="edge"), 2 * r + 1, axis=axis), axis=-1)
    return a

def knee(x, soft):  # max(x, 0), rounded over `soft`
    return np.where(x > soft, x - soft / 2, np.where(x < 0, 0, x * x / (2 * soft)))

# 1. the floor round each point (the lowest near by, smoothed) is levelled, and what is nearly on it is laid flat
def flat_background(d, side):
    r = max(6, side // 22)
    floor = box(box(extreme(extreme(d, r, np.min), r, np.max), r), r)
    above = d - np.minimum(floor, d)
    return knee(above - 0.07, 0.06) * 1.1

# 2. the highest parts are trimmed to one level
def flat_face(d, side):
    top = np.percentile(d, 82)
    return top - knee(top - d, 0.05) - 0.025

# 3. a mean over near points of nearly the same depth: ripples go, steps stay
def smooth_keep_edges(d, side):
    r = max(3, side // 180)
    for _ in range(2):
        acc, wt = np.zeros_like(d), np.zeros_like(d)
        p = np.pad(d, r, mode="edge")
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                q = p[r + dy:r + dy + d.shape[0], r + dx:r + dx + d.shape[1]]
                w = np.exp(-(dx * dx + dy * dy) / (r * r) - ((q - d) / 0.07) ** 2).astype(np.float32)
                acc += q * w; wt += w
        d = acc / wt
    return d

# 4. between the low and the high round each point, depths are pushed towards one or the other: a slope becomes a wall
def crisp_cuts(d, side):
    r = max(3, side // 130)
    lo, hi = box(extreme(d, r, np.min), r), box(extreme(d, r, np.max), r)
    t = np.clip((d - lo) / np.maximum(hi - lo, 1e-4), 0, 1)
    s = t * t * (3 - 2 * t); s = s * s * (3 - 2 * s)
    on = np.clip((hi - lo - 0.08) / 0.12, 0, 1)  # (only where there is a step to sharpen)
    return box(d + on * (lo + s * (hi - lo) - d), 1)

def shade(d):
    a = box(d, 1)
    gy, gx = np.gradient(a * 26 * max(d.shape) / 860)
    L = np.array([-0.45, -0.55, 0.7]); L /= np.linalg.norm(L)
    s = (-gx * L[0] - gy * L[1] + L[2]) / np.sqrt(gx * gx + gy * gy + 1)
    return Image.fromarray(np.clip(35 + 205 * s, 0, 255).astype(np.uint8)).convert("RGB")

HALF = 0.5  # (how far each slider is pushed)
FILTERS = [("Flat background", flat_background), ("Flat face", flat_face), ("Smooth, keep edges", smooth_keep_edges), ("Crisp cuts", crisp_cuts)]
rows = []
for spec in sys.argv[3:]:
    name, path, cut = spec.split(":")
    im = Image.open(path).convert("RGB").crop(tuple(map(int, cut.split(","))))
    k = min(1, 900 / max(im.size)); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    d = depth(im); side = max(im.size)
    every = d
    for _, f in (FILTERS[2], FILTERS[0], FILTERS[1], FILTERS[3]): every = f(every, side)
    rows.append((name, [im, shade(d)] + [shade(d + HALF * (f(d, side) - d)) for _, f in FILTERS] + [shade(d + HALF * (every - d))]))
    print(name, flush=True)

labels = ["As now"] + [n for n, _ in FILTERS] + ["All four"]
font = ImageFont.load_default(size=26)
CW, CH = 420, 500
def fit(p):
    k = min(CW / p.width, CH / p.height)
    return p.resize((max(1, round(p.width * k)), max(1, round(p.height * k))), Image.LANCZOS)
for part in range((len(rows) + 3) // 4):
    group = [(n, [fit(p) for p in ps]) for n, ps in rows[part * 4:part * 4 + 4]]
    sheet = Image.new("RGB", ((CW + 8) * 4, sum(2 * (ps[0].height + 40) + 20 for _, ps in group)), "white"); d = ImageDraw.Draw(sheet)
    y = 0
    for name, ps in group:
        h = ps[0].height + 40
        for i, (label, p) in enumerate(zip([name] + labels, ps + [])):
            x, yy = (i % 4) * (CW + 8), y + (i // 4) * h
            d.text((x + 6, yy + 6), label, fill="black", font=font); sheet.paste(p, (x, yy + 40))
        y += 2 * h + 20
    sheet.save(sys.argv[2] + "/filters%d.png" % (part + 1))
