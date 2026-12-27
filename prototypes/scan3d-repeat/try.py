# Throwaway (dec_scan3d): does folding a repeating, mirrored frieze onto itself clean up the depth model's answer?
# usage: python try.py photo model.onnx outdir x0 y0 x1 y1   (the box of the carved field, pixels of the photo)
import sys, numpy as np, onnxruntime as ort
from PIL import Image, ImageDraw, ImageFont

photo, model, out = sys.argv[1:4]
X0, Y0, X1, Y1 = map(int, sys.argv[4:8])
im = Image.open(photo).convert("RGB"); W, H = im.size
grey = np.asarray(im.convert("L"), np.float32) / 255
sess = ort.InferenceSession(model, providers=["CPUExecutionProvider"])
MEAN, STD = np.array([.485, .456, .406], np.float32), np.array([.229, .224, .225], np.float32)

def depth(crop, long):
    k = long / max(crop.size)
    w, h = (14 * max(2, round(s * k / 14)) for s in crop.size)
    a = (np.asarray(crop.resize((w, h), Image.BILINEAR), np.float32) / 255 - MEAN) / STD
    d = sess.run(None, {sess.get_inputs()[0].name: a.transpose(2, 0, 1)[None]})[0][0]
    return np.asarray(Image.fromarray(d).resize(crop.size, Image.BICUBIC), np.float32)

def unplane(d):
    yy, xx = np.mgrid[0:d.shape[0], 0:d.shape[1]]
    A = np.stack([xx.ravel(), yy.ravel(), np.ones(d.size)], 1)
    return d - (A @ np.linalg.lstsq(A, d.ravel(), rcond=None)[0]).reshape(d.shape).astype(np.float32)

def box(a, r):
    if r < 1: return a
    p = np.pad(a, r, mode="edge").astype(np.float64).cumsum(0).cumsum(1); p = np.pad(p, ((1, 0), (1, 0))); n = 2 * r + 1
    return ((p[n:, n:] - p[:-n, n:] - p[n:, :-n] + p[:-n, :-n]) / (n * n)).astype(np.float32)

def at(a, x, y):
    x = np.clip(x, 0, a.shape[1] - 1.001); y = np.clip(y, 0, a.shape[0] - 1.001)
    x0, y0 = x.astype(int), y.astype(int); fx, fy = x - x0, y - y0
    return (a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy) + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy

# 1. the depth as the app reads it now
now = unplane(depth(im, 770))

# 2. read again in overlapping pieces, each set to the whole's scale and blended in (its broad shape left to the whole)
acc, wt = np.zeros_like(now), np.zeros_like(now)
tw = min(W, int(H * 1.25)); n = int(np.ceil((W - tw) / (tw * 0.5))) + 1
for i in range(n):
    x = round(i * (W - tw) / max(1, n - 1))
    d = depth(im.crop((x, 0, x + tw, H)), 770)
    ref = now[:, x:x + tw]
    a, b = np.polyfit(d.ravel(), ref.ravel(), 1); d = (a * d + b).astype(np.float32)
    d = ref + (d - box(d, 24)) - (ref - box(ref, 24))
    f = np.clip(np.minimum(np.arange(tw) + 1, tw - np.arange(tw)) / (tw * 0.25), 0.02, 1).astype(np.float32)
    acc[:, x:x + tw] += d * f; wt[:, x:x + tw] += f
pieces = acc / wt

# the repeat: edges (their strength barely changes when the light comes from the other side) say where it mirrors and repeats
gy, gx = np.gradient(box(grey, 1)); edge = np.sqrt(np.hypot(gx, gy)).astype(np.float32)
field = edge[Y0:Y1, X0:X1]
def corr(a, b):
    a = a - a.mean(); b = b - b.mean()
    return float((a * b).sum() / (np.sqrt((a * a).sum() * (b * b).sum()) + 1e-9))
fw = X1 - X0
P = max(range(fw // 8, fw // 2), key=lambda p: corr(field[:, p:], field[:, :-p]))
# finer period: to a quarter pixel
xx0 = np.arange(fw); yy0 = np.arange(Y1 - Y0)
def lag(p):
    k = int(fw - p - 1); gx_, gy_ = np.meshgrid(xx0[:k], yy0)
    return corr(at(field, gx_ + p, gy_.astype(float)), field[:, :k])
P = max(np.arange(P - 2, P + 2.01, 0.25), key=lag)
def mirror(c):
    half = int(P * 0.45); u, y = np.meshgrid(np.arange(1, half), np.arange(Y0, Y1))
    return corr(at(edge, c + u, y.astype(float)), at(edge, c - u, y.astype(float)))
c0 = max(np.arange(X0 + P * 0.3, X0 + P * 1.3, 0.5), key=mirror)
while c0 - P > X0 - P * 0.5: c0 -= P
centres = []
c = c0
while c < X1 + P * 0.5:
    near = max(np.arange(c - 4, c + 4.01, 0.5), key=mirror) if X0 + P * 0.45 < c < X1 - P * 0.45 else c
    centres.append(float(near)); c = near + P
print("period", P, "mirror axes", [round(c, 1) for c in centres])

# every half motif (each side of each axis) is a copy; each is bent gently onto their common edges before the depths are combined
half = int(round(P / 2))
U, Y = np.meshgrid(np.arange(half + 1, dtype=np.float32), np.arange(Y0, Y1, dtype=np.float32))
copies = [(c, s) for c in centres for s in (-1, 1)]
valid = [((c + s * U >= X0) & (c + s * U <= X1)) for c, s in copies]
copies, valid = zip(*[(k, v) for k, v in zip(copies, valid) if v.mean() > 0.3])
E = [at(edge, c + s * U, Y) for c, s in copies]
def flow(src, ref, c, s):
    dx, dy = np.zeros_like(ref), np.zeros_like(ref)
    for r, search in ((14, 4), (8, 2), (5, 1)):
        best, bx, by = np.full(ref.shape, np.inf, np.float32), dx.copy(), dy.copy()
        for ox in range(-search, search + 1):
            for oy in range(-search, search + 1):
                m = at(edge, c + s * (U + dx + ox), Y + dy + oy)
                err = box((m - ref) ** 2, r) + 1e-5 * (ox * ox + oy * oy)
                t = err < best; best = np.where(t, err, best); bx = np.where(t, dx + ox, bx); by = np.where(t, dy + oy, by)
        dx, dy = box(bx.astype(np.float32), r), box(by.astype(np.float32), r)
    return dx, dy
ref = np.median(np.stack(E), 0).astype(np.float32)
for _ in range(2):
    warps = [flow(None, ref, c, s) for c, s in copies]
    ref = np.median(np.stack([at(edge, c + s * (U + dx), Y + dy) for (c, s), (dx, dy) in zip(copies, warps)]), 0).astype(np.float32)
agree = [corr(at(edge, c + s * (U + dx), Y + dy)[v], ref[v]) for (c, s), (dx, dy), v in zip(copies, warps, valid)]
print("copies", len(copies), "agreement", [round(a, 2) for a in agree])

def folded(d):
    stack = []
    for (c, s), (dx, dy), v in zip(copies, warps, valid):
        a = at(d, c + s * (U + dx), Y + dy)
        stack.append(np.where(v, a - np.median(a[v]), np.nan))
    unit = np.nanmedian(np.stack(stack), 0)
    unit = np.where(np.isnan(unit), 0, unit).astype(np.float32)
    # put back: each pixel of the field looks up its place in the motif (the bend undone to first order)
    res, wsum = np.zeros_like(d), np.zeros_like(d)
    yy, xx = np.mgrid[Y0:Y1, X0:X1].astype(np.float32)
    for (c, s), (dx, dy), v in zip(copies, warps, valid):
        u = s * (xx - c); inside = (u >= -0.5) & (u <= half)
        uu, vv = u.copy(), yy.copy()
        for _ in range(3):
            uu = u - at(dx, uu, vv - Y0); vv = yy - at(dy, uu, vv - Y0)
        a = at(d, c + s * (U + dx), Y + dy); level = np.median(a[v])
        res[Y0:Y1, X0:X1] += np.where(inside, at(unit, uu, vv - Y0) + level, 0); wsum[Y0:Y1, X0:X1] += inside
    f = np.zeros_like(d); f[Y0:Y1, X0:X1] = 1; f = box(f, 4) * (wsum > 0)
    return d * (1 - f) + np.where(wsum > 0, res / np.maximum(wsum, 1), d) * f

lo, hi = np.percentile(now, [1, 99])
def shade(d):
    a = (d - lo) / (hi - lo)
    a = box(a, 1)
    gy_, gx_ = np.gradient(a * 26)
    L = np.array([-0.45, -0.55, 0.7]); L /= np.linalg.norm(L)
    s = (-gx_ * L[0] - gy_ * L[1] + L[2]) / np.sqrt(gx_ * gx_ + gy_ * gy_ + 1)
    return Image.fromarray(np.clip(35 + 205 * s, 0, 255).astype(np.uint8)).convert("RGB")
items = [("Photo", im), ("A  As the app does it now", shade(now)), ("B  Read in pieces", shade(pieces)),
         ("C  Repeats and mirrors combined", shade(folded(now))), ("D  Both", shade(folded(pieces)))]
K = 2; font = ImageFont.load_default(size=30)
sheet = Image.new("RGB", (W * K, len(items) * (H * K + 44)), "white"); d = ImageDraw.Draw(sheet)
for i, (name, pic) in enumerate(items):
    y = i * (H * K + 44); d.text((10, y + 6), name, fill="black", font=font); sheet.paste(pic.resize((W * K, H * K), Image.BICUBIC), (0, y + 44))
sheet.save(out + "/compare.png")
crop = (int((centres[1] - P / 2) * K), 0, int((centres[1] + P / 2) * K), H * K)
tiles = [(n, p.resize((W * K, H * K), Image.BICUBIC).crop(crop)) for n, p in items]
cw = tiles[0][1].width
z = Image.new("RGB", (cw * 3 + 20, (H * K + 44) * 2), "white"); d = ImageDraw.Draw(z)
for i, (name, pic) in enumerate([tiles[0], tiles[1], tiles[2], tiles[3], tiles[4]]):
    x, y = (i % 3) * (cw + 10), (i // 3) * (H * K + 44); d.text((x + 8, y + 6), name, fill="black", font=font); z.paste(pic, (x, y + 44))
z.save(out + "/closeup.png")
